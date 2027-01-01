import { ConvexError, v } from "convex/values";
import { LIVE_WORKSHOP_LOOKUP_KEYS } from "../../lib/live/stripe-catalog";
import type { Doc } from "../_generated/dataModel";
import { internalMutation, type MutationCtx, type QueryCtx } from "../_generated/server";
import { requireCurrentPlatformUserForMutation } from "../platform/authz";

/** Hold length — matches founding seats. */
export const RESERVATION_MS = 35 * 60 * 1000;
/** Stripe session expires this much sooner than the hold (≈31 min). */
export const SESSION_GRACE_MS = 4 * 60 * 1000;
/** Clock reclaim only after hold + this grace (delayed webhook room). */
export const LAPSED_HOLD_GRACE_MS = 30 * 60 * 1000;

export const SEATS_TOTAL = 20;
export const DEFAULT_EVENT_KEY = "build-along-2026-11-14";

const IDEMPOTENCY_KEY = /^[A-Za-z0-9_:-]{16,80}$/;

type Seat = Doc<"workshop_seats">;
type Order = Doc<"workshop_orders">;

// Only the November event has a provisioned paid seat pool. The old
// checkout could write December prices against the November event.
export function permittedTicket({ eventKey, lookupKey }: Pick<Order, "eventKey" | "lookupKey">) {
  return (
    eventKey === DEFAULT_EVENT_KEY &&
    (lookupKey === LIVE_WORKSHOP_LOOKUP_KEYS.early ||
      lookupKey === LIVE_WORKSHOP_LOOKUP_KEYS.regular)
  );
}

export function review(): never {
  throw new ConvexError({ code: "WORKSHOP_REVIEW" });
}

// Reading one extra row detects overflow. The ordered index also exposes
// missing or repeated numbers when the total happens to be exactly 20.
export async function inventory(ctx: QueryCtx, eventKey: string) {
  const rows = await ctx.db
    .query("workshop_seats")
    .withIndex("by_eventKey_and_seatNumber", (q) => q.eq("eventKey", eventKey))
    .take(SEATS_TOTAL + 1);
  if (rows.length !== SEATS_TOTAL || rows.some((row, i) => row.seatNumber !== i + 1)) return null;
  const [existing, duplicate] = await ctx.db
    .query("workshop_seat_counts")
    .withIndex("by_eventKey", (q) => q.eq("eventKey", eventKey))
    .take(2);
  if (duplicate) return null;
  let free = 0;
  let reserved = 0;
  let sold = 0;
  for (const row of rows) {
    if (row.status === "free") {
      if (row.ownerId || row.orderId || row.reservedUntil !== undefined) return null;
      free += 1;
    } else {
      if (!row.ownerId || !row.orderId) return null;
      if (row.status === "reserved") {
        if (!row.reservedUntil || !Number.isFinite(row.reservedUntil)) return null;
        reserved += 1;
      } else sold += 1;
    }
  }
  return { rows, existing, free, reserved, sold };
}

export async function verifiedCount(ctx: QueryCtx, eventKey: string) {
  const tally = await inventory(ctx, eventKey);
  if (!tally?.existing) return null;
  const { existing, free, reserved, sold } = tally;
  return existing.free === free && existing.reserved === reserved && existing.sold === sold
    ? existing
    : null;
}

async function refreshCount(ctx: MutationCtx, eventKey: string, now: number) {
  const snapshot = await inventory(ctx, eventKey);
  if (!snapshot) review();
  const { existing, free, reserved, sold } = snapshot;
  if (existing) {
    await ctx.db.patch(existing._id, { free, reserved, sold, updatedAt: now });
  } else {
    await ctx.db.insert("workshop_seat_counts", {
      eventKey,
      free,
      reserved,
      sold,
      updatedAt: now,
    });
  }
  return { free, reserved, sold };
}

/** Idempotent seed of 20 free seats + count row. */
export const seedSeats = internalMutation({
  args: { eventKey: v.optional(v.string()), apply: v.optional(v.boolean()) },
  returns: v.object({ created: v.number(), already: v.number() }),
  handler: async (ctx, args) => {
    const eventKey = args.eventKey ?? DEFAULT_EVENT_KEY;
    const apply = args.apply === true;
    let created = 0;
    let already = 0;
    const now = Date.now();
    for (let n = 1; n <= SEATS_TOTAL; n += 1) {
      const existing = await ctx.db
        .query("workshop_seats")
        .withIndex("by_eventKey_and_seatNumber", (q) =>
          q.eq("eventKey", eventKey).eq("seatNumber", n),
        )
        .unique();
      if (existing) {
        already += 1;
        continue;
      }
      created += 1;
      if (apply) {
        await ctx.db.insert("workshop_seats", {
          eventKey,
          seatNumber: n,
          status: "free",
          updatedAt: now,
        });
      }
    }
    if (apply) await refreshCount(ctx, eventKey, now);
    return { created, already };
  },
});

const openedValidator = v.object({
  ok: v.literal(true),
  orderId: v.id("workshop_orders"),
  seatNumber: v.number(),
  reservedUntil: v.number(),
  sessionExpiresAt: v.number(),
  email: v.string(),
  checkoutSessionId: v.optional(v.string()),
});

const refusalValidator = v.object({
  ok: v.literal(false),
  code: v.union(
    v.literal("AUTHENTICATION_REQUIRED"),
    v.literal("EMAIL_NOT_VERIFIED"),
    v.literal("SOLD_OUT"),
    v.literal("ALREADY_PAID"),
    v.literal("INVALID_REQUEST"),
  ),
});

/**
 * Reserve a seat and open a pending order for the signed-in member.
 * Reached only through the signed workshop bridge.
 */
export const begin = internalMutation({
  args: {
    eventKey: v.string(),
    lookupKey: v.string(),
    idempotencyKey: v.string(),
    livemode: v.boolean(),
  },
  returns: v.union(openedValidator, refusalValidator),
  handler: async (ctx, args) => {
    let member;
    try {
      member = await requireCurrentPlatformUserForMutation(ctx);
    } catch {
      return { ok: false as const, code: "AUTHENTICATION_REQUIRED" as const };
    }
    if (!member.emailVerificationTime) {
      return { ok: false as const, code: "EMAIL_NOT_VERIFIED" as const };
    }
    const email = (member.email ?? "").trim().toLowerCase();
    if (!email || !email.includes("@")) {
      return { ok: false as const, code: "INVALID_REQUEST" as const };
    }
    if (!IDEMPOTENCY_KEY.test(args.idempotencyKey)) {
      return { ok: false as const, code: "INVALID_REQUEST" as const };
    }

    const now = Date.now();

    const invalid = { ok: false, code: "INVALID_REQUEST" } as const;
    if (!permittedTicket(args)) return invalid;

    const paid = await ctx.db
      .query("workshop_orders")
      .withIndex("by_ownerId_and_status", (q) => q.eq("ownerId", member._id).eq("status", "paid"))
      .filter((q) => q.eq(q.field("eventKey"), args.eventKey))
      .first();
    if (paid) return { ok: false as const, code: "ALREADY_PAID" as const };

    // The original key remains immutable. Ambiguous or retired keys need a
    // fresh attempt, never another row under the same key.
    const [prior, duplicate] = await ctx.db
      .query("workshop_orders")
      .withIndex("by_ownerId_and_idempotencyKey", (q) =>
        q.eq("ownerId", member._id).eq("idempotencyKey", args.idempotencyKey),
      )
      .take(2);
    if (duplicate || (prior && (prior.eventKey !== args.eventKey || prior.status !== "pending"))) {
      return invalid;
    }

    const [pending, extra] = await ctx.db
      .query("workshop_orders")
      .withIndex("by_ownerId_and_status", (q) =>
        q.eq("ownerId", member._id).eq("status", "pending"),
      )
      .filter((q) => q.eq(q.field("eventKey"), args.eventKey))
      .take(2);
    if (extra || (prior && prior._id !== pending?._id)) return invalid;
    if (pending) {
      const held = await ownedSeat(ctx, pending, "reserved");
      if (!held || !held.reservedUntil) return invalid;
      if (held.reservedUntil > now) {
        if (!(await inventory(ctx, args.eventKey))) review();
        if (pending.lookupKey !== args.lookupKey || pending.livemode !== args.livemode)
          return invalid;
        // Keep identical provider parameters across overlapping retries.
        // Only renew an unattached hold when a new Stripe expiry is needed.
        let reservedUntil = held.reservedUntil;
        if (
          !pending.stripeCheckoutSessionId &&
          reservedUntil - SESSION_GRACE_MS <= now + 30 * 60_000
        ) {
          reservedUntil = now + RESERVATION_MS;
          await ctx.db.patch(held._id, { reservedUntil, updatedAt: now });
        }
        return {
          ok: true as const,
          orderId: pending._id,
          seatNumber: held.seatNumber,
          reservedUntil,
          sessionExpiresAt: reservedUntil - SESSION_GRACE_MS,
          email,
          checkoutSessionId: pending.stripeCheckoutSessionId,
        };
      }
      // Do not let a retry cut short the delayed-webhook grace period.
      if (prior || !(await releaseLapsed(ctx, held, now))) return invalid;
      await refreshCount(ctx, args.eventKey, now);
    }

    const snapshot = await inventory(ctx, args.eventKey);
    if (!snapshot) review();
    const seat = snapshot.rows.find(
      (row) =>
        row.status === "free" ||
        (row.status === "reserved" && (row.reservedUntil ?? 0) <= now - LAPSED_HOLD_GRACE_MS),
    );
    if (!seat) return { ok: false as const, code: "SOLD_OUT" as const };
    if (seat.status === "reserved" && !(await releaseLapsed(ctx, seat, now))) return invalid;

    const orderId = await ctx.db.insert("workshop_orders", {
      eventKey: args.eventKey,
      ownerId: member._id,
      status: "pending",
      seatNumber: seat.seatNumber,
      lookupKey: args.lookupKey,
      idempotencyKey: args.idempotencyKey,
      livemode: args.livemode,
      createdAt: now,
      updatedAt: now,
    });

    const reservedUntil = now + RESERVATION_MS;
    await ctx.db.patch(seat._id, {
      status: "reserved",
      ownerId: member._id,
      orderId,
      reservedUntil,
      updatedAt: now,
    });
    await refreshCount(ctx, args.eventKey, now);

    return {
      ok: true as const,
      orderId,
      seatNumber: seat.seatNumber,
      reservedUntil,
      sessionExpiresAt: reservedUntil - SESSION_GRACE_MS,
      email,
      checkoutSessionId: undefined,
    };
  },
});

export const binding = v.object({
  orderId: v.string(),
  eventKey: v.string(),
  seatNumber: v.number(),
  lookupKey: v.string(),
  livemode: v.boolean(),
});

export function matchesIdentity(order: Order, b: typeof binding.type) {
  return (
    order._id === b.orderId &&
    order.eventKey === b.eventKey &&
    order.seatNumber === b.seatNumber &&
    order.livemode === b.livemode
  );
}

export function matchesBinding(order: Order, b: typeof binding.type) {
  return matchesIdentity(order, b) && order.lookupKey === b.lookupKey;
}

export const attachSession = internalMutation({
  args: {
    orderId: v.id("workshop_orders"),
    binding: v.optional(binding),
    checkoutSessionId: v.string(),
    priceId: v.optional(v.string()),
  },
  returns: v.object({ attached: v.boolean() }),
  handler: async (ctx, args) => {
    const member = await requireCurrentPlatformUserForMutation(ctx).catch(() => null);
    const order = await ctx.db.get(args.orderId);
    const now = Date.now();
    if (
      !member?.emailVerificationTime ||
      !order ||
      order.ownerId !== member._id ||
      !permittedTicket(order) ||
      (args.binding && !matchesBinding(order, args.binding)) ||
      order.status !== "pending" ||
      !validSession(order, args.checkoutSessionId) ||
      !args.priceId ||
      (order.priceId && args.priceId !== order.priceId)
    ) {
      return { attached: false };
    }
    if (!(await inventory(ctx, order.eventKey))) return { attached: false };
    const seat = await ownedSeat(ctx, order, "reserved");
    if (!seat || (seat.reservedUntil ?? 0) <= now) return { attached: false };
    const [bound, duplicate] = await sessionOrders(ctx, args.checkoutSessionId);
    if (duplicate || (bound && bound._id !== order._id)) return { attached: false };
    if (order.stripeCheckoutSessionId) {
      return { attached: order.stripeCheckoutSessionId === args.checkoutSessionId };
    }
    await ctx.db.patch(order._id, {
      stripeCheckoutSessionId: args.checkoutSessionId,
      priceId: args.priceId,
      updatedAt: now,
    });
    return { attached: true };
  },
});

export function validSession(order: Order, id: string) {
  return id.startsWith(order.livemode ? "cs_live_" : "cs_test_");
}

export function sessionOrders(ctx: QueryCtx, id: string) {
  return ctx.db
    .query("workshop_orders")
    .withIndex("by_stripeCheckoutSessionId", (q) => q.eq("stripeCheckoutSessionId", id))
    .take(2);
}

export function matchesSeat(seat: Seat, order: Order) {
  return (
    seat.orderId === order._id &&
    seat.ownerId === order.ownerId &&
    seat.eventKey === order.eventKey &&
    seat.seatNumber === order.seatNumber
  );
}

export async function ownedSeat(ctx: QueryCtx, order: Order, status: "reserved" | "taken") {
  const number = order.seatNumber;
  if (number === undefined || !Number.isInteger(number) || number < 1 || number > SEATS_TOTAL)
    return null;
  const [seat, duplicate] = await ctx.db
    .query("workshop_seats")
    .withIndex("by_eventKey_and_seatNumber", (q) =>
      q.eq("eventKey", order.eventKey).eq("seatNumber", number),
    )
    .take(2);
  return !duplicate && seat?.status === status && matchesSeat(seat, order) ? seat : null;
}

export async function freeSeat(ctx: MutationCtx, seat: Seat, now: number) {
  await ctx.db.patch(seat._id, {
    status: "free",
    ownerId: undefined,
    orderId: undefined,
    reservedUntil: undefined,
    updatedAt: now,
  });
}

export async function releaseLapsed(ctx: MutationCtx, seat: Seat, now: number) {
  if (
    seat.status !== "reserved" ||
    !seat.orderId ||
    !seat.reservedUntil ||
    seat.reservedUntil + LAPSED_HOLD_GRACE_MS > now
  )
    return false;
  const order = await ctx.db.get(seat.orderId);
  if (!order || order.status !== "pending" || !matchesSeat(seat, order)) return false;
  await ctx.db.patch(order._id, { status: "expired", updatedAt: now });
  await freeSeat(ctx, seat, now);
  return true;
}

export { refreshCount };
export type { Order, Seat };
