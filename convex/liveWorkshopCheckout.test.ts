/// <reference types="vite/client" />

import { convexTest, type TestConvex } from "convex-test";
import { describe, expect, test } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { DEFAULT_EVENT_KEY, RESERVATION_MS, SESSION_GRACE_MS } from "./live/workshopCheckout";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

type T = TestConvex<typeof schema>;
type Member = { userId: Id<"users">; sessionId: Id<"authSessions"> };

function setup() {
  return convexTest(schema, modules);
}

let emails = 0;
async function seedUser(t: T) {
  emails += 1;
  return await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {
      email: `workshop${emails}@example.test`,
      emailVerificationTime: 1,
    });
    const sessionId = await ctx.db.insert("authSessions", {
      userId,
      expirationTime: 9_999_999_999_999,
    });
    return { userId, sessionId } satisfies Member;
  });
}

function asUser(t: T, member: Member) {
  return t.withIdentity({
    subject: `${member.userId}|${member.sessionId}`,
    issuer: "https://local.test",
    tokenIdentifier: `https://local.test|${member.userId}`,
  });
}

async function seedSeats(t: T) {
  await t.mutation(internal.live.workshopCheckout.seedSeats, {
    eventKey: DEFAULT_EVENT_KEY,
    apply: true,
  });
}

function begin(
  t: T,
  member: Member,
  idempotencyKey: string,
  lookupKey = "weekendmvp_buildalong_20261114_early",
) {
  return asUser(t, member).mutation(internal.live.workshopCheckout.begin, {
    eventKey: DEFAULT_EVENT_KEY,
    lookupKey,
    idempotencyKey,
    livemode: false,
  });
}

const seat = (t: T, seatNumber: number) =>
  t.run((ctx) =>
    ctx.db
      .query("workshop_seats")
      .withIndex("by_eventKey_and_seatNumber", (q) =>
        q.eq("eventKey", DEFAULT_EVENT_KEY).eq("seatNumber", seatNumber),
      )
      .unique(),
  );

describe("live workshop seat holds", () => {
  test("a retry on a reused hold renews reservedUntil and sessionExpiresAt", async () => {
    const t = setup();
    await seedSeats(t);
    const member = await seedUser(t);
    const key = "live_workshop_retry_key_012345";

    const first = await begin(t, member, key);
    expect(first).toMatchObject({ ok: true, seatNumber: 1 });
    if (!first.ok) throw new Error("expected first hold");

    const heldAfterFirst = await seat(t, 1);
    expect(heldAfterFirst?.status).toBe("reserved");
    const originalUntil = heldAfterFirst!.reservedUntil!;

    // Simulate time advancing within the hold window (retry before expiry).
    const later = originalUntil - 10 * 60 * 1000;
    expect(later).toBeGreaterThan(Date.now() - RESERVATION_MS);

    // Patch the clock forward by shrinking reservedUntil toward "soon", then
    // retry — begin must renew to now + RESERVATION_MS (Stripe needs ≥30m).
    await t.run(async (ctx) => {
      await ctx.db.patch(heldAfterFirst!._id, {
        reservedUntil: Date.now() + 5 * 60 * 1000,
      });
    });

    const before = Date.now();
    const second = await begin(t, member, key);
    const after = Date.now();
    expect(second).toMatchObject({ ok: true, seatNumber: 1, orderId: first.orderId });
    if (!second.ok) throw new Error("expected renewed hold");

    expect(second.reservedUntil).toBeGreaterThanOrEqual(before + RESERVATION_MS);
    expect(second.reservedUntil).toBeLessThanOrEqual(after + RESERVATION_MS);
    expect(second.sessionExpiresAt).toBe(second.reservedUntil - SESSION_GRACE_MS);
    // Stripe minimum is 30 minutes; 31m grace path must clear that.
    expect(second.sessionExpiresAt - before).toBeGreaterThanOrEqual(30 * 60 * 1000);

    const heldAfterSecond = await seat(t, 1);
    expect(heldAfterSecond?.reservedUntil).toBe(second.reservedUntil);
  });

  test("a second attempt with a different key renews the same live hold", async () => {
    const t = setup();
    await seedSeats(t);
    const member = await seedUser(t);

    const first = await begin(t, member, "live_workshop_hold_a_0123456");
    expect(first).toMatchObject({ ok: true, seatNumber: 1 });
    if (!first.ok) throw new Error("expected first");

    await t.run(async (ctx) => {
      const row = await ctx.db
        .query("workshop_seats")
        .withIndex("by_eventKey_and_seatNumber", (q) =>
          q.eq("eventKey", DEFAULT_EVENT_KEY).eq("seatNumber", 1),
        )
        .unique();
      await ctx.db.patch(row!._id, { reservedUntil: Date.now() + 2 * 60 * 1000 });
    });

    const before = Date.now();
    const second = await begin(t, member, "live_workshop_hold_b_0123456");
    expect(second).toMatchObject({ ok: true, seatNumber: 1, orderId: first.orderId });
    if (!second.ok) throw new Error("expected reuse");
    expect(second.reservedUntil).toBeGreaterThanOrEqual(before + RESERVATION_MS);
    expect(second.sessionExpiresAt).toBe(second.reservedUntil - SESSION_GRACE_MS);
  });
});

const checkout = internal.live.workshopCheckout;
const events = internal.live.workshopEvents;
const keyA = "synthetic_attempt_a";
const keyB = "synthetic_attempt_b";
const session = "cs_test_first";
const payment = { checkoutSessionId: session, stripeEventId: "evt_paid", priceId: "price_first" };

async function hold(t: T, member: Member, key = keyA) {
  const order = await begin(t, member, key);
  if (!order.ok) throw new Error(order.code);
  return order;
}

function attach(t: T, member: Member, orderId: Id<"workshop_orders">, checkoutSessionId = session) {
  return asUser(t, member).mutation(checkout.attachSession, {
    orderId,
    checkoutSessionId,
    priceId: payment.priceId,
  });
}

async function fixture() {
  const t = setup();
  await seedSeats(t);
  const a = await seedUser(t);
  const b = await seedUser(t);
  const order = await hold(t, a);
  expect(await attach(t, a, order.orderId)).toEqual({ attached: true });
  return { t, a, b, order };
}

const status = (t: T, member: Member) =>
  asUser(t, member).query(api.live.workshopQueries.myStatus, { nowMs: Date.now() });
const count = (t: T) => t.query(api.live.workshopQueries.seatCount, {});

describe("WP139 paid ticket integrity", () => {
  test("a late payment cannot take the replacement buyer's reservation", async () => {
    const { t, a, b } = await fixture();
    const old = (await seat(t, 1))!;
    await t.run((ctx) => ctx.db.patch(old._id, { reservedUntil: 1 }));
    const replacement = await hold(t, b);
    expect(replacement.seatNumber).toBe(1);
    await expect(t.mutation(events.markPaid, payment)).rejects.toThrow("WORKSHOP_REVIEW");
    expect(await status(t, a)).toMatchObject({ kind: "none" });
    expect(await status(t, b)).toMatchObject({ kind: "pending" });
    expect(await count(t)).toMatchObject({ sold: 0, reserved: 1, free: 19 });
    await t.mutation(events.markRefunded, {
      checkoutSessionId: session,
      stripeEventId: "evt_full",
    });
    expect(await seat(t, 1)).toMatchObject({ orderId: replacement.orderId, status: "reserved" });
  });

  test("full refund is terminal even after duplicate success, failure and retry", async () => {
    const { t, a } = await fixture();
    await t.mutation(events.markPaid, payment);
    expect(await t.mutation(events.markPaid, payment)).toMatchObject({ duplicate: true });
    await t.mutation(events.markExpired, { checkoutSessionId: session });
    expect(await status(t, a)).toMatchObject({ kind: "paid" });
    const refund = { checkoutSessionId: session, stripeEventId: "evt_refund" };
    await t.mutation(events.markRefunded, refund);
    await t.mutation(events.markRefunded, refund);
    await t.mutation(events.markPaid, payment);
    expect((await status(t, a)).kind).toBe("none");
    expect(await count(t)).toMatchObject({ sold: 0, free: 20, reserved: 0 });
  });

  test("session binding is authenticated, exclusive and immutable on key change", async () => {
    const { t, a, b, order } = await fixture();
    const retry = await hold(t, a, keyB);
    expect(retry.checkoutSessionId).toBe(session);
    expect(await attach(t, a, order.orderId, "cs_test_second")).toEqual({ attached: false });
    expect(await attach(t, a, order.orderId)).toEqual({ attached: true });
    const second = await hold(t, b);
    expect(await attach(t, a, second.orderId, "cs_test_stolen")).toEqual({ attached: false });
    expect(
      await t.mutation(checkout.attachSession, {
        orderId: second.orderId,
        checkoutSessionId: "cs_test_anon",
      }),
    ).toEqual({ attached: false });
    expect(await attach(t, b, second.orderId)).toEqual({ attached: false });
    await t.mutation(events.markPaid, payment);
    expect((await status(t, a)).kind).toBe("paid");
  });

  test("retired keys and legacy duplicate rows fail closed without another insert", async () => {
    const { t, a, order } = await fixture();
    await t.mutation(events.markExpired, { checkoutSessionId: session });
    expect(await begin(t, a, keyA)).toMatchObject({ ok: false });
    await t.run(async (ctx) => {
      const original = (await ctx.db.get(order.orderId))!;
      await ctx.db.insert("workshop_orders", {
        ownerId: a.userId,
        eventKey: DEFAULT_EVENT_KEY,
        status: "expired",
        lookupKey: original.lookupKey,
        idempotencyKey: keyA,
        livemode: false,
        createdAt: 1,
        updatedAt: 1,
      });
    });
    expect(await begin(t, a, keyA)).toMatchObject({ ok: false });
    expect(await begin(t, a, keyB)).toMatchObject({ ok: true });
    expect(await count(t)).toMatchObject({ reserved: 1 });
  });
});

describe("WP139 ordering and ownership", () => {
  test("two members racing the final seat get one reservation and one sold-out result", async () => {
    const t = setup();
    await seedSeats(t);
    for (let i = 0; i < 19; i++) await hold(t, await seedUser(t));
    const a = await seedUser(t);
    const b = await seedUser(t);
    const results = await Promise.all([begin(t, a, keyA), begin(t, b, keyB)]);
    expect(results).toContainEqual({ ok: false, code: "SOLD_OUT" });
    expect(results).toContainEqual(expect.objectContaining({ ok: true, seatNumber: 20 }));
    expect(await count(t)).toMatchObject({ reserved: 20, sold: 0, free: 0 });
  });

  test("concurrent attachments select one immutable winner and reject unknown delivery", async () => {
    const t = setup();
    await seedSeats(t);
    const a = await seedUser(t);
    const order = await hold(t, a);
    const ids = ["cs_test_one", "cs_test_two"];
    const attempts = await Promise.all(ids.map((id) => attach(t, a, order.orderId, id)));
    expect(attempts.filter((result) => result.attached)).toHaveLength(1);
    const winner = ids[attempts.findIndex((result) => result.attached)];
    const loser = ids.find((id) => id !== winner)!;
    await expect(
      t.mutation(events.markPaid, { ...payment, checkoutSessionId: loser }),
    ).rejects.toThrow("WORKSHOP_REVIEW");
    await expect(t.mutation(events.markExpired, { checkoutSessionId: loser })).rejects.toThrow(
      "WORKSHOP_REVIEW",
    );
    await expect(
      t.mutation(events.markRefunded, {
        checkoutSessionId: loser,
        stripeEventId: "evt_unbound",
      }),
    ).rejects.toThrow("WORKSHOP_REVIEW");
    expect(await count(t)).toMatchObject({ reserved: 1, sold: 0 });
    await t.mutation(events.markPaid, { ...payment, checkoutSessionId: winner });
    expect(await count(t)).toMatchObject({ reserved: 0, sold: 1 });
  });

  test("earlier orders in another event do not hide pending or paid status", async () => {
    const t = setup();
    const a = await seedUser(t);
    const other = "other-date";
    await t.mutation(checkout.seedSeats, { eventKey: other, apply: true });
    const first = await asUser(t, a).mutation(checkout.begin, {
      eventKey: other,
      lookupKey: "other",
      idempotencyKey: keyB,
      livemode: false,
    });
    if (!first.ok) throw new Error(first.code);
    await seedSeats(t);
    expect(await begin(t, a, keyB)).toMatchObject({ ok: false });
    const second = await hold(t, a);
    expect(await status(t, a)).toMatchObject({ orderId: second.orderId, kind: "pending" });
    await attach(t, a, first.orderId, "cs_test_other");
    await t.mutation(events.markPaid, { ...payment, checkoutSessionId: "cs_test_other" });
    await attach(t, a, second.orderId);
    await t.mutation(events.markPaid, payment);
    expect(await status(t, a)).toMatchObject({ orderId: second.orderId, kind: "paid" });
    expect(await begin(t, a, "another_synthetic_key")).toEqual({ ok: false, code: "ALREADY_PAID" });
    const row = (await seat(t, 1))!;
    await t.run((ctx) => ctx.db.patch(row._id, { orderId: first.orderId }));
    expect((await status(t, a)).kind).toBe("none");
    await expect(t.mutation(events.markPaid, payment)).rejects.toThrow("WORKSHOP_REVIEW");
  });

  test("grace protects a delayed success but never authorizes attachment or renewal", async () => {
    const { t, a, order } = await fixture();
    const held = (await seat(t, 1))!;
    await t.run((ctx) => ctx.db.patch(held._id, { reservedUntil: Date.now() - 1000 }));
    expect(await begin(t, a, keyB)).toMatchObject({ ok: false });
    expect(await attach(t, a, order.orderId)).toEqual({ attached: false });
    await t.mutation(events.markPaid, payment);
    expect((await status(t, a)).kind).toBe("paid");
  });

  test("after grace, no success even before reclaim, and a fresh key can retry", async () => {
    const { t, a } = await fixture();
    const held = (await seat(t, 1))!;
    await t.run((ctx) => ctx.db.patch(held._id, { reservedUntil: 1 }));
    await expect(t.mutation(events.markPaid, payment)).rejects.toThrow("WORKSHOP_REVIEW");
    expect(await begin(t, a, keyA)).toMatchObject({ ok: false });
    expect(await begin(t, a, keyB)).toMatchObject({ ok: true, seatNumber: 1 });
    expect(await count(t)).toMatchObject({ free: 19, sold: 0, reserved: 1 });
  });

  test("full refund before success releases once, failure before success requires review", async () => {
    const { t, a } = await fixture();
    await t.mutation(events.markRefunded, {
      checkoutSessionId: session,
      stripeEventId: "evt_first",
    });
    await t.mutation(events.markPaid, payment);
    expect((await status(t, a)).kind).toBe("none");
    const order = await hold(t, a, keyB);
    const checkoutSessionId = "cs_test_retry";
    await attach(t, a, order.orderId, checkoutSessionId);
    expect(await t.mutation(events.markExpired, { checkoutSessionId })).toEqual({ freed: true });
    expect(await t.mutation(events.markExpired, { checkoutSessionId })).toEqual({ freed: false });
    await expect(t.mutation(events.markPaid, { ...payment, checkoutSessionId })).rejects.toThrow(
      "WORKSHOP_REVIEW",
    );
    expect(await count(t)).toMatchObject({ free: 20, sold: 0, reserved: 0 });
  });
});
