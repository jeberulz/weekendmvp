import { ConvexError, v } from "convex/values";

import type { Doc, Id } from "../_generated/dataModel";
import { mutation, query, type MutationCtx } from "../_generated/server";
import { requireSuperAdmin } from "../admin/superAdmin";
import { BROADCAST_CATEGORIES, normalizeInboxDraft } from "../../lib/notifications/contracts";
import { inboxStatusValidator } from "./tables";

/**
 * WP120-S2. The owner's broadcast console behind `/admin/notifications`.
 *
 * - Every function starts with `requireSuperAdmin` (one generic `FORBIDDEN`);
 *   writes also enforce the session's stored expiry.
 * - Only broadcasts (`audience: "everyone"`) are touched here. Personal
 *   messages are system-sent and never listed or edited by the console.
 * - Publish and withdraw are audited. A draft can change freely; a published
 *   broadcast can only be withdrawn, so what members read is what was sent.
 */

/** The console lists this many broadcasts, newest first. */
export const ADMIN_LIST_MAX = 50;

const broadcastCategoryValidator = v.union(...BROADCAST_CATEGORIES.map((value) => v.literal(value)));

const broadcastRowValidator = v.object({
  id: v.id("inbox_messages"),
  category: broadcastCategoryValidator,
  title: v.string(),
  body: v.string(),
  href: v.union(v.string(), v.null()),
  linkLabel: v.union(v.string(), v.null()),
  status: inboxStatusValidator,
  publishedAt: v.union(v.number(), v.null()),
  createdAt: v.number(),
  updatedAt: v.number(),
});

type BroadcastCategory = (typeof BROADCAST_CATEGORIES)[number];

function isBroadcastCategory(value: string): value is BroadcastCategory {
  return (BROADCAST_CATEGORIES as readonly string[]).includes(value);
}

function toRow(message: Doc<"inbox_messages">) {
  return {
    id: message._id,
    // Broadcasts are only ever written with a broadcast category.
    category: isBroadcastCategory(message.category) ? message.category : ("announcement" as const),
    title: message.title,
    body: message.body,
    href: message.href ?? null,
    linkLabel: message.linkLabel ?? null,
    status: message.status,
    publishedAt: message.publishedAt ?? null,
    createdAt: message.createdAt,
    updatedAt: message.updatedAt,
  };
}

async function requireBroadcast(ctx: MutationCtx, messageId: Id<"inbox_messages">): Promise<Doc<"inbox_messages">> {
  const message = await ctx.db.get("inbox_messages", messageId);
  if (message === null || message.audience !== "everyone") throw new ConvexError({ code: "NOT_FOUND" });
  return message;
}

async function audit(
  ctx: MutationCtx,
  adminId: Id<"users">,
  action: "inbox.broadcast.published" | "inbox.broadcast.withdrawn",
  message: Doc<"inbox_messages">,
  now: number,
): Promise<void> {
  await ctx.db.insert("audit_events", {
    ownerId: adminId,
    actorType: "user",
    actorUserId: adminId,
    action,
    subjectType: "inbox_messages",
    subjectId: message._id,
    metadata: JSON.stringify({ category: message.category, title: message.title }),
    createdAt: now,
  });
}

export const list = query({
  args: {},
  returns: v.array(broadcastRowValidator),
  handler: async (ctx) => {
    await requireSuperAdmin(ctx);
    const rows = await ctx.db
      .query("inbox_messages")
      .withIndex("by_audience_and_createdAt", (q) => q.eq("audience", "everyone"))
      .order("desc")
      .take(ADMIN_LIST_MAX);
    return rows.map(toRow);
  },
});

/** Creates a draft, or replaces the content of an existing draft. */
export const saveDraft = mutation({
  args: {
    messageId: v.union(v.id("inbox_messages"), v.null()),
    category: broadcastCategoryValidator,
    title: v.string(),
    body: v.string(),
    href: v.union(v.string(), v.null()),
    linkLabel: v.union(v.string(), v.null()),
  },
  returns: v.object({ messageId: v.id("inbox_messages"), updatedAt: v.number() }),
  handler: async (ctx, args) => {
    const now = Date.now();
    const admin = await requireSuperAdmin(ctx, now);
    const checked = normalizeInboxDraft({
      category: args.category,
      title: args.title,
      body: args.body,
      href: args.href,
      linkLabel: args.linkLabel,
    });
    if (!checked.ok) throw new ConvexError({ code: "INVALID_DRAFT", problem: checked.problem });
    const { draft } = checked;

    if (args.messageId !== null) {
      const message = await requireBroadcast(ctx, args.messageId);
      if (message.status !== "draft") throw new ConvexError({ code: "NOT_A_DRAFT" });
      // `undefined` in a patch removes the field, so a cleared link goes away.
      await ctx.db.patch("inbox_messages", message._id, {
        category: draft.category,
        title: draft.title,
        body: draft.body,
        href: draft.href ?? undefined,
        linkLabel: draft.linkLabel ?? undefined,
        updatedAt: now,
      });
      return { messageId: message._id, updatedAt: now };
    }

    const messageId = await ctx.db.insert("inbox_messages", {
      audience: "everyone",
      category: draft.category,
      title: draft.title,
      body: draft.body,
      ...(draft.href === null ? {} : { href: draft.href }),
      ...(draft.linkLabel === null ? {} : { linkLabel: draft.linkLabel }),
      updatedAt: now,
      status: "draft",
      createdBy: admin.user._id,
      createdAt: now,
    });
    return { messageId, updatedAt: now };
  },
});

/**
 * Sends a draft to every member. `expectedUpdatedAt` is the version the owner
 * previewed; an edit made since (another tab) refuses the publish.
 */
export const publish = mutation({
  args: { messageId: v.id("inbox_messages"), expectedUpdatedAt: v.number() },
  returns: v.object({ publishedAt: v.number() }),
  handler: async (ctx, args) => {
    const now = Date.now();
    const admin = await requireSuperAdmin(ctx, now);
    const message = await requireBroadcast(ctx, args.messageId);
    if (message.status !== "draft") throw new ConvexError({ code: "NOT_A_DRAFT" });
    if (message.updatedAt !== args.expectedUpdatedAt) throw new ConvexError({ code: "STALE" });
    const checked = normalizeInboxDraft({
      category: message.category,
      title: message.title,
      body: message.body,
      href: message.href ?? null,
      linkLabel: message.linkLabel ?? null,
    });
    if (!checked.ok) throw new ConvexError({ code: "INVALID_DRAFT", problem: checked.problem });
    await ctx.db.patch("inbox_messages", message._id, { status: "published", publishedAt: now, updatedAt: now });
    await audit(ctx, admin.user._id, "inbox.broadcast.published", message, now);
    return { publishedAt: now };
  },
});

/** Takes a published broadcast out of every inbox. The row and its audit stay. */
export const withdraw = mutation({
  args: { messageId: v.id("inbox_messages") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const now = Date.now();
    const admin = await requireSuperAdmin(ctx, now);
    const message = await requireBroadcast(ctx, args.messageId);
    if (message.status !== "published") throw new ConvexError({ code: "NOT_PUBLISHED" });
    await ctx.db.patch("inbox_messages", message._id, { status: "withdrawn", updatedAt: now });
    await audit(ctx, admin.user._id, "inbox.broadcast.withdrawn", message, now);
    return null;
  },
});

/** Deletes a draft that was never sent. */
export const deleteDraft = mutation({
  args: { messageId: v.id("inbox_messages") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireSuperAdmin(ctx, Date.now());
    const message = await requireBroadcast(ctx, args.messageId);
    if (message.status !== "draft") throw new ConvexError({ code: "NOT_A_DRAFT" });
    await ctx.db.delete("inbox_messages", message._id);
    return null;
  },
});
