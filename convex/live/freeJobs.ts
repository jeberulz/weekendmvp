import { v } from "convex/values";
import { Q1_SESSIONS } from "../../lib/live/q1";
import type { WorkshopDelivery } from "./freeDelivery";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, internalQuery, type MutationCtx } from "../_generated/server";
import { settings } from "./freeBooking";
import { subscriberObservation, type SubscriberObservation } from "./freeTables";

const jobArgs = { jobId: v.id("free_delivery_jobs") };
const retryDelays = [60_000, 300_000, 900_000];
// Beehiiv may return pending or validating while processing a new address.
// Keep checking the opt-in independently of short-lived workshop reminders.
const optInDelays = [...retryDelays, 3600_000, 6 * 3600_000, 24 * 3600_000];
const lease = 120_000;

// Check every delayed send against the current session and registration, including
// retries. Closing registration alone does not cancel existing confirmations.
function eligible(
  job: Doc<"free_delivery_jobs">,
  guest: Doc<"free_registrations">,
  session: Doc<"free_session_settings">,
) {
  const individual = guest.cancelledAt !== undefined;
  const suspended = session.status === "cancelled" || session.status === "postponed";
  const current = session.inviteRevision === job.inviteRevision;
  if (job.kind === "cancel" || job.kind === "cancelled") {
    return (individual || (current && suspended)) && (job.kind === "cancel" || guest.marketing);
  }
  if (individual || session.status === "cancelled") return false;
  if (job.kind === "registered")
    return guest.marketing && Date.now() - guest.confirmedAt < 48 * 3600_000;
  if (suspended) return false;
  switch (job.kind) {
    case "attended":
      return guest.marketing && guest.attended === true;
    case "no-show":
      return guest.marketing && guest.attended === false;
    case "replay":
      return current && Boolean(session.replayUrl);
    case "reminder24":
      return current && Date.now() < session.startsAt - 3600_000;
    case "reminder1":
      return current && Date.now() < session.startsAt;
    default:
      return current && Date.now() < session.endsAt;
  }
}

function subscriberAlreadyKnown(guest: Doc<"free_registrations">) {
  // False records an existing subscriber. Keep that knowledge even if a
  // later GET says the address has been removed.
  return (
    guest.beehiivCreated !== undefined ||
    (guest.beehiivStatus !== undefined && guest.beehiivStatus !== "missing")
  );
}

// A confirmation can cover a whole selection. Re-evaluate every seat on
// every attempt, including the original first seat. A move or cancellation
// receives its own separate calendar message and cannot hide the other dates.
async function deliveryInput(
  ctx: MutationCtx,
  job: Doc<"free_delivery_jobs">,
): Promise<WorkshopDelivery | null> {
  const invites = job.kind === "confirmation" ? [job, ...(job.additionalInvites ?? [])] : [job];
  let primary: WorkshopDelivery | null = null;
  for (const { registrationId, inviteRevision } of invites) {
    const guest = await ctx.db.get("free_registrations", registrationId);
    if (!guest || (primary && guest.email !== primary.email)) continue;
    // Additional invitations only come from initial, public bookings.
    const offset = registrationId === job.registrationId ? job.calendarOffset : undefined;
    if (guest.calendarOffset !== offset) continue;
    const row = await settings(ctx, guest.sessionId);
    const info = Q1_SESSIONS.find((s) => s.id === guest.sessionId);
    if (!row || !info || !eligible({ ...job, inviteRevision }, guest, row)) continue;
    const details = {
      sessionId: row.sessionId,
      title: info.title,
      agendaTitle: info.agendaTitle,
      revision: inviteRevision + (guest.calendarOffset ?? 0),
      joinUrl: row.joinUrl,
      startsAt: new Date(row.startsAt).toISOString(),
      endsAt: new Date(row.endsAt).toISOString(),
    };
    if (primary) {
      (primary.additionalSessions ??= []).push(details);
      continue;
    }
    primary = {
      ...details,
      kind: job.kind,
      idempotencyKey: "workshop-" + job._id,
      generatedAt: job.dueAt,
      registrationId: guest._id,
      theme: info.theme,
      email: guest.email,
      firstName: guest.firstName,
      postponed: row.status === "postponed" && guest.cancelledAt === undefined,
      replayUrl: row.replayUrl,
      marketing: guest.marketing,
      subscriberAlreadyKnown: subscriberAlreadyKnown(guest),
      timeZone: guest.timeZone,
    };
  }
  return primary;
}

export const claim = internalMutation({
  args: jobArgs,
  handler: async (ctx, { jobId }): Promise<{ input: WorkshopDelivery; attempt: number } | null> => {
    const job = await ctx.db.get("free_delivery_jobs", jobId);
    if (!job || job.state !== "pending" || job.dueAt > Date.now()) return null;
    const input = await deliveryInput(ctx, job);
    if (!input) {
      await ctx.db.patch("free_delivery_jobs", jobId, { state: "skipped" });
      return null;
    }
    const attempt = job.attempts + 1;
    await ctx.db.patch("free_delivery_jobs", jobId, {
      state: "sending",
      attempts: attempt,
    });
    // If the provider action exits unexpectedly, recover using the same provider key.
    await ctx.scheduler.runAfter(lease, internal.live.freeJobs.finish, {
      jobId,
      attempt,
      ok: false,
    });
    return { attempt, input };
  },
});

// Preserve the last good status during a provider outage. A slow response
// must not override a newer manual refresh or a later verification attempt.
export async function recordSubscriber(
  ctx: MutationCtx,
  registrationId: Id<"free_registrations">,
  observation: SubscriberObservation,
) {
  const guest = await ctx.db.get("free_registrations", registrationId);
  if (!guest?.marketing) return false;
  const { at, status, created } = observation;
  const stale = at < Math.max(guest.beehiivCheckedAt ?? 0, guest.beehiivFailedAt ?? 0);
  if (stale) {
    if (created === true && !guest.beehiivCreated) {
      await ctx.db.patch("free_registrations", registrationId, {
        beehiivCreated: true,
      });
    }
    return false;
  }
  if (status === undefined) {
    await ctx.db.patch("free_registrations", registrationId, {
      beehiivFailedAt: at,
    });
  } else {
    await ctx.db.patch("free_registrations", registrationId, {
      beehiivStatus: status,
      beehiivCheckedAt: at,
      beehiivFailedAt: undefined,
      // A later GET can confirm activation, never claim a new subscriber.
      beehiivCreated:
        status === "missing" && !subscriberAlreadyKnown(guest)
          ? undefined
          : guest.beehiivCreated === true || created === true,
    });
  }
  return true;
}

export const finish = internalMutation({
  args: {
    ...jobArgs,
    attempt: v.number(),
    ok: v.boolean(),
    observation: v.optional(subscriberObservation),
  },
  handler: async (ctx, { jobId, attempt, ok, observation }) => {
    const job = await ctx.db.get("free_delivery_jobs", jobId);
    if (!job || job.state !== "sending" || job.attempts !== attempt) return;
    if (observation) await recordSubscriber(ctx, job.registrationId, observation);
    const delays = job.kind === "registered" ? optInDelays : retryDelays;
    const delay = delays[attempt - 1];
    if (ok || delay === undefined) {
      await ctx.db.patch("free_delivery_jobs", jobId, {
        state: ok ? "sent" : "failed",
      });
      return;
    }
    await ctx.db.patch("free_delivery_jobs", jobId, { state: "pending" });
    await ctx.scheduler.runAfter(delay, internal.live.freeBridge.deliver, {
      jobId,
    });
  },
});

export const failed = internalQuery({
  args: {},
  handler: (ctx) =>
    ctx.db
      .query("free_delivery_jobs")
      .withIndex("by_state_and_dueAt", (q) => q.eq("state", "failed"))
      .take(100),
});

export const retry = internalMutation({
  args: jobArgs,
  handler: async (ctx, { jobId }) => {
    const job = await ctx.db.get("free_delivery_jobs", jobId);
    if (!job || job.state !== "failed") return false;
    await ctx.db.patch("free_delivery_jobs", jobId, { state: "pending" });
    await ctx.scheduler.runAfter(0, internal.live.freeBridge.deliver, {
      jobId,
    });
    return true;
  },
});
