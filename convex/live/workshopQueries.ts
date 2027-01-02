import { v } from "convex/values";
import type { Id } from "../_generated/dataModel";
import { query, type QueryCtx } from "../_generated/server";
import { requireCurrentPlatformUser } from "../platform/authz";
import {
  DEFAULT_EVENT_KEY,
  SEATS_TOTAL,
  matchesSeat,
  permittedTicket,
  verifiedCount,
  validSession,
  sessionOrders,
} from "./workshopCheckout";

/** Sat 14 Nov 2026 15:00 GMT — keep in sync with lib/live/config BUILD_ALONG.startAt. */
const SESSION_STARTS_AT = Date.parse("2026-11-14T15:00:00.000Z");

/**
 * Public seat tally checked against the bounded seat pool. Pages should wrap this in a tagged
 * Next cache; do not subscribe from the client.
 */
export const seatCount = query({
  args: { eventKey: v.optional(v.string()) },
  returns: v.union(
    v.null(),
    v.object({
      sold: v.number(),
      reserved: v.number(),
      free: v.number(),
      left: v.number(),
      updatedAt: v.number(),
    }),
  ),
  handler: async (ctx, args) => {
    const eventKey = args.eventKey ?? DEFAULT_EVENT_KEY;
    const row = await verifiedCount(ctx, eventKey);
    if (!row) return null;
    // Available to buy = free seats (holds reduce left until they lapse).
    const left = Math.max(0, Math.min(SEATS_TOTAL, row.free));
    return {
      sold: row.sold,
      reserved: row.reserved,
      free: row.free,
      left,
      updatedAt: row.updatedAt,
    };
  },
});

/**
 * The member's orders that hold a seat in the given state, oldest first.
 * Access needs a matching seat, so this starts from the 20 seat numbers
 * instead of the member's orders. Invalid orders cannot crowd out a valid one.
 * A seat number with duplicate rows proves nothing and is skipped.
 */
async function seatedOrders(
  ctx: QueryCtx,
  eventKey: string,
  ownerId: Id<"users">,
  kind: "paid" | "pending",
) {
  const pairs = await Promise.all(
    Array.from({ length: SEATS_TOTAL }, async (_, i) => {
      const [seat, duplicate] = await ctx.db
        .query("workshop_seats")
        .withIndex("by_eventKey_and_seatNumber", (q) =>
          q.eq("eventKey", eventKey).eq("seatNumber", i + 1),
        )
        .take(2);
      if (duplicate || seat?.status !== (kind === "paid" ? "taken" : "reserved")) return null;
      if (seat.ownerId !== ownerId || !seat.orderId) return null;
      const order = await ctx.db.get(seat.orderId);
      return order?.status === kind && matchesSeat(seat, order) ? { order, seat } : null;
    }),
  );
  return pairs
    .filter((pair) => pair !== null)
    .sort((a, b) => a.order._creationTime - b.order._creationTime);
}

/**
 * One small dashboard query: workshop status for the signed-in user.
 * none | pending (abandoned hold) | paid. Also returns seats left.
 * No live subscription — call once on dashboard load.
 */
export const myStatus = query({
  args: { eventKey: v.optional(v.string()), nowMs: v.number() },
  returns: v.object({
    kind: v.union(v.literal("none"), v.literal("pending"), v.literal("paid")),
    seatsLeft: v.union(v.null(), v.number()),
    seatNumber: v.optional(v.number()),
    sessionStartsAt: v.number(),
    orderId: v.optional(v.id("workshop_orders")),
  }),
  handler: async (ctx, args) => {
    const eventKey = args.eventKey ?? DEFAULT_EVENT_KEY;
    const count = await verifiedCount(ctx, eventKey);
    const seatsLeft = count ? Math.max(0, Math.min(SEATS_TOTAL, count.free)) : null;

    let member;
    try {
      member = await requireCurrentPlatformUser(ctx);
    } catch {
      return {
        kind: "none" as const,
        seatsLeft,
        sessionStartsAt: SESSION_STARTS_AT,
      };
    }

    for (const kind of ["paid", "pending"] as const) {
      // Most members have no order, so skip the seat reads for them.
      const anyOrder = await ctx.db
        .query("workshop_orders")
        .withIndex("by_ownerId_and_status", (q) => q.eq("ownerId", member._id).eq("status", kind))
        .first();
      if (!anyOrder) continue;
      for (const { order, seat } of await seatedOrders(ctx, eventKey, member._id, kind)) {
        if (!permittedTicket(order)) continue;
        if (kind === "pending" && (seat.reservedUntil ?? 0) <= args.nowMs) continue;
        if (kind === "paid") {
          const id = order.stripeCheckoutSessionId;
          if (!id || !validSession(order, id) || (await sessionOrders(ctx, id)).length !== 1)
            continue;
        }
        return {
          kind,
          seatsLeft,
          seatNumber: seat.seatNumber,
          sessionStartsAt: SESSION_STARTS_AT,
          orderId: order._id,
        };
      }
    }

    return {
      kind: "none" as const,
      seatsLeft,
      sessionStartsAt: SESSION_STARTS_AT,
    };
  },
});
