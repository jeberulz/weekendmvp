import { v } from "convex/values";

import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import type { InboxItem } from "../../lib/notifications/contracts";
import { inboxCategoryValidator } from "./tables";

/**
 * WP120. Shared reads for the member inbox. Every function here takes a user
 * the caller already resolved from the session; none takes one from a client.
 */

type ReadCtx = Pick<QueryCtx, "db">;

/**
 * Messages and read rows read past the member's watermark. Unread counts are
 * exact while fewer than this many messages arrived since "Mark all as read";
 * the badge caps at 99 long before that.
 */
export const SCAN_MAX = 250;

export const inboxItemValidator = v.object({
  id: v.string(),
  category: inboxCategoryValidator,
  title: v.string(),
  body: v.string(),
  href: v.union(v.string(), v.null()),
  linkLabel: v.union(v.string(), v.null()),
  publishedAt: v.number(),
  unread: v.boolean(),
});

export async function inboxStateOf(ctx: ReadCtx, userId: Id<"users">): Promise<Doc<"inbox_state"> | null> {
  return await ctx.db
    .query("inbox_state")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .unique();
}

/**
 * Everything published at or before this time counts as read: the later of the
 * member's "Mark all as read" and the moment the account was created, so a new
 * member's inbox starts with history, not a wall of unread items.
 */
export async function readFloorOf(ctx: ReadCtx, user: Doc<"users">): Promise<number> {
  const state = await inboxStateOf(ctx, user._id);
  return Math.max(user._creationTime, state?.clearedThrough ?? 0);
}

function newestFirst(a: Doc<"inbox_messages">, b: Doc<"inbox_messages">): number {
  return (b.publishedAt ?? 0) - (a.publishedAt ?? 0) || b._creationTime - a._creationTime;
}

/**
 * The member's published messages, newest first: broadcasts merged with their
 * own personal messages. `after` keeps only messages published after it.
 */
export async function visibleMessages(
  ctx: ReadCtx,
  userId: Id<"users">,
  options: { after: number | null; limit: number },
): Promise<Doc<"inbox_messages">[]> {
  const { after, limit } = options;
  const [broadcasts, personal] = await Promise.all([
    after === null
      ? ctx.db
          .query("inbox_messages")
          .withIndex("by_audience_and_status_and_publishedAt", (q) => q.eq("audience", "everyone").eq("status", "published"))
          .order("desc")
          .take(limit)
      : ctx.db
          .query("inbox_messages")
          .withIndex("by_audience_and_status_and_publishedAt", (q) =>
            q.eq("audience", "everyone").eq("status", "published").gt("publishedAt", after),
          )
          .order("desc")
          .take(limit),
    after === null
      ? ctx.db
          .query("inbox_messages")
          .withIndex("by_recipientId_and_status_and_publishedAt", (q) => q.eq("recipientId", userId).eq("status", "published"))
          .order("desc")
          .take(limit)
      : ctx.db
          .query("inbox_messages")
          .withIndex("by_recipientId_and_status_and_publishedAt", (q) =>
            q.eq("recipientId", userId).eq("status", "published").gt("publishedAt", after),
          )
          .order("desc")
          .take(limit),
  ]);
  return [...broadcasts, ...personal].sort(newestFirst).slice(0, limit);
}

/** Ids of messages the member opened after their watermark. */
export async function readIdsAfter(ctx: ReadCtx, userId: Id<"users">, floor: number): Promise<Set<Id<"inbox_messages">>> {
  const rows = await ctx.db
    .query("inbox_reads")
    .withIndex("by_userId_and_messagePublishedAt", (q) => q.eq("userId", userId).gt("messagePublishedAt", floor))
    // Newest first, matching the newest messages `visibleMessages` returns.
    .order("desc")
    .take(SCAN_MAX);
  return new Set(rows.map((row) => row.messageId));
}

export function isUnread(message: Doc<"inbox_messages">, floor: number, readIds: Set<Id<"inbox_messages">>): boolean {
  return message.publishedAt !== undefined && message.publishedAt > floor && !readIds.has(message._id);
}

export type InboxSnapshot = {
  floor: number;
  readIds: Set<Id<"inbox_messages">>;
  /** The newest unread messages, from at most `SCAN_MAX` read. */
  unread: Doc<"inbox_messages">[];
};

export async function inboxSnapshot(ctx: ReadCtx, user: Doc<"users">): Promise<InboxSnapshot> {
  const floor = await readFloorOf(ctx, user);
  const [recent, readIds] = await Promise.all([
    visibleMessages(ctx, user._id, { after: floor, limit: SCAN_MAX }),
    readIdsAfter(ctx, user._id, floor),
  ]);
  return { floor, readIds, unread: recent.filter((message) => isUnread(message, floor, readIds)) };
}

/** True when this member may see this message at all. */
export function isVisibleTo(message: Doc<"inbox_messages">, userId: Id<"users">): boolean {
  if (message.status !== "published" || message.publishedAt === undefined) return false;
  if (message.audience === "everyone") return true;
  return message.recipientId === userId;
}

export function toInboxItem(message: Doc<"inbox_messages">, unread: boolean): InboxItem {
  return {
    id: message._id,
    category: message.category,
    title: message.title,
    body: message.body,
    href: message.href ?? null,
    linkLabel: message.linkLabel ?? null,
    publishedAt: message.publishedAt ?? message.createdAt,
    unread,
  };
}
