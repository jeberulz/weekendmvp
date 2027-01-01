import { v } from "convex/values";
import { internalMutation, type MutationCtx } from "../_generated/server";
import {
  DEFAULT_EVENT_KEY,
  LAPSED_HOLD_GRACE_MS,
  SEATS_TOTAL,
  binding,
  matchesIdentity,
  permittedTicket,
  review,
  inventory,
  verifiedCount,
  matchesSeat,
  freeSeat,
  ownedSeat,
  refreshCount,
  releaseLapsed,
  sessionOrders,
  validSession,
} from "./workshopCheckout";

const sessionArgs = {
  checkoutSessionId: v.string(),
  binding: v.optional(binding),
};

async function resolveSession(
  ctx: MutationCtx,
  args: {
    checkoutSessionId: string;
    binding?: typeof binding.type;
  },
) {
  const [order, duplicate] = await sessionOrders(ctx, args.checkoutSessionId);
  if (!order || duplicate || !validSession(order, args.checkoutSessionId)) review();
  if (args.binding && !matchesIdentity(order, args.binding)) review();
  return order;
}

async function resolveOrder(
  ctx: MutationCtx,
  args: { checkoutSessionId: string; binding?: typeof binding.type },
) {
  const order = await resolveSession(ctx, args);
  if (!permittedTicket(order) || (args.binding && args.binding.lookupKey !== order.lookupKey))
    review();
  return order;
}

export const markPaid = internalMutation({
  args: {
    ...sessionArgs,
    stripeEventId: v.string(),
    priceId: v.string(),
  },
  returns: v.object({
    duplicate: v.boolean(),
    sold: v.number(),
    soldOut: v.boolean(),
    orderId: v.id("workshop_orders"),
  }),
  handler: async (ctx, args) => {
    const now = Date.now();
    const order = await resolveOrder(ctx, args);
    if (!order.priceId || order.priceId !== args.priceId) review();
    if (order.status === "refunded" || order.status === "paid") {
      if (order.status === "paid" && !(await ownedSeat(ctx, order, "taken"))) review();
      const count = await verifiedCount(ctx, order.eventKey);
      if (!count) review();
      const sold = count.sold;
      return { duplicate: true, sold, soldOut: sold >= SEATS_TOTAL, orderId: order._id };
    }
    // Reads in the same transaction fence concurrent payments as well
    // as conflicts that predate the one-hold-per-member rule.
    for (const status of ["paid", "pending"] as const) {
      const conflict = await ctx.db
        .query("workshop_orders")
        .withIndex("by_ownerId_and_status", (q) =>
          q.eq("ownerId", order.ownerId).eq("status", status),
        )
        .filter((q) =>
          q.and(q.eq(q.field("eventKey"), order.eventKey), q.neq(q.field("_id"), order._id)),
        )
        .first();
      if (conflict) review();
    }
    const seat = await ownedSeat(ctx, order, "reserved");
    if (
      order.status !== "pending" ||
      !seat?.reservedUntil ||
      seat.reservedUntil + LAPSED_HOLD_GRACE_MS <= now
    )
      review();
    await ctx.db.patch(seat._id, { status: "taken", reservedUntil: undefined, updatedAt: now });
    await ctx.db.patch(order._id, { status: "paid", updatedAt: now });
    const { sold } = await refreshCount(ctx, order.eventKey, now);
    return { duplicate: false, sold, soldOut: sold >= SEATS_TOTAL, orderId: order._id };
  },
});

export const markExpired = internalMutation({
  args: sessionArgs,
  returns: v.object({ freed: v.boolean() }),
  handler: async (ctx, args) => {
    const order = await resolveOrder(ctx, args);
    if (order.status !== "pending") return { freed: false };
    const seat = await ownedSeat(ctx, order, "reserved");
    if (!seat) review();
    const now = Date.now();
    await freeSeat(ctx, seat, now);
    await ctx.db.patch(order._id, { status: "expired", updatedAt: now });
    await refreshCount(ctx, order.eventKey, now);
    return { freed: true };
  },
});

export const markRefunded = internalMutation({
  args: { ...sessionArgs, binding, stripeEventId: v.string() },
  returns: v.object({ freed: v.boolean(), reviewRequired: v.optional(v.boolean()) }),
  handler: async (ctx, args) => {
    // Only a verified full refund reaches this mutation. Historical retries
    // could overwrite the lookup label. It must never veto revocation.
    const order = await resolveSession(ctx, args);
    const now = Date.now();
    if (order.status !== "refunded") {
      await ctx.db.patch(order._id, { status: "refunded", updatedAt: now });
    }
    const snapshot = await inventory(ctx, order.eventKey);
    // Keep revocation committed, but do not alter ambiguous inventory.
    // Signal retry outside this transaction so a throw cannot undo it.
    if (!snapshot) return { freed: false, reviewRequired: true };
    const seat = snapshot.rows.find((row) => matchesSeat(row, order));
    if (!seat || seat.status === "free") return { freed: false };
    await freeSeat(ctx, seat, now);
    await refreshCount(ctx, order.eventKey, now);
    return { freed: true };
  },
});

/** Daily reconcile: free lapsed reserved seats + expire their pending orders. */
export const releaseExpiredHolds = internalMutation({
  args: { eventKey: v.optional(v.string()) },
  returns: v.object({ released: v.number() }),
  handler: async (ctx, args) => {
    const eventKey = args.eventKey ?? DEFAULT_EVENT_KEY;
    const now = Date.now();
    const reserved = await ctx.db
      .query("workshop_seats")
      .withIndex("by_eventKey_and_status_and_seatNumber", (q) =>
        q.eq("eventKey", eventKey).eq("status", "reserved"),
      )
      .take(SEATS_TOTAL);
    let released = 0;
    for (const seat of reserved) {
      if (await releaseLapsed(ctx, seat, now)) released += 1;
    }
    if (released > 0) await refreshCount(ctx, eventKey, now);
    return { released };
  },
});
