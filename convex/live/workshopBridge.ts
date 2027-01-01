"use node";

import { ConvexError, v } from "convex/values";
import {
  LiveBridgeError,
  assertFresh,
  verifyLiveWorkshopEvent,
} from "../../lib/live/workshop-bridge";
import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { action, env } from "../_generated/server";

const signed = { payload: v.string(), signature: v.string() };

function verify(args: { payload: string; signature: string }) {
  try {
    const event = verifyLiveWorkshopEvent(
      args.payload,
      args.signature,
      env.LIVE_WORKSHOP_BILLING_BRIDGE_SECRET,
    );
    assertFresh(event.issuedAt);
    return event;
  } catch (error) {
    if (error instanceof LiveBridgeError) throw new ConvexError({ code: error.code });
    throw error;
  }
}

// The old frontend ignores negative attachment and settlement results.
// Throw so old checkout cannot redirect and Stripe retries old webhooks.
// The independently authenticated sweep contract has not changed.
export const accept = action({
  args: signed,
  returns: v.object({ released: v.number() }),
  handler: async (ctx, args): Promise<{ released: number }> => {
    const event = verify(args);
    if (event.kind !== "release_expired_holds") throw new ConvexError({ code: "WORKSHOP_RETRY" });
    return ctx.runMutation(internal.live.workshopEvents.releaseExpiredHolds, {
      eventKey: event.eventKey,
    });
  },
});

// A different action name also fails closed on a rolled-back backend.
export const acceptV2 = action({
  args: signed,
  returns: v.any(),
  handler: async (ctx, args): Promise<unknown> => {
    const event = verify(args);
    if (event.kind === "begin_checkout") {
      return ctx.runMutation(internal.live.workshopCheckout.begin, {
        eventKey: event.eventKey,
        lookupKey: event.lookupKey,
        idempotencyKey: event.idempotencyKey,
        livemode: event.livemode,
      });
    }
    if (event.kind === "release_expired_holds" || !event.binding) {
      throw new ConvexError({ code: "INVALID_BRIDGE_PAYLOAD" });
    }
    const session = { checkoutSessionId: event.checkoutSessionId, binding: event.binding };
    switch (event.kind) {
      case "attach_session":
        return ctx.runMutation(internal.live.workshopCheckout.attachSession, {
          ...session,
          orderId: event.binding.orderId as Id<"workshop_orders">,
          priceId: event.priceId,
        });
      case "mark_paid":
        return ctx.runMutation(internal.live.workshopEvents.markPaid, {
          ...session,
          stripeEventId: event.stripeEventId,
          priceId: event.priceId,
        });
      case "mark_expired":
        return ctx.runMutation(internal.live.workshopEvents.markExpired, session);
      case "mark_refunded":
        return ctx.runMutation(internal.live.workshopEvents.markRefunded, {
          ...session,
          stripeEventId: event.stripeEventId,
        });
      default:
        throw new ConvexError({ code: "INVALID_BRIDGE_PAYLOAD" });
    }
  },
});
