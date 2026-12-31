import { HOUR, RateLimiter } from "@convex-dev/rate-limiter";
import { v, type Infer } from "convex/values";
import { Q1_SESSIONS } from "../../lib/live/q1";
import { components, internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import {
  env,
  internalMutation,
  internalQuery,
  query,
  type MutationCtx,
  type QueryCtx,
} from "../_generated/server";
import {
  publicAvailability,
  receipt,
  reservation,
  type DeliveryKind,
  type InviteSnapshot,
  type SeatResult,
} from "./freeTables";

type Settings = Doc<"free_session_settings">;
type RegistrationId = Id<"free_registrations">;

const limiter = new RateLimiter(components.rateLimiter, {
  liveRecipient: { kind: "token bucket", rate: 6, period: HOUR, capacity: 4 },
  liveGuest: { kind: "token bucket", rate: 12, period: HOUR, capacity: 12 },
});

export function settings(ctx: Pick<QueryCtx, "db">, sessionId: string) {
  return ctx.db
    .query("free_session_settings")
    .withIndex("by_sessionId", (q) => q.eq("sessionId", sessionId))
    .unique();
}

// Only the authenticated admin overview exposes these flags. Never pass
// credential values, address fragments or private room URLs to the client.
export function bookingSetup() {
  return {
    signingKey: (env.LIVE_REGISTER_SECRET?.length ?? 0) >= 32,
    deliveryKey: Boolean(env.LIVE_RESEND_API_KEY?.trim()),
    sender: Boolean(env.LIVE_RESEND_FROM?.trim()),
    enabled: env.LIVE_REGISTRATION_ENABLED === "true",
  };
}

export function readiness() {
  return Object.values(bookingSetup()).every(Boolean);
}

export function statusAt(row: Settings, now: number) {
  if (row.status !== "open") return row.status;
  if (now >= row.registrationClosesAt || now >= row.endsAt) return "closed";
  return row.confirmed >= row.capacity ? "full" : "open";
}

// Without a signing key, expose only the dates and times of public announcements.
// An explicit closure, cancellation or postponement always overrides the catalogue.
export const announcements = query({
  args: {},
  returns: v.record(v.string(), v.object({ startsAt: v.number(), endsAt: v.number() })),
  handler: async (ctx) => {
    const dates: Record<string, { startsAt: number; endsAt: number }> = {};
    for (const item of Q1_SESSIONS) {
      const row = await settings(ctx, item.id);
      if (row && row.status !== "announced") continue;
      dates[item.id] = {
        startsAt: row?.startsAt ?? Date.parse(item.startsAt),
        endsAt: row?.endsAt ?? Date.parse(item.endsAt),
      };
    }
    return dates;
  },
});

// Only public fields cross the handoff. The clock is supplied by a server action.
export const availability = internalQuery({
  args: { now: v.number() },
  returns: v.record(v.string(), publicAvailability),
  handler: async (ctx, { now }) => {
    const result: Record<string, Infer<typeof publicAvailability>> = {};
    for (const { id } of Q1_SESSIONS) {
      const row = await settings(ctx, id);
      if (!row) continue;
      const { startsAt, endsAt, registrationClosesAt, revision } = row;
      const status = statusAt(row, now);
      result[id] = {
        startsAt,
        endsAt,
        registrationClosesAt,
        revision,
        status: status === "open" && !readiness() ? "closed" : status,
      };
    }
    return result;
  },
});

export async function enqueue(
  ctx: MutationCtx,
  registrationId: RegistrationId,
  inviteRevision: number,
  kind: DeliveryKind,
  batchIndex = 0,
  {
    dueAt = Date.now(),
    additionalInvites,
  }: { dueAt?: number; additionalInvites?: InviteSnapshot[] } = {},
) {
  const jobId = await ctx.db.insert("free_delivery_jobs", {
    registrationId,
    calendarOffset: (await ctx.db.get("free_registrations", registrationId))?.calendarOffset,
    inviteRevision,
    kind,
    dueAt,
    additionalInvites,
    state: "pending",
    attempts: 0,
  });
  // Space roster-wide mailings to avoid sending the entire room to a provider
  // in one burst. The nominal due time stays stable across delivery retries.
  await ctx.scheduler.runAt(dueAt + batchIndex * 1000, internal.live.freeBridge.deliver, { jobId });
}

export async function reminders(
  ctx: MutationCtx,
  row: Settings,
  registrationId: RegistrationId,
  seatIndex: number,
) {
  for (const hours of [24, 1]) {
    const dueAt = row.startsAt - hours * HOUR;
    if (dueAt > Date.now()) {
      await enqueue(
        ctx,
        registrationId,
        row.inviteRevision,
        hours === 24 ? "reminder24" : "reminder1",
        seatIndex,
        { dueAt },
      );
    }
  }
}

type Request = Infer<typeof reservation>;
type Selection = { sessionId: string; revision: number };

function selections(args: Request): Selection[] | null {
  if (args.sessions && (args.sessionId !== undefined || args.revision !== undefined)) return null;
  const choices =
    args.sessions ??
    (args.sessionId && args.revision !== undefined
      ? [{ sessionId: args.sessionId, revision: args.revision }]
      : []);
  if (
    !choices.length ||
    choices.length > Q1_SESSIONS.length ||
    new Set(choices.map((c) => c.sessionId)).size !== choices.length ||
    choices.some(
      (c) =>
        !Q1_SESSIONS.some((s) => s.id === c.sessionId) ||
        !Number.isSafeInteger(c.revision) ||
        c.revision < 1,
    )
  )
    return null;
  return choices;
}

type NewSeat = { registrationId: RegistrationId; row: Settings };
async function reserveSeat(
  ctx: MutationCtx,
  args: Request,
  { sessionId, revision }: Selection,
  newSeats: NewSeat[],
  privateBooking: boolean,
): Promise<SeatResult> {
  const row = await settings(ctx, sessionId);
  if (!row) return { sessionId, ok: false, error: "closed" };
  const now = Date.now();
  const status = statusAt(row, now);
  if (status === "announced") return { sessionId, ok: false, error: "closed" };
  if (status === "cancelled" || status === "postponed")
    return { sessionId, ok: false, error: status };
  if (row.revision !== revision) return { sessionId, ok: false, error: "changed" };
  const { marketing, firstName, attribution, timeZone } = args;
  const email = args.email.trim().toLowerCase();
  const previous = await ctx.db
    .query("free_registrations")
    .withIndex("by_sessionId_and_email", (q) => q.eq("sessionId", sessionId).eq("email", email))
    .unique();

  // Retries do not reveal private access, edit consent or consume another seat.
  if (previous) {
    if (previous.cancelledAt === undefined) return { sessionId, ok: true, created: false };
    if (!privateBooking || !previous.releasedByGuest)
      return { sessionId, ok: false, error: "closed" };
  }
  if (status !== "open") return { sessionId, ok: false, error: status };
  // A rebooking supersedes all jobs for the previous seat and its CANCEL sequence.
  const registrationId =
    previous?._id ??
    (await ctx.db.insert("free_registrations", {
      sessionId,
      email,
      firstName,
      timeZone,
      marketing,
      attribution,
      confirmedAt: now,
    }));
  if (previous) {
    await ctx.db.patch("free_registrations", registrationId, {
      cancelledAt: undefined,
      releasedByGuest: undefined,
      confirmedAt: now,
      calendarOffset: (previous.calendarOffset ?? 0) + row.revision + 2,
      attended: undefined,
      marketing,
      timeZone,
    });
  }
  await ctx.db.patch("free_session_settings", row._id, { confirmed: row.confirmed + 1 });
  newSeats.push({ row, registrationId });
  return { sessionId, ok: true, created: true };
}

export const reserve = internalMutation({
  args: reservation,
  returns: receipt,
  handler: (ctx, args): Promise<Infer<typeof receipt>> => reserveDates(ctx, args, false),
});

export async function reserveDates(
  ctx: MutationCtx,
  args: Request,
  privateBooking: boolean,
): Promise<Infer<typeof receipt>> {
  if (!readiness()) return { ok: false, error: "unavailable" };
  const choices = selections(args);
  if (!choices) return { ok: false, error: "invalid" };
  // Charge one request per browser network and one per normalized address,
  // regardless of the number of dates selected in this transaction.
  if (
    !(await limiter.limit(ctx, "liveGuest", { key: args.rateKey })).ok ||
    !(await limiter.limit(ctx, "liveRecipient", { key: args.recipientKey })).ok
  ) {
    return { ok: false, error: "limited" };
  }
  const newSeats: NewSeat[] = [];
  const results: SeatResult[] = [];
  for (const choice of choices)
    results.push(await reserveSeat(ctx, args, choice, newSeats, privateBooking));

  if (newSeats.length) {
    if (args.visit) {
      try {
        await ctx.runMutation(internal.live.freeAnalytics.convert, {
          visit: args.visit,
          seats: newSeats.map(({ registrationId }) => registrationId),
        });
      } catch {
        // A failed measurement subtransaction must not lose a seat or its mail.
      }
    }
    const [primary, ...other] = newSeats.map(({ registrationId, row }) => ({
      registrationId,
      inviteRevision: row.inviteRevision,
    }));
    await enqueue(ctx, primary.registrationId, primary.inviteRevision, "confirmation", 0, {
      additionalInvites: other.length ? other : undefined,
    });
    for (const [index, { registrationId, row }] of newSeats.entries()) {
      await reminders(ctx, row, registrationId, row.confirmed);
      // Avoid several simultaneous lookups/creates for the same new subscriber.
      if (args.marketing)
        await enqueue(ctx, registrationId, row.inviteRevision, "registered", index * 5);
    }
  }
  if (args.sessions) return { ok: true, results };
  const [single] = results;
  if (single.ok) return { ok: true, created: single.created };
  return { ok: false, error: single.error === "changed" ? "closed" : single.error };
}
