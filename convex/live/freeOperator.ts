// Operator-only controls. Opening a date is an explicit action after room and mail checks.
import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import { Q1_SESSIONS } from "../../lib/live/q1";
import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import {
  internalAction,
  internalMutation,
  internalQuery,
  type MutationCtx,
  type QueryCtx,
} from "../_generated/server";
import { enqueue, reminders, settings } from "./freeBooking";
import { sessionStatus } from "./freeTables";

// One revision schedules at most three messages per seat, in the same transaction.
const MAX_CAPACITY = 150;
export function roster(ctx: QueryCtx, sessionId: string) {
  return ctx.db
    .query("free_registrations")
    .withIndex("by_sessionId_and_cancelledAt", (q) =>
      q.eq("sessionId", sessionId).eq("cancelledAt", undefined),
    )
    .take(MAX_CAPACITY);
}

// Safe operator feedback only. Never include a private link, email or the raw input.
function invalidCommand(message: string) {
  return new ConvexError({ code: "INVALID_WORKSHOP", message });
}

function privateLink(value: string) {
  const invalid = invalidCommand("Enter a private HTTPS link.");
  if (value.length > 2048 || /\s/.test(value) || !/^https:\/\//i.test(value)) throw invalid;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw invalid;
  }
  if (url.username || url.password) throw invalid;
  return url.href;
}

async function notifyCancelled(
  ctx: MutationCtx,
  guest: Doc<"free_registrations">,
  inviteRevision: number,
  index = 0,
) {
  await enqueue(ctx, guest._id, inviteRevision, "cancel", index);
  if (guest.marketing) await enqueue(ctx, guest._id, inviteRevision, "cancelled", index);
}

export const configure = internalMutation({
  args: {
    sessionId: v.string(),
    expectedRevision: v.number(),
    status: sessionStatus,
    capacity: v.optional(v.number()),
    joinUrl: v.optional(v.string()),
    startsAt: v.optional(v.number()),
    registrationClosesAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { sessionId, status } = args;
    const item = Q1_SESSIONS.find((s) => s.id === sessionId);
    if (!item) throw invalidCommand("Choose a workshop in the current series.");
    const previous = await settings(ctx, sessionId);
    if ((previous?.revision ?? 0) !== args.expectedRevision)
      throw invalidCommand("This workshop has changed. Refresh before editing it.");
    if (previous?.status === "cancelled")
      throw invalidCommand("Cancelled workshops cannot be reopened.");
    const capacity = args.capacity ?? previous?.capacity;
    if (
      !capacity ||
      !Number.isSafeInteger(capacity) ||
      capacity < (previous?.confirmed || 1) ||
      capacity > MAX_CAPACITY
    ) {
      throw invalidCommand("Capacity must cover the confirmed seats and be between 1 and 150.");
    }
    const joinUrl = privateLink(args.joinUrl ?? previous?.joinUrl ?? "");
    const startsAt = args.startsAt ?? previous?.startsAt ?? Date.parse(item.startsAt);
    const endsAt = startsAt + (Date.parse(item.endsAt) - Date.parse(item.startsAt));
    const moved = previous && startsAt !== previous.startsAt;
    const registrationClosesAt =
      args.registrationClosesAt ??
      (moved
        ? previous.registrationClosesAt + startsAt - previous.startsAt
        : (previous?.registrationClosesAt ?? endsAt));
    if (
      !Number.isSafeInteger(startsAt) ||
      !Number.isFinite(new Date(endsAt).valueOf()) ||
      !Number.isSafeInteger(registrationClosesAt) ||
      registrationClosesAt > endsAt ||
      (moved && startsAt <= Date.now()) ||
      (status === "open" && registrationClosesAt <= Date.now()) ||
      (previous && previous.endsAt <= Date.now() && previous.status !== "postponed")
    ) {
      throw invalidCommand("Check the workshop time and registration cutoff.");
    }
    if (status === "announced" && (previous?.confirmed || startsAt <= Date.now())) {
      throw invalidCommand("Only future workshops without confirmed seats can be announced.");
    }
    const suspended = status === "cancelled" || status === "postponed";
    const revised =
      !previous ||
      moved ||
      previous.joinUrl !== joinUrl ||
      (suspended && previous.status !== status) ||
      (previous.status === "postponed" && !suspended);
    const revision = args.expectedRevision + 1;
    const inviteRevision = revised ? revision : previous.inviteRevision;
    const fields = {
      sessionId,
      revision,
      inviteRevision,
      capacity,
      joinUrl,
      status,
      startsAt,
      endsAt,
      registrationClosesAt,
      confirmed: previous?.confirmed ?? 0,
    };
    if (!previous) await ctx.db.insert("free_session_settings", fields);
    else {
      await ctx.db.patch("free_session_settings", previous._id, fields);
      if (revised) {
        for (const [index, guest] of (await roster(ctx, sessionId)).entries()) {
          if (status === "postponed")
            await enqueue(ctx, guest._id, inviteRevision, "cancel", index);
          else if (status === "cancelled") await notifyCancelled(ctx, guest, inviteRevision, index);
          else {
            await enqueue(ctx, guest._id, inviteRevision, "update", index);
            await reminders(ctx, { ...previous, ...fields }, guest._id, index);
          }
        }
      }
    }
    return {
      sessionId,
      revision,
      status,
      startsAt,
      endsAt,
      registrationClosesAt,
      capacity,
      confirmed: fields.confirmed,
    };
  },
});

export const list = internalQuery({
  args: { sessionId: v.string(), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { sessionId, paginationOpts }) => {
    const row = await settings(ctx, sessionId);
    if (!row) return null;
    const { revision, status, startsAt, endsAt, registrationClosesAt, confirmed, capacity } = row;
    const guests = await ctx.db
      .query("free_registrations")
      .withIndex("by_sessionId_and_email", (q) => q.eq("sessionId", sessionId))
      .paginate(paginationOpts);
    return {
      revision,
      status,
      startsAt,
      endsAt,
      registrationClosesAt,
      confirmed,
      capacity,
      guests,
    };
  },
});

export const cancelRegistration = internalMutation({
  args: { registrationId: v.id("free_registrations") },
  handler: (ctx, { registrationId }) => releaseSeat(ctx, registrationId, false),
});

export async function releaseSeat(
  ctx: MutationCtx,
  registrationId: Doc<"free_registrations">["_id"],
  byGuest: boolean,
) {
  const guest = await ctx.db.get("free_registrations", registrationId);
  if (!guest || guest.cancelledAt) return false;
  const row = await settings(ctx, guest.sessionId);
  if (
    !row ||
    row.status === "cancelled" ||
    (row.endsAt <= Date.now() && row.status !== "postponed")
  )
    return false;
  await ctx.db.patch("free_registrations", guest._id, {
    cancelledAt: Date.now(),
    releasedByGuest: byGuest || undefined,
    // An old booking request must not reclaim a seat after a later release.
    calendarOffset: byGuest ? (guest.calendarOffset ?? 0) + 1 : guest.calendarOffset,
  });
  await ctx.db.patch("free_session_settings", row._id, { confirmed: row.confirmed - 1 });
  if (row.status !== "postponed") await notifyCancelled(ctx, guest, row.revision + 1);
  else if (guest.marketing) await enqueue(ctx, guest._id, row.inviteRevision, "cancelled");
  return true;
}

export const attendance = internalMutation({
  args: {
    sessionId: v.string(),
    entries: v.array(
      v.object({
        registrationId: v.id("free_registrations"),
        attended: v.boolean(),
      }),
    ),
  },
  handler: async (ctx, { sessionId, entries }) => {
    const row = await settings(ctx, sessionId);
    if (
      !row ||
      row.endsAt > Date.now() ||
      row.status === "cancelled" ||
      row.status === "postponed" ||
      entries.length > MAX_CAPACITY
    )
      throw invalidCommand("Attendance requires a finished workshop.");
    if (
      !entries.length ||
      new Set(entries.map((entry) => entry.registrationId)).size !== entries.length
    )
      throw invalidCommand("Select each guest at most once.");
    let changed = 0;
    for (const [index, { registrationId, attended }] of entries.entries()) {
      const guest = await ctx.db.get("free_registrations", registrationId);
      if (!guest || guest.sessionId !== sessionId || guest.cancelledAt)
        throw invalidCommand("Choose current registrations from this workshop.");
      if (guest.attended === attended) continue;
      await ctx.db.patch("free_registrations", guest._id, { attended });
      changed++;
      if (guest.marketing) {
        await enqueue(ctx, guest._id, row.inviteRevision, attended ? "attended" : "no-show", index);
      }
    }
    return changed;
  },
});

export const shareReplay = internalMutation({
  args: { sessionId: v.string(), replayUrl: v.string() },
  handler: async (ctx, { sessionId, replayUrl }) => {
    const row = await settings(ctx, sessionId);
    if (
      !row ||
      row.endsAt > Date.now() ||
      row.status === "cancelled" ||
      row.status === "postponed"
    ) {
      throw invalidCommand("Replay requires a finished workshop.");
    }
    if (row.replayUrl) return false;
    await ctx.db.patch("free_session_settings", row._id, { replayUrl: privateLink(replayUrl) });
    for (const [index, guest] of (await roster(ctx, sessionId)).entries()) {
      await enqueue(ctx, guest._id, row.inviteRevision, "replay", index);
    }
    return true;
  },
});

// One bounded read per room keeps even a series with long UTM labels below
// the transaction read limit. This projection never leaves the internal API.
export const reportSession = internalQuery({
  args: { sessionId: v.string() },
  handler: async (ctx, { sessionId }) => {
    const row = await settings(ctx, sessionId);
    if (!row || row.status === "cancelled" || row.status === "postponed") return null;
    const guests = await roster(ctx, sessionId);
    return guests.map(({ email, confirmedAt, attended, marketing, attribution }) => ({
      email,
      confirmedAt,
      attended,
      marketing,
      source: attribution?.acquisition?.utm_source ?? null,
    }));
  },
});

function counts() {
  return { confirmed: 0, attended: 0, noShow: 0, unknown: 0, optedIn: 0 };
}
type Counts = ReturnType<typeof counts>;
type SeriesReport = {
  sessions: (Counts & { sessionId: string })[];
  totals: Counts;
  uniquePeople: number;
  uniqueAttendees: number;
  firstSource: { source: string | null; people: number }[];
};

// Attendance counts are per seat. Series audience and acquisition counts use
// one person per normalized email, attributed to their first active signup.
export const report = internalAction({
  args: {},
  handler: async (ctx): Promise<SeriesReport> => {
    const sessions: SeriesReport["sessions"] = [];
    const first = new Map<string, { confirmedAt: number; source: string | null }>();
    const attendees = new Set<string>();
    const totals = counts();
    for (const { id: sessionId } of Q1_SESSIONS) {
      const guests = await ctx.runQuery(internal.live.freeOperator.reportSession, { sessionId });
      if (!guests) continue;
      const session = { sessionId, ...counts() };
      for (const guest of guests) {
        const { email, confirmedAt, attended, source } = guest;
        if (confirmedAt < (first.get(email)?.confirmedAt ?? Infinity))
          first.set(email, { confirmedAt, source });
        if (attended) attendees.add(email);
        for (const group of [totals, session]) {
          group.confirmed++;
          group[attended === undefined ? "unknown" : attended ? "attended" : "noShow"]++;
          if (guest.marketing) group.optedIn++;
        }
      }
      sessions.push(session);
    }
    const sources = new Map<string | null, number>();
    for (const { source } of first.values()) sources.set(source, (sources.get(source) ?? 0) + 1);
    const firstSource = Array.from(sources, ([source, people]) => ({ source, people }));
    return {
      sessions,
      totals,
      uniquePeople: first.size,
      uniqueAttendees: attendees.size,
      firstSource,
    };
  },
});
