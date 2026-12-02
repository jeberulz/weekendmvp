import { ConvexError, v } from "convex/values";

import { internalMutation, mutation, query } from "../_generated/server";
import { requireCurrentPlatformUser, requireCurrentPlatformUserForMutation } from "../platform/authz";
import {
  LIST_MAX,
  PANEL_ITEMS,
  UNREAD_CAP,
  normalizeInboxDraft,
} from "../../lib/notifications/contracts";
import {
  inboxItemValidator,
  inboxSnapshot,
  inboxStateOf,
  isUnread,
  isVisibleTo,
  readFloorOf,
  toInboxItem,
  visibleMessages,
} from "./model";
import { inboxCategoryValidator } from "./tables";

/**
 * WP120-S1. The member's inbox. Identity always comes from the session; no
 * function here takes a user from the client. Every read is bounded.
 */

/** Read rows cleared per "Mark all as read". Older ones sit below the watermark and are ignored. */
const CLEAR_BATCH = 200;

/** Header bell: the unread count and the newest few unread items. */
export const summary = query({
  args: {},
  returns: v.object({
    /** Exact up to UNREAD_CAP. */
    unreadCount: v.number(),
    /** True when there are more than UNREAD_CAP unread items. */
    capped: v.boolean(),
    latest: v.array(inboxItemValidator),
  }),
  handler: async (ctx) => {
    const user = await requireCurrentPlatformUser(ctx);
    const { unread } = await inboxSnapshot(ctx, user);
    return {
      unreadCount: Math.min(unread.length, UNREAD_CAP),
      capped: unread.length > UNREAD_CAP,
      latest: unread.slice(0, PANEL_ITEMS).map((message) => toInboxItem(message, true)),
    };
  },
});

/** The inbox page: the Unread or All view, newest first. */
export const list = query({
  args: {
    view: v.union(v.literal("unread"), v.literal("all")),
    limit: v.number(),
  },
  returns: v.object({
    items: v.array(inboxItemValidator),
    /** More items exist past `limit` (never past LIST_MAX). */
    hasMore: v.boolean(),
    unreadCount: v.number(),
    capped: v.boolean(),
  }),
  handler: async (ctx, args) => {
    if (!Number.isSafeInteger(args.limit) || args.limit < 1 || args.limit > LIST_MAX) {
      throw new ConvexError({ code: "INVALID_LIMIT", max: LIST_MAX });
    }
    const user = await requireCurrentPlatformUser(ctx);
    const { floor, readIds, unread } = await inboxSnapshot(ctx, user);
    const counts = { unreadCount: Math.min(unread.length, UNREAD_CAP), capped: unread.length > UNREAD_CAP };

    if (args.view === "unread") {
      return {
        items: unread.slice(0, args.limit).map((message) => toInboxItem(message, true)),
        hasMore: unread.length > args.limit,
        ...counts,
      };
    }

    const messages = await visibleMessages(ctx, user._id, { after: null, limit: args.limit + 1 });
    return {
      items: messages.slice(0, args.limit).map((message) => toInboxItem(message, isUnread(message, floor, readIds))),
      hasMore: messages.length > args.limit,
      ...counts,
    };
  },
});

/** Marks one message read. Idempotent; refuses anything the member cannot see. */
export const markRead = mutation({
  args: { messageId: v.id("inbox_messages") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireCurrentPlatformUserForMutation(ctx);
    const message = await ctx.db.get("inbox_messages", args.messageId);
    if (message === null || !isVisibleTo(message, user._id) || message.publishedAt === undefined) {
      throw new ConvexError({ code: "NOT_FOUND" });
    }
    const floor = await readFloorOf(ctx, user);
    if (message.publishedAt <= floor) return null;
    const existing = await ctx.db
      .query("inbox_reads")
      .withIndex("by_userId_and_messageId", (q) => q.eq("userId", user._id).eq("messageId", message._id))
      .unique();
    if (existing !== null) return null;
    await ctx.db.insert("inbox_reads", {
      userId: user._id,
      messageId: message._id,
      messagePublishedAt: message.publishedAt,
      readAt: Date.now(),
    });
    return null;
  },
});

/** Everything published so far counts as read. One write, however long the inbox. */
export const markAllRead = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const user = await requireCurrentPlatformUserForMutation(ctx);
    const now = Date.now();
    const state = await inboxStateOf(ctx, user._id);
    if (state === null) {
      await ctx.db.insert("inbox_state", { userId: user._id, clearedThrough: now, updatedAt: now });
    } else {
      await ctx.db.patch("inbox_state", state._id, { clearedThrough: Math.max(state.clearedThrough, now), updatedAt: now });
    }
    const stale = await ctx.db
      .query("inbox_reads")
      .withIndex("by_userId_and_messagePublishedAt", (q) => q.eq("userId", user._id).lte("messagePublishedAt", now))
      .take(CLEAR_BATCH);
    for (const row of stale) await ctx.db.delete("inbox_reads", row._id);
    return null;
  },
});

/**
 * A personal message for one member, for system events ("your build is
 * ready"). Internal only: no client can call it. Same content rules as a
 * broadcast.
 *
 *   npx convex run notifications/inbox:deliverToMember '{"recipientId": "...", ...}'
 */
export const deliverToMember = internalMutation({
  args: {
    recipientId: v.id("users"),
    category: inboxCategoryValidator,
    title: v.string(),
    body: v.string(),
    href: v.union(v.string(), v.null()),
    linkLabel: v.union(v.string(), v.null()),
  },
  returns: v.id("inbox_messages"),
  handler: async (ctx, args) => {
    const recipient = await ctx.db.get("users", args.recipientId);
    if (recipient === null || recipient.isAnonymous === true) throw new ConvexError({ code: "RECIPIENT_NOT_FOUND" });
    const checked = normalizeInboxDraft({
      category: args.category,
      title: args.title,
      body: args.body,
      href: args.href,
      linkLabel: args.linkLabel,
    });
    if (!checked.ok) throw new ConvexError({ code: "INVALID_MESSAGE", problem: checked.problem });
    const now = Date.now();
    return await ctx.db.insert("inbox_messages", {
      audience: "member",
      recipientId: recipient._id,
      category: checked.draft.category,
      title: checked.draft.title,
      body: checked.draft.body,
      ...(checked.draft.href === null ? {} : { href: checked.draft.href }),
      ...(checked.draft.linkLabel === null ? {} : { linkLabel: checked.draft.linkLabel }),
      status: "published",
      publishedAt: now,
      createdAt: now,
      updatedAt: now,
    });
  },
});
