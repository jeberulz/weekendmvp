/// <reference types="vite/client" />

import { convexTest, type TestConvex } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import schema from "../schema";
import { LIST_MAX, UNREAD_CAP } from "../../lib/notifications/contracts";

const modules = import.meta.glob("/convex/**/*.ts");
type T = TestConvex<typeof schema>;

const SESSION_EXPIRY = 9_999_999_999_999;
const START = Date.UTC(2026, 11, 1, 9, 0, 0);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
});
afterEach(() => {
  vi.useRealTimers();
});

/** Moves the clock on so each write gets its own publish time. */
function tick(ms = 1_000) {
  vi.setSystemTime(Date.now() + ms);
}

function as(t: T, userId: Id<"users">, sessionId: Id<"authSessions">) {
  return t.withIdentity({ subject: `${userId}|${sessionId}`, issuer: "https://local.test", tokenIdentifier: `https://local.test|${userId}` });
}

async function seed() {
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const adminId = await ctx.db.insert("users", { email: "inbox-admin@example.test", emailVerificationTime: 1 });
    const memberId = await ctx.db.insert("users", { email: "inbox-member@example.test", emailVerificationTime: 1 });
    const otherId = await ctx.db.insert("users", { email: "inbox-other@example.test", emailVerificationTime: 1 });
    const adminSession = await ctx.db.insert("authSessions", { userId: adminId, expirationTime: SESSION_EXPIRY });
    const memberSession = await ctx.db.insert("authSessions", { userId: memberId, expirationTime: SESSION_EXPIRY });
    const otherSession = await ctx.db.insert("authSessions", { userId: otherId, expirationTime: SESSION_EXPIRY });
    await ctx.db.insert("super_admins", { userId: adminId, role: "super_admin", boundAt: 1, boundVia: "deployment_bootstrap" });
    return { adminId, memberId, otherId, adminSession, memberSession, otherSession };
  });
  tick();
  return {
    t,
    ...ids,
    admin: as(t, ids.adminId, ids.adminSession),
    member: as(t, ids.memberId, ids.memberSession),
    other: as(t, ids.otherId, ids.otherSession),
  };
}

const DRAFT = {
  messageId: null,
  category: "whats_new" as const,
  title: "  New: saved collections  ",
  body: "Group your saved ideas into collections.\r\n\r\n\r\nFind them under Saved.",
  href: "/dashboard/saved",
  linkLabel: "Open Saved",
};

type Ctx = Awaited<ReturnType<typeof seed>>;

/** Owner writes and publishes one broadcast; returns its id. */
async function broadcast(ctx: Ctx, overrides: Partial<typeof DRAFT> = {}): Promise<Id<"inbox_messages">> {
  const saved = await ctx.admin.mutation(api.notifications.admin.saveDraft, { ...DRAFT, ...overrides });
  tick();
  await ctx.admin.mutation(api.notifications.admin.publish, { messageId: saved.messageId, expectedUpdatedAt: saved.updatedAt });
  tick();
  return saved.messageId;
}

describe("WP119 member inbox", () => {
  test("a published broadcast is unread for every member, drafts and withdrawn ones are never seen", async () => {
    const ctx = await seed();
    const draft = await ctx.admin.mutation(api.notifications.admin.saveDraft, { ...DRAFT, title: "Still a draft" });
    tick();
    const live = await broadcast(ctx);
    const gone = await broadcast(ctx, { title: "Withdrawn later" });
    await ctx.admin.mutation(api.notifications.admin.withdraw, { messageId: gone });

    for (const reader of [ctx.member, ctx.other]) {
      const summary = await reader.query(api.notifications.inbox.summary, {});
      expect(summary.unreadCount).toBe(1);
      expect(summary.capped).toBe(false);
      expect(summary.latest).toHaveLength(1);
      expect(summary.latest[0]).toMatchObject({
        id: live,
        category: "whats_new",
        title: "New: saved collections",
        body: "Group your saved ideas into collections.\n\nFind them under Saved.",
        href: "/dashboard/saved",
        linkLabel: "Open Saved",
        unread: true,
      });
      const all = await reader.query(api.notifications.inbox.list, { view: "all", limit: 20 });
      expect(all.items.map((item) => item.id)).toEqual([live]);
      expect(all.items.map((item) => item.id)).not.toContain(draft.messageId);
    }
  });

  test("personal messages reach only their recipient, merged newest first with broadcasts", async () => {
    const ctx = await seed();
    const first = await broadcast(ctx, { title: "Broadcast one" });
    const personal = await ctx.t.mutation(internal.notifications.inbox.deliverToMember, {
      recipientId: ctx.memberId,
      category: "account",
      title: "Your weekend plan is ready",
      body: "Open it to see Saturday's steps.",
      href: "/dashboard/builds",
      linkLabel: null,
    });
    tick();
    const last = await broadcast(ctx, { title: "Broadcast two" });

    const mine = await ctx.member.query(api.notifications.inbox.list, { view: "all", limit: 20 });
    expect(mine.items.map((item) => item.id)).toEqual([last, personal, first]);
    expect(mine.unreadCount).toBe(3);

    const theirs = await ctx.other.query(api.notifications.inbox.list, { view: "all", limit: 20 });
    expect(theirs.items.map((item) => item.id)).toEqual([last, first]);
    await expect(ctx.other.mutation(api.notifications.inbox.markRead, { messageId: personal })).rejects.toThrow(/NOT_FOUND/);
  });

  test("broadcasts from before the account existed show as read history", async () => {
    const ctx = await seed();
    const old = await broadcast(ctx, { title: "Before you joined" });
    const newcomer = await ctx.t.run(async (db) => {
      const userId = await db.db.insert("users", { email: "inbox-new@example.test", emailVerificationTime: 1 });
      const sessionId = await db.db.insert("authSessions", { userId, expirationTime: SESSION_EXPIRY });
      return { userId, sessionId };
    });
    tick();
    const fresh = await broadcast(ctx, { title: "After you joined" });
    const reader = as(ctx.t, newcomer.userId, newcomer.sessionId);

    const summary = await reader.query(api.notifications.inbox.summary, {});
    expect(summary.unreadCount).toBe(1);
    expect(summary.latest.map((item) => item.id)).toEqual([fresh]);
    const all = await reader.query(api.notifications.inbox.list, { view: "all", limit: 20 });
    expect(all.items.map((item) => [item.id, item.unread])).toEqual([[fresh, true], [old, false]]);
  });

  test("markRead is idempotent and refuses drafts, withdrawn and unknown messages", async () => {
    const ctx = await seed();
    const a = await broadcast(ctx, { title: "A" });
    const b = await broadcast(ctx, { title: "B" });

    await ctx.member.mutation(api.notifications.inbox.markRead, { messageId: a });
    await ctx.member.mutation(api.notifications.inbox.markRead, { messageId: a });
    const reads = await ctx.t.run((db) => db.db.query("inbox_reads").collect());
    expect(reads).toHaveLength(1);
    expect(reads[0]).toMatchObject({ userId: ctx.memberId, messageId: a });

    const unread = await ctx.member.query(api.notifications.inbox.list, { view: "unread", limit: 20 });
    expect(unread.items.map((item) => item.id)).toEqual([b]);
    expect(unread.unreadCount).toBe(1);
    // The other member's inbox did not change.
    expect((await ctx.other.query(api.notifications.inbox.summary, {})).unreadCount).toBe(2);

    const draft = await ctx.admin.mutation(api.notifications.admin.saveDraft, DRAFT);
    await expect(ctx.member.mutation(api.notifications.inbox.markRead, { messageId: draft.messageId })).rejects.toThrow(/NOT_FOUND/);
    await ctx.admin.mutation(api.notifications.admin.withdraw, { messageId: b });
    await expect(ctx.member.mutation(api.notifications.inbox.markRead, { messageId: b })).rejects.toThrow(/NOT_FOUND/);
  });

  test("markAllRead clears the inbox in one write, and later broadcasts are unread again", async () => {
    const ctx = await seed();
    const a = await broadcast(ctx, { title: "A" });
    await broadcast(ctx, { title: "B" });
    await ctx.member.mutation(api.notifications.inbox.markRead, { messageId: a });

    await ctx.member.mutation(api.notifications.inbox.markAllRead, {});
    tick();
    expect((await ctx.member.query(api.notifications.inbox.summary, {})).unreadCount).toBe(0);
    expect(await ctx.t.run((db) => db.db.query("inbox_reads").collect())).toHaveLength(0);
    const state = await ctx.t.run((db) => db.db.query("inbox_state").collect());
    expect(state).toHaveLength(1);
    expect(state[0]?.userId).toBe(ctx.memberId);

    const c = await broadcast(ctx, { title: "C" });
    const summary = await ctx.member.query(api.notifications.inbox.summary, {});
    expect(summary.latest.map((item) => item.id)).toEqual([c]);
    const all = await ctx.member.query(api.notifications.inbox.list, { view: "all", limit: 20 });
    expect(all.items.map((item) => item.unread)).toEqual([true, false, false]);
  });

  test("counts cap at 99 and the list pages by limit", async () => {
    const ctx = await seed();
    await ctx.t.run(async (db) => {
      for (let index = 0; index < UNREAD_CAP + 5; index += 1) {
        const at = Date.now() + index;
        await db.db.insert("inbox_messages", {
          audience: "everyone", category: "update", title: `Update ${index}`, body: "Body", status: "published",
          publishedAt: at, createdAt: at, updatedAt: at,
        });
      }
    });
    const summary = await ctx.member.query(api.notifications.inbox.summary, {});
    expect(summary).toMatchObject({ unreadCount: UNREAD_CAP, capped: true });
    expect(summary.latest).toHaveLength(5);
    expect(summary.latest[0]?.title).toBe(`Update ${UNREAD_CAP + 4}`);

    const page = await ctx.member.query(api.notifications.inbox.list, { view: "all", limit: 20 });
    expect(page.items).toHaveLength(20);
    expect(page.hasMore).toBe(true);
    const unreadPage = await ctx.member.query(api.notifications.inbox.list, { view: "unread", limit: 20 });
    expect(unreadPage.hasMore).toBe(true);

    for (const limit of [0, -1, 2.5, LIST_MAX + 1]) {
      await expect(ctx.member.query(api.notifications.inbox.list, { view: "all", limit })).rejects.toThrow(/INVALID_LIMIT/);
    }
  });

  test("signed-out callers are refused", async () => {
    const ctx = await seed();
    const id = await broadcast(ctx);
    await expect(ctx.t.query(api.notifications.inbox.summary, {})).rejects.toThrow();
    await expect(ctx.t.query(api.notifications.inbox.list, { view: "all", limit: 5 })).rejects.toThrow();
    await expect(ctx.t.mutation(api.notifications.inbox.markRead, { messageId: id })).rejects.toThrow();
    await expect(ctx.t.mutation(api.notifications.inbox.markAllRead, {})).rejects.toThrow();
  });

  test("deliverToMember checks the recipient and the content", async () => {
    const ctx = await seed();
    const base = { recipientId: ctx.memberId, category: "account" as const, title: "Hi", body: "Body", href: null, linkLabel: null };
    await expect(ctx.t.mutation(internal.notifications.inbox.deliverToMember, { ...base, href: "javascript:alert(1)" })).rejects.toThrow(/INVALID_MESSAGE/);
    await expect(ctx.t.mutation(internal.notifications.inbox.deliverToMember, { ...base, title: " " })).rejects.toThrow(/INVALID_MESSAGE/);
    const ghost = await ctx.t.run(async (db) => {
      const id = await db.db.insert("users", { email: "gone@example.test" });
      await db.db.delete("users", id);
      return id;
    });
    await expect(ctx.t.mutation(internal.notifications.inbox.deliverToMember, { ...base, recipientId: ghost })).rejects.toThrow(/RECIPIENT_NOT_FOUND/);
  });
});

describe("WP119 owner broadcast console", () => {
  test("members and signed-out callers cannot read or write broadcasts", async () => {
    const ctx = await seed();
    const saved = await ctx.admin.mutation(api.notifications.admin.saveDraft, DRAFT);
    for (const caller of [ctx.member, ctx.t]) {
      await expect(caller.query(api.notifications.admin.list, {})).rejects.toThrow(/FORBIDDEN/);
      await expect(caller.mutation(api.notifications.admin.saveDraft, DRAFT)).rejects.toThrow(/FORBIDDEN/);
      await expect(caller.mutation(api.notifications.admin.publish, { messageId: saved.messageId, expectedUpdatedAt: saved.updatedAt })).rejects.toThrow(/FORBIDDEN/);
      await expect(caller.mutation(api.notifications.admin.withdraw, { messageId: saved.messageId })).rejects.toThrow(/FORBIDDEN/);
      await expect(caller.mutation(api.notifications.admin.deleteDraft, { messageId: saved.messageId })).rejects.toThrow(/FORBIDDEN/);
    }
    expect(await ctx.t.run((db) => db.db.query("inbox_messages").collect())).toHaveLength(1);
  });

  test("draft, edit, stale publish refused, publish, withdraw, with audit rows", async () => {
    const ctx = await seed();
    const first = await ctx.admin.mutation(api.notifications.admin.saveDraft, DRAFT);
    tick();
    const edited = await ctx.admin.mutation(api.notifications.admin.saveDraft, {
      ...DRAFT, messageId: first.messageId, title: "Collections are here", href: null, linkLabel: null,
    });
    expect(edited.messageId).toBe(first.messageId);
    tick();

    // The owner previewed the first version; publishing it must not send the edit unseen.
    await expect(ctx.admin.mutation(api.notifications.admin.publish, { messageId: first.messageId, expectedUpdatedAt: first.updatedAt })).rejects.toThrow(/STALE/);
    const { publishedAt } = await ctx.admin.mutation(api.notifications.admin.publish, { messageId: first.messageId, expectedUpdatedAt: edited.updatedAt });

    const [row] = await ctx.admin.query(api.notifications.admin.list, {});
    expect(row).toMatchObject({ id: first.messageId, title: "Collections are here", href: null, linkLabel: null, status: "published", publishedAt });

    // A published broadcast cannot be edited, re-published or deleted, only withdrawn.
    await expect(ctx.admin.mutation(api.notifications.admin.saveDraft, { ...DRAFT, messageId: first.messageId })).rejects.toThrow(/NOT_A_DRAFT/);
    await expect(ctx.admin.mutation(api.notifications.admin.publish, { messageId: first.messageId, expectedUpdatedAt: publishedAt })).rejects.toThrow(/NOT_A_DRAFT/);
    await expect(ctx.admin.mutation(api.notifications.admin.deleteDraft, { messageId: first.messageId })).rejects.toThrow(/NOT_A_DRAFT/);
    tick();
    await ctx.admin.mutation(api.notifications.admin.withdraw, { messageId: first.messageId });
    await expect(ctx.admin.mutation(api.notifications.admin.withdraw, { messageId: first.messageId })).rejects.toThrow(/NOT_PUBLISHED/);
    expect((await ctx.member.query(api.notifications.inbox.summary, {})).unreadCount).toBe(0);

    const audit = await ctx.t.run((db) => db.db.query("audit_events").collect());
    expect(audit.map((event) => event.action)).toEqual(["inbox.broadcast.published", "inbox.broadcast.withdrawn"]);
    for (const event of audit) {
      expect(event).toMatchObject({ ownerId: ctx.adminId, actorUserId: ctx.adminId, subjectType: "inbox_messages", subjectId: first.messageId });
    }
  });

  test("invalid drafts are refused and drafts can be deleted", async () => {
    const ctx = await seed();
    for (const bad of [
      { title: "" },
      { title: "x".repeat(121) },
      { body: "   " },
      { href: "javascript:alert(1)" },
      { href: "//evil.example" },
      { href: "http://plain.example" },
      { href: null, linkLabel: "Orphan label" },
    ]) {
      await expect(ctx.admin.mutation(api.notifications.admin.saveDraft, { ...DRAFT, ...bad })).rejects.toThrow(/INVALID_DRAFT/);
    }
    const saved = await ctx.admin.mutation(api.notifications.admin.saveDraft, { ...DRAFT, href: "https://docs.example.test/guide" });
    await ctx.admin.mutation(api.notifications.admin.deleteDraft, { messageId: saved.messageId });
    expect(await ctx.admin.query(api.notifications.admin.list, {})).toEqual([]);
  });

  test("the console never lists or edits personal messages", async () => {
    const ctx = await seed();
    const personal = await ctx.t.mutation(internal.notifications.inbox.deliverToMember, {
      recipientId: ctx.memberId, category: "account", title: "Private", body: "Only for you", href: null, linkLabel: null,
    });
    expect(await ctx.admin.query(api.notifications.admin.list, {})).toEqual([]);
    await expect(ctx.admin.mutation(api.notifications.admin.withdraw, { messageId: personal })).rejects.toThrow(/NOT_FOUND/);
    await expect(ctx.admin.mutation(api.notifications.admin.deleteDraft, { messageId: personal })).rejects.toThrow(/NOT_FOUND/);
  });
});

describe("WP119 account deletion", () => {
  test("drains the member's read rows, watermark and personal messages, and keeps broadcasts", async () => {
    const ctx = await seed();
    await broadcast(ctx, { title: "Everyone sees this" });
    await ctx.t.mutation(internal.notifications.inbox.deliverToMember, {
      recipientId: ctx.memberId, category: "account", title: "Leaving soon secret", body: "Private body", href: null, linkLabel: null,
    });
    await ctx.t.mutation(internal.notifications.inbox.deliverToMember, {
      recipientId: ctx.otherId, category: "account", title: "Other's message", body: "Stays", href: null, linkLabel: null,
    });
    tick();
    await ctx.member.mutation(api.notifications.inbox.markAllRead, {});
    tick();
    const later = await broadcast(ctx, { title: "Later news" });
    await ctx.member.mutation(api.notifications.inbox.markRead, { messageId: later });
    await ctx.other.mutation(api.notifications.inbox.markRead, { messageId: later });
    expect(await ctx.t.run((db) => db.db.query("inbox_reads").collect())).toHaveLength(2);

    const result = await ctx.member.mutation(api.account.deletion.requestDeletion, { confirmation: "DELETE" });
    expect(result).toEqual({ state: "started" });
    await ctx.t.finishAllScheduledFunctions(vi.runAllTimers);

    await ctx.t.run(async (db) => {
      const messages = await db.db.query("inbox_messages").collect();
      expect(messages.map((message) => message.title).sort()).toEqual(["Everyone sees this", "Later news", "Other's message"]);
      const reads = await db.db.query("inbox_reads").collect();
      expect(reads.map((row) => row.userId)).toEqual([ctx.otherId]);
      expect(await db.db.query("inbox_state").collect()).toEqual([]);
    });
  });
});
