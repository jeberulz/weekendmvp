import { defineTable } from "convex/server";
import { v } from "convex/values";

import { INBOX_AUDIENCES, INBOX_CATEGORIES, INBOX_STATUSES } from "../../lib/notifications/contracts";

/**
 * WP120 tables. Spread into `defineSchema` as `...notificationTables`. Additive.
 *
 * - `inbox_messages`: broadcasts (`audience: "everyone"`, written by the owner)
 *   and personal messages (`audience: "member"` with `recipientId`, written
 *   only by internal functions). Plain text only. `publishedAt` is set when a
 *   message goes out; drafts and withdrawn broadcasts never reach a member.
 * - `inbox_reads`: one row per message a member opened after their watermark.
 *   `messagePublishedAt` lets one range read cover a whole inbox.
 * - `inbox_state`: one row per member. Everything published at or before
 *   `clearedThrough` counts as read ("Mark all as read" moves it to now).
 *
 * Broadcasts are never copied per member, so publishing is one write however
 * many members there are.
 */

export const inboxAudienceValidator = v.union(...INBOX_AUDIENCES.map((value) => v.literal(value)));
export const inboxCategoryValidator = v.union(...INBOX_CATEGORIES.map((value) => v.literal(value)));
export const inboxStatusValidator = v.union(...INBOX_STATUSES.map((value) => v.literal(value)));

export const notificationTables = {
  inbox_messages: defineTable({
    audience: inboxAudienceValidator,
    recipientId: v.optional(v.id("users")),
    category: inboxCategoryValidator,
    title: v.string(),
    body: v.string(),
    href: v.optional(v.string()),
    linkLabel: v.optional(v.string()),
    status: inboxStatusValidator,
    publishedAt: v.optional(v.number()),
    /** The owner who wrote a broadcast. Absent on system-sent messages. */
    createdBy: v.optional(v.id("users")),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_audience_and_status_and_publishedAt", ["audience", "status", "publishedAt"])
    .index("by_recipientId_and_status_and_publishedAt", ["recipientId", "status", "publishedAt"])
    .index("by_audience_and_createdAt", ["audience", "createdAt"]),

  inbox_reads: defineTable({
    userId: v.id("users"),
    messageId: v.id("inbox_messages"),
    messagePublishedAt: v.number(),
    readAt: v.number(),
  })
    .index("by_userId_and_messageId", ["userId", "messageId"])
    .index("by_userId_and_messagePublishedAt", ["userId", "messagePublishedAt"]),

  inbox_state: defineTable({
    userId: v.id("users"),
    clearedThrough: v.number(),
    updatedAt: v.number(),
  }).index("by_userId", ["userId"]),
};
