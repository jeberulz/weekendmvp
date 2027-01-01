import { ConvexError, v } from "convex/values";
import { internalMutation, type MutationCtx } from "../_generated/server";
import {
  DEFAULT_EVENT_KEY,
  LAPSED_HOLD_GRACE_MS,
  SEATS_TOTAL,
  binding,
  matchesBinding,
  freeSeat,
  ownedSeat,
  refreshCount,
  releaseLapsed,
  sessionOrders,
  validSession,
} from "./workshopCheckout";

// Throw before acknowledging a provider event. No identifiers or provider
// payloads in logs. A delivery racing attachment can succeed on redelivery.
function review(): never {
  throw new ConvexError({ code: "WORKSHOP_REVIEW" });
}

const sessionArgs = {
  checkoutSessionId: v.string(),
  binding: v.optional(binding),
};

async function resolveOrder(
  ctx: MutationCtx,
  args: {
    checkoutSessionId: string;
    binding?: typeof binding.type;
  },
) {
  const [order, duplicate] = await sessionOrders(ctx, args.checkoutSessionId);
  if (!order || duplicate || !validSession(order, args.checkoutSessionId)) review();
  if (args.binding && !matchesBinding(order, args.binding)) review();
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
      const count = await ctx.db
        .query("workshop_seat_counts")
        .withIndex("by_eventKey", (q) => q.eq("eventKey", order.eventKey))
        .unique();
      const sold = count?.sold ?? 0;
      return { duplicate: true, sold, soldOut: sold >= SEATS_TOTAL, orderId: order._id };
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
  args: { ...sessionArgs, stripeEventId: v.string() },
  returns: v.object({ freed: v.boolean() }),
  handler: async (ctx, args) => {
    const order = await resolveOrder(ctx, args);
    if (order.status === "refunded") return { freed: false };
    const now = Date.now();
    const seat =
      order.status === "expired"
        ? null
        : await ownedSeat(ctx, order, order.status === "paid" ? "taken" : "reserved");
    if (seat) {
      await freeSeat(ctx, seat, now);
      await refreshCount(ctx, order.eventKey, now);
    }
    await ctx.db.patch(order._id, { status: "refunded", updatedAt: now });
    return { freed: !!seat };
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
