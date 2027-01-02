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
const bindingFor = (orderId: Id<"workshop_orders">) => ({
  orderId,
  eventKey: DEFAULT_EVENT_KEY,
  lookupKey: "weekendmvp_buildalong_20261114_early",
  seatNumber: 1,
  livemode: false,
});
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
    const { t, a, b, order } = await fixture();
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
      binding: bindingFor(order.orderId),
    });
    expect(await seat(t, 1)).toMatchObject({ orderId: replacement.orderId, status: "reserved" });
  });

  test("full refund is terminal even after duplicate success, failure and retry", async () => {
    const { t, a, order } = await fixture();
    await t.mutation(events.markPaid, payment);
    expect(await t.mutation(events.markPaid, payment)).toMatchObject({ duplicate: true });
    await t.mutation(events.markExpired, { checkoutSessionId: session });
    expect(await status(t, a)).toMatchObject({ kind: "paid" });
    const refund = {
      checkoutSessionId: session,
      stripeEventId: "evt_refund",
      binding: bindingFor(order.orderId),
    };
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
        binding: bindingFor(order.orderId),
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
    // Historical rows may predate the permitted event/price catalogue.
    const first = await t.run((ctx) =>
      ctx.db.insert("workshop_orders", {
        ownerId: a.userId,
        eventKey: other,
        status: "pending",
        lookupKey: "other",
        idempotencyKey: keyB,
        livemode: false,
        createdAt: 1,
        updatedAt: 1,
      }),
    );
    await seedSeats(t);
    expect(await begin(t, a, keyB)).toMatchObject({ ok: false });
    const second = await hold(t, a);
    expect(await status(t, a)).toMatchObject({ orderId: second.orderId, kind: "pending" });
    await t.run((ctx) => ctx.db.patch(first, { status: "paid" }));
    await attach(t, a, second.orderId);
    await t.mutation(events.markPaid, payment);
    expect(await status(t, a)).toMatchObject({ orderId: second.orderId, kind: "paid" });
    expect(await begin(t, a, "another_synthetic_key")).toEqual({ ok: false, code: "ALREADY_PAID" });
    const row = (await seat(t, 1))!;
    await t.run((ctx) => ctx.db.patch(row._id, { orderId: first }));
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
    const { t, a, order: original } = await fixture();
    await t.mutation(events.markRefunded, {
      checkoutSessionId: session,
      stripeEventId: "evt_first",
      binding: bindingFor(original.orderId),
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

describe("WP139 historical conflicts", () => {
  test("a matching December lookup cannot grant or display November access", async () => {
    const { t, a, order } = await fixture();
    const lookupKey = "weekendmvp_buildalong_20261205_regular";
    await t.run((ctx) => ctx.db.patch(order.orderId, { lookupKey }));
    const binding = {
      orderId: order.orderId,
      seatNumber: 1,
      eventKey: DEFAULT_EVENT_KEY,
      livemode: false,
      lookupKey,
    };
    await expect(t.mutation(events.markPaid, { ...payment, binding })).rejects.toThrow(
      "WORKSHOP_REVIEW",
    );
    const held = (await seat(t, 1))!;
    await t.run(async (ctx) => {
      await ctx.db.patch(order.orderId, { status: "paid" });
      await ctx.db.patch(held._id, { status: "taken", reservedUntil: undefined });
    });
    expect((await status(t, a)).kind).toBe("none");
    await expect(t.mutation(events.markPaid, { ...payment, binding })).rejects.toThrow(
      "WORKSHOP_REVIEW",
    );
  });

  test("two historical reservations by one owner both require review", async () => {
    const { t, a, b } = await fixture();
    const second = await hold(t, b, keyB);
    const secondId = "cs_test_duplicate";
    await attach(t, b, second.orderId, secondId);
    const held = (await seat(t, 2))!;
    await t.run(async (ctx) => {
      await ctx.db.patch(second.orderId, { ownerId: a.userId });
      await ctx.db.patch(held._id, { ownerId: a.userId });
    });
    const results = await Promise.allSettled(
      [session, secondId].map((checkoutSessionId) =>
        t.mutation(events.markPaid, { ...payment, checkoutSessionId }),
      ),
    );
    expect(results.map((result) => result.status)).toEqual(["rejected", "rejected"]);
    for (const result of results)
      if (result.status === "rejected") expect(String(result.reason)).toContain("WORKSHOP_REVIEW");
    expect(await count(t)).toMatchObject({ sold: 0, reserved: 2 });
  });

  test("a pending duplicate cannot sell a second seat or displace the existing ticket", async () => {
    const { t, a, b, order } = await fixture();
    await t.mutation(events.markPaid, payment);
    const second = await hold(t, b, keyB);
    const checkoutSessionId = "cs_test_second";
    await attach(t, b, second.orderId, checkoutSessionId);
    const held = (await seat(t, 2))!;
    await t.run(async (ctx) => {
      await ctx.db.patch(second.orderId, { ownerId: a.userId });
      await ctx.db.patch(held._id, { ownerId: a.userId });
    });
    await expect(t.mutation(events.markPaid, { ...payment, checkoutSessionId })).rejects.toThrow(
      "WORKSHOP_REVIEW",
    );
    expect(await status(t, a)).toMatchObject({ kind: "paid", orderId: order.orderId });
    expect(await count(t)).toMatchObject({ sold: 1, reserved: 1 });
  });

  test.each(["duplicate", "missing", "out of range", "duplicate within cap"])(
    "%s seat cannot allocate or overwrite cached counts",
    async (fault) => {
      const { t, b } = await fixture();
      const last = (await seat(t, 20))!;
      const cached = () => t.run((ctx) => ctx.db.query("workshop_seat_counts").first());
      const before = await cached();
      await t.run(async (ctx) => {
        if (fault === "duplicate") {
          await ctx.db.insert("workshop_seats", {
            eventKey: DEFAULT_EVENT_KEY,
            seatNumber: 20,
            status: "free",
            updatedAt: 1,
          });
        } else if (fault === "missing") await ctx.db.delete(last._id);
        else await ctx.db.patch(last._id, { seatNumber: fault === "out of range" ? 21 : 19 });
      });
      await expect(begin(t, b, keyB)).rejects.toThrow("WORKSHOP_REVIEW");
      await expect(t.mutation(events.markPaid, payment)).rejects.toThrow("WORKSHOP_REVIEW");
      expect(await cached()).toEqual(before);
      expect(await count(t)).toBeNull();
      expect(await seat(t, 1)).toMatchObject({ status: "reserved" });
      expect(await seat(t, 2)).toMatchObject({ status: "free" });
    },
  );
});

describe("WP139 refund identity and availability", () => {
  test("regular price grants access, but an ambiguous tally blocks another hold", async () => {
    const t = setup();
    await seedSeats(t);
    const a = await seedUser(t);
    const b = await seedUser(t);
    const lookupKey = "weekendmvp_buildalong_20261114_regular";
    const order = await begin(t, a, keyA, lookupKey);
    if (!order.ok) throw new Error(order.code);
    await attach(t, a, order.orderId);
    await t.mutation(events.markPaid, {
      ...payment,
      binding: { ...bindingFor(order.orderId), lookupKey },
    });
    expect(await status(t, a)).toMatchObject({ kind: "paid", seatsLeft: 19 });
    await t.run((ctx) =>
      ctx.db.insert("workshop_seat_counts", {
        eventKey: DEFAULT_EVENT_KEY,
        free: 20,
        reserved: 0,
        sold: 0,
        updatedAt: 1,
      }),
    );
    await expect(begin(t, b, keyB)).rejects.toThrow("WORKSHOP_REVIEW");
    expect(await status(t, a)).toMatchObject({ kind: "paid", seatsLeft: null });
    expect(await count(t)).toBeNull();
    expect(await seat(t, 2)).toMatchObject({ status: "free" });
  });

  test("a changed lookup never bypasses immutable refund identifiers or frees a replacement", async () => {
    const { t, a, b, order } = await fixture();
    await t.mutation(events.markPaid, payment);
    const binding = {
      ...bindingFor(order.orderId),
      lookupKey: "weekendmvp_buildalong_20261114_regular",
    };
    const refund = { checkoutSessionId: session, stripeEventId: "evt_revoke", binding };
    for (const conflict of [
      { orderId: "other" },
      { livemode: true },
      { eventKey: "other-date" },
      { seatNumber: 2 },
    ]) {
      await expect(
        t.mutation(events.markRefunded, { ...refund, binding: { ...binding, ...conflict } }),
      ).rejects.toThrow("WORKSHOP_REVIEW");
      expect((await status(t, a)).kind).toBe("paid");
    }
    expect(await t.mutation(events.markRefunded, refund)).toEqual({ freed: true });
    const replacement = await hold(t, b);
    expect(await t.mutation(events.markRefunded, refund)).toEqual({ freed: false });
    expect(await seat(t, 1)).toMatchObject({ orderId: replacement.orderId, status: "reserved" });
    expect(await count(t)).toMatchObject({ reserved: 1, free: 19, sold: 0 });
  });
});

describe("WP141 dashboard ticket lookup", () => {
  const december = "weekendmvp_buildalong_20261205_regular";

  /** A second order row with the same details and no seat of its own. */
  const copyOrder = (t: T, orderId: Id<"workshop_orders">, checkoutSessionId: string) =>
    t.run(async (ctx) => {
      const row = (await ctx.db.get(orderId))!;
      return await ctx.db.insert("workshop_orders", {
        eventKey: row.eventKey,
        ownerId: row.ownerId,
        status: row.status,
        seatNumber: row.seatNumber,
        lookupKey: row.lookupKey,
        priceId: row.priceId,
        stripeCheckoutSessionId: checkoutSessionId,
        idempotencyKey: row.idempotencyKey,
        livemode: row.livemode,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      });
    });

  /** Invalid orders created before the member's real one, so the index returns them first. */
  async function withInvalidOrders(kind: "paid" | "pending", total: number) {
    const t = setup();
    await seedSeats(t);
    const a = await seedUser(t);
    const invalid = await t.run(async (ctx) => {
      const ids = [];
      for (let i = 0; i < total; i++) {
        ids.push(
          await ctx.db.insert("workshop_orders", {
            ownerId: a.userId,
            eventKey: DEFAULT_EVENT_KEY,
            status: "expired",
            seatNumber: 1,
            lookupKey: december,
            idempotencyKey: `synthetic_invalid_${i}`,
            livemode: false,
            createdAt: 1,
            updatedAt: 1,
          }),
        );
      }
      return ids;
    });
    const order = await hold(t, a);
    await attach(t, a, order.orderId);
    if (kind === "paid") await t.mutation(events.markPaid, payment);
    await t.run(async (ctx) => {
      for (const id of invalid) await ctx.db.patch(id, { status: kind });
    });
    return { t, a, order };
  }

  test.each([
    ["paid", 19],
    ["paid", 20],
    ["paid", 75],
    ["pending", 20],
  ] as const)("a valid %s order stays visible behind %i invalid ones", async (kind, total) => {
    const { t, a, order } = await withInvalidOrders(kind, total);
    expect(await status(t, a)).toMatchObject({ kind, orderId: order.orderId, seatNumber: 1 });
  });

  test("a valid hold stays visible behind invalid paid orders", async () => {
    const { t, a, order } = await withInvalidOrders("pending", 20);
    await t.run(async (ctx) => {
      const rows = await ctx.db.query("workshop_orders").collect();
      for (const row of rows)
        if (row._id !== order.orderId) await ctx.db.patch(row._id, { status: "paid" });
    });
    expect(await status(t, a)).toMatchObject({ kind: "pending", orderId: order.orderId });
  });

  test("the oldest valid ticket is shown when a member holds two", async () => {
    const { t, a, b, order } = await fixture();
    await t.mutation(events.markPaid, payment);
    const second = await hold(t, b, keyB);
    await attach(t, b, second.orderId, "cs_test_second");
    await t.mutation(events.markPaid, { ...payment, checkoutSessionId: "cs_test_second" });
    const [first, last] = [(await seat(t, 1))!, (await seat(t, 2))!];
    await t.run(async (ctx) => {
      // Swap seats so the older order holds the higher number.
      await ctx.db.patch(order.orderId, { seatNumber: 2 });
      await ctx.db.patch(second.orderId, { seatNumber: 1, ownerId: a.userId });
      await ctx.db.patch(first._id, { orderId: second.orderId });
      await ctx.db.patch(last._id, { orderId: order.orderId, ownerId: a.userId });
    });
    expect(await status(t, a)).toMatchObject({ orderId: order.orderId, seatNumber: 2 });
  });

  test("malformed inventory elsewhere does not hide a ticket, a duplicate of its seat does", async () => {
    const { t, a, order } = await fixture();
    await t.mutation(events.markPaid, payment);
    const extra = (seatNumber: number) =>
      t.run((ctx) =>
        ctx.db.insert("workshop_seats", {
          eventKey: DEFAULT_EVENT_KEY,
          seatNumber,
          status: "free",
          updatedAt: 1,
        }),
      );
    for (let i = 0; i < 45; i++) await extra(0);
    expect(await status(t, a)).toMatchObject({
      kind: "paid",
      orderId: order.orderId,
      seatsLeft: null,
    });
    await extra(1);
    expect((await status(t, a)).kind).toBe("none");
  });

  test.each([
    ["a refunded order whose seat was not released", { status: "refunded" }],
    ["an expired order", { status: "expired" }],
    ["a December price", { lookupKey: december }],
    ["a different seat number", { seatNumber: 2 }],
    ["another event", { eventKey: "other-date" }],
    ["no session", { stripeCheckoutSessionId: undefined }],
    ["a session from the other mode", { livemode: true }],
  ] as const)("a taken seat does not show %s", async (_, patch) => {
    const { t, a, order } = await fixture();
    await t.mutation(events.markPaid, payment);
    expect((await status(t, a)).kind).toBe("paid");
    // A second paid order keeps the paid lookup active in every case.
    await copyOrder(t, order.orderId, "cs_test_other");
    await t.run((ctx) => ctx.db.patch(order.orderId, patch));
    expect((await status(t, a)).kind).toBe("none");
  });

  test("a member with only an invalid paid order never sees another member's ticket", async () => {
    const { t, a, b, order } = await fixture();
    await t.mutation(events.markPaid, payment);
    const own = await copyOrder(t, order.orderId, "cs_test_other");
    await t.run((ctx) => ctx.db.patch(own, { ownerId: b.userId }));
    expect((await status(t, a)).kind).toBe("paid");
    expect((await status(t, b)).kind).toBe("none");
  });

  test("a paid order needs a taken seat and a pending order needs a reserved one", async () => {
    const { t, a, order } = await fixture();
    await t.run((ctx) => ctx.db.patch(order.orderId, { status: "paid" }));
    expect((await status(t, a)).kind).toBe("none");
    const held = (await seat(t, 1))!;
    await t.run(async (ctx) => {
      await ctx.db.patch(order.orderId, { status: "pending" });
      await ctx.db.patch(held._id, { status: "taken" });
    });
    expect((await status(t, a)).kind).toBe("none");
  });

  test("a shared session, another member's order and a lapsed hold stay hidden", async () => {
    const { t, a, b, order } = await fixture();
    const held = (await seat(t, 1))!;
    await t.run((ctx) => ctx.db.patch(held._id, { reservedUntil: Date.now() - 1 }));
    expect((await status(t, a)).kind).toBe("none");
    await t.mutation(events.markPaid, payment);
    expect((await status(t, a)).kind).toBe("paid");
    expect((await status(t, b)).kind).toBe("none");

    const copy = await copyOrder(t, order.orderId, session);
    expect((await status(t, a)).kind).toBe("none");

    // B keeps a paid order of their own while seat 1 points at A's order.
    await t.run(async (ctx) => {
      await ctx.db.patch(copy, { ownerId: b.userId, stripeCheckoutSessionId: "cs_test_other" });
      await ctx.db.patch(held._id, { ownerId: b.userId });
    });
    expect((await status(t, a)).kind).toBe("none");
    expect((await status(t, b)).kind).toBe("none");
  });
});
