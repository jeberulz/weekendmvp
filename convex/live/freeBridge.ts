"use node";

import type { GuestCommand, GuestResult } from "../../lib/live/guest";
import type { Id } from "../_generated/dataModel";
import { createHmac, timingSafeEqual } from "node:crypto";
import { v, type Infer } from "convex/values";
import { checkWorkshopSubscriber, deliverWorkshop } from "./freeDelivery";
import { internal } from "../_generated/api";
import { action, env, internalAction } from "../_generated/server";
import {
  publicAvailability,
  receipt,
  reservation,
  type SubscriberObservation,
  type workshopVisit,
} from "./freeTables";

// A signed request prevents bypassing Next's input checks or choosing a rate bucket.
// The private signing secret never crosses the network.
function valid(payload: string, signature: string) {
  const key = env.LIVE_REGISTER_SECRET;
  if (!key || key.length < 32 || payload.length > 12_288) return false;
  const expected = createHmac("sha256", key).update(payload).digest("base64url");
  const actual = Buffer.from(signature);
  return actual.length === expected.length && timingSafeEqual(Buffer.from(expected), actual);
}

export const visit = action({
  args: { payload: v.string(), signature: v.string() },
  returns: v.null(),
  handler: async (ctx, { payload, signature }): Promise<null> => {
    if (!valid("visit:" + payload, signature)) return null;
    const { issuedAt, visit, started, rateKey }: {
      issuedAt: number;
      visit: Infer<typeof workshopVisit>;
      started: boolean;
      rateKey: string;
    } = JSON.parse(payload);
    if (Number.isSafeInteger(issuedAt) && Math.abs(Date.now() - issuedAt) <= 60_000)
      await ctx.runMutation(internal.live.freeAnalytics.observe, { visit, started, rateKey });
    return null;
  },
});

export const register = action({
  args: { payload: v.string(), signature: v.string() },
  returns: receipt,
  handler: async (ctx, { payload, signature }): Promise<Infer<typeof receipt>> => {
    if (!valid(payload, signature)) return { ok: false, error: "unavailable" };
    const parsed: { issuedAt: number; booking: Infer<typeof reservation> } = JSON.parse(payload);
    if (!Number.isSafeInteger(parsed.issuedAt) || Math.abs(Date.now() - parsed.issuedAt) > 60_000) {
      return { ok: false, error: "invalid" };
    }
    return ctx.runMutation(internal.live.freeBooking.reserve, parsed.booking);
  },
});

// A mismatched bridge configuration must not advertise open seats.
export const availability = action({
  args: { signature: v.string() },
  returns: v.record(v.string(), publicAvailability),
  handler: async (
    ctx,
    { signature },
  ): Promise<Record<string, Infer<typeof publicAvailability>>> => {
    if (!valid("availability", signature)) throw new Error("Registration service unavailable");
    return ctx.runQuery(internal.live.freeBooking.availability, {
      now: Date.now(),
    });
  },
});

export const deliver = internalAction({
  args: { jobId: v.id("free_delivery_jobs") },
  handler: async (ctx, { jobId }): Promise<void> => {
    const claimed = await ctx.runMutation(internal.live.freeJobs.claim, {
      jobId,
    });
    if (!claimed) return;
    let ok = false;
    let observation: SubscriberObservation | undefined;
    try {
      await deliverWorkshop(
        claimed.input,
        {
          accessKey: env.LIVE_REGISTER_SECRET,
          resendKey: env.LIVE_RESEND_API_KEY,
          from: env.LIVE_RESEND_FROM,
          beehiivKey: env.BEEHIIV_API_KEY,
          publicationId: env.BEEHIIV_PUBLICATION_ID,
          automations: env.LIVE_BEEHIIV_AUTOMATIONS,
        },
        fetch,
        (snapshot) => {
          observation = snapshot;
        },
      );
      ok = true;
    } catch {
      // The job state, not a logged recipient, provider response or room link,
      // is available for operator reconciliation.
    }
    await ctx.runMutation(internal.live.freeJobs.finish, {
      jobId,
      attempt: claimed.attempt,
      ok,
      observation,
    });
  },
});

export const refreshSubscriber = internalAction({
  args: {
    registrationId: v.id("free_registrations"),
    retryFor: v.optional(v.number()),
  },
  handler: async (ctx, args): Promise<void> => {
    const email: string | null = await ctx.runQuery(internal.live.freeSubscribers.recipient, args);
    if (!email) return;
    const result = await checkWorkshopSubscriber(email, {
      beehiivKey: env.BEEHIIV_API_KEY,
      publicationId: env.BEEHIIV_PUBLICATION_ID,
    });
    await ctx.runMutation(internal.live.freeSubscribers.complete, {
      ...args,
      ...result,
    });
  },
});

// The Next server verifies the HttpOnly session. Only a fresh signed request
// from that server may supply the anchor. Never derive it from the form.
export const guest = action({
  args: { payload: v.string(), signature: v.string() },
  handler: async (ctx, { payload, signature }): Promise<GuestResult> => {
    if (!valid("my-workshops:bridge:" + payload, signature)) return { error: "access" };
    const {
      issuedAt,
      anchor,
      rateKey,
      command,
    }: {
      issuedAt: number;
      anchor: Id<"free_registrations">;
      rateKey: string;
      command: GuestCommand;
    } = JSON.parse(payload);
    const now = Date.now();
    if (!Number.isSafeInteger(issuedAt) || Math.abs(now - issuedAt) > 60_000)
      return { error: "access" };
    if (command.kind === "book" || command.kind === "cancel")
      return ctx.runMutation(internal.live.freeGuest.write, {
        anchor,
        rateKey,
        command: { ...command, kind: command.kind },
      });
    return ctx.runQuery(internal.live.freeGuest.read, {
      anchor,
      now,
      command: command.kind === "read" ? command : { ...command, kind: command.kind },
    });
  },
});
