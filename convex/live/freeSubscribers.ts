import { MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { ConvexError, v } from "convex/values";
import { components, internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import {
  env,
  internalMutation,
  internalQuery,
  mutation,
  type QueryCtx,
} from "../_generated/server";
import { requireSuperAdmin } from "../admin/superAdmin";
import { auditWorkshop } from "./freeAdmin";
import { settings } from "./freeBooking";
import { recordSubscriber } from "./freeJobs";
import { roster } from "./freeOperator";
import { subscriberObservation } from "./freeTables";

const spacing = 1000;
const cooldown = 5 * MINUTE;
const limiter = new RateLimiter(components.rateLimiter, {
  workshopRoomRefresh: {
    kind: "token bucket",
    rate: 1,
    period: cooldown,
    capacity: 1,
  },
  // Reserve the room's slots together, so simultaneous refreshes in different
  // rooms do not all fire at the same time. Never queue over five minutes ahead.
  workshopSubscriberReads: {
    kind: "token bucket",
    rate: 1,
    period: spacing,
    capacity: 1,
    maxReserved: 300,
  },
});

export const refresh = mutation({
  args: { sessionId: v.string() },
  returns: v.object({ queued: v.number(), retryAfterMs: v.number() }),
  handler: async (ctx, { sessionId }): Promise<{ queued: number; retryAfterMs: number }> => {
    const now = Date.now();
    const admin = await requireSuperAdmin(ctx, now);
    if (!env.BEEHIIV_API_KEY?.trim() || !env.BEEHIIV_PUBLICATION_ID?.trim()) {
      throw new ConvexError({ code: "BEEHIIV_UNAVAILABLE" });
    }
    const room = await settings(ctx, sessionId);
    if (!room) throw new ConvexError({ code: "NOT_FOUND" });
    // Registration enforces one normalized address per workshop. The indexed
    // active roster is bounded by the maximum room capacity (150).
    const guests =
      room.status === "cancelled" ? [] : (await roster(ctx, sessionId)).filter((g) => g.marketing);
    const queued = guests.length;
    if (!queued) return { queued, retryAfterMs: 0 };

    const limit = await limiter.limit(ctx, "workshopRoomRefresh", {
      key: sessionId,
    });
    if (!limit.ok) return { queued: 0, retryAfterMs: Math.ceil(limit.retryAfter) };
    const slots = await limiter.limit(ctx, "workshopSubscriberReads", {
      reserve: true,
      count: queued,
    });
    if (!slots.ok)
      return {
        queued: 0,
        retryAfterMs: Math.max(cooldown, Math.ceil(slots.retryAfter)),
      };
    const first = Math.max(0, Math.ceil(slots.retryAfter ?? 0) - (queued - 1) * spacing);
    for (const [index, guest] of guests.entries()) {
      await ctx.scheduler.runAfter(
        first + index * spacing,
        internal.live.freeBridge.refreshSubscriber,
        {
          registrationId: guest._id,
        },
      );
    }
    await auditWorkshop(ctx, admin.user._id, "refreshSubscribers", sessionId, now, { queued });
    return { queued, retryAfterMs: 0 };
  },
});

const checkArgs = {
  registrationId: v.id("free_registrations"),
  retryFor: v.optional(v.number()),
};

// Re-check eligibility when each scheduled read runs and before it commits.
// Scheduler arguments never include the email or provider credentials.
async function eligible(
  ctx: QueryCtx,
  { registrationId, retryFor }: { registrationId: Id<"free_registrations">; retryFor?: number },
) {
  const guest = await ctx.db.get("free_registrations", registrationId);
  if (!guest?.marketing || guest.cancelledAt !== undefined) return null;
  if (retryFor !== undefined && guest.beehiivFailedAt !== retryFor) return null;
  const room = await settings(ctx, guest.sessionId);
  return room && room.status !== "cancelled" ? guest.email : null;
}

export const recipient = internalQuery({
  args: checkArgs,
  returns: v.union(v.string(), v.null()),
  handler: eligible,
});

export const complete = internalMutation({
  args: {
    ...checkArgs,
    observation: subscriberObservation,
    retryAfterMs: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    if (!(await eligible(ctx, args))) return;
    const { registrationId, observation, retryFor, retryAfterMs } = args;
    if (!(await recordSubscriber(ctx, registrationId, observation))) return;
    // Retry a transient provider failure once. Honor longer Retry-After values
    // by leaving the failed check visible for a later operator refresh.
    if (retryFor === undefined && !observation.status && retryAfterMs && retryAfterMs <= cooldown) {
      await ctx.scheduler.runAfter(retryAfterMs, internal.live.freeBridge.refreshSubscriber, {
        registrationId,
        retryFor: observation.at,
      });
    }
  },
});
