import { v } from "convex/values";
import { canJoin, type GuestDate, type GuestResult } from "../../lib/live/guest";
import { Q1_SESSIONS } from "../../lib/live/q1";
import { internalMutation, internalQuery, type QueryCtx } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";
import { readiness, reserveDates, settings, statusAt } from "./freeBooking";
import { releaseSeat } from "./freeOperator";

const target = {
  sessionId: v.string(),
  revision: v.number(),
  version: v.number(),
};
const anchor = v.id("free_registrations");
type Seat = Doc<"free_registrations">;
type Reader = Pick<QueryCtx, "db">;

async function lookup(ctx: Reader, email: string, sessionId: string) {
  const [row, seat] = await Promise.all([
    settings(ctx, sessionId),
    ctx.db
      .query("free_registrations")
      .withIndex("by_sessionId_and_email", (q) => q.eq("sessionId", sessionId).eq("email", email))
      .unique(),
  ]);
  return { row, seat };
}

function active(guest: Seat | null): guest is Seat {
  return !!guest && (guest.cancelledAt === undefined || !!guest.releasedByGuest);
}

function describeDate(
  { row, seat }: Awaited<ReturnType<typeof lookup>>,
  now: number,
): GuestDate | null {
  if (!row || row.status === "cancelled" || row.status === "announced") return null;
  const { sessionId, startsAt, endsAt, revision } = row;
  const info = {
    sessionId,
    startsAt,
    endsAt,
    revision,
    version: seat?.calendarOffset ?? 0,
    inviteRevision: row.inviteRevision,
  };
  if (seat && seat.cancelledAt === undefined) {
    const postponed = row.status === "postponed";
    return {
      ...info,
      state: postponed ? "postponed" : "booked",
      attended: seat.attended,
      replay: !postponed && now >= endsAt && !!row.replayUrl,
    };
  }
  if ((!seat || seat.releasedByGuest) && readiness() && statusAt(row, now) === "open")
    return { ...info, state: "available", replay: false };
  return null;
}

// One indexed lookup per catalogue entry. Do not send room URLs, provider
// data, guest IDs, attribution or the roster with the schedule.
async function schedule(ctx: Reader, owner: Seat, now: number): Promise<GuestResult> {
  const dates = await Promise.all(
    Q1_SESSIONS.map(async ({ id }) => describeDate(await lookup(ctx, owner.email, id), now)),
  );
  return {
    schedule: {
      now,
      email: owner.email,
      firstName: owner.firstName,
      dates: dates
        .filter((d): d is GuestDate => d !== null)
        .sort((a, b) => a.startsAt - b.startsAt),
    },
  };
}

export const read = internalQuery({
  args: {
    anchor,
    now: v.number(),
    command: v.union(
      v.object({ kind: v.literal("read") }),
      v.object({
        ...target,
        kind: v.union(v.literal("join"), v.literal("replay")),
      }),
    ),
  },
  handler: async (ctx, { anchor, now, command }): Promise<GuestResult> => {
    const owner = await ctx.db.get("free_registrations", anchor);
    if (!active(owner)) return { error: "access" };
    if (command.kind === "read") return schedule(ctx, owner, now);
    const entry = await lookup(ctx, owner.email, command.sessionId);
    const date = describeDate(entry, now);
    if (
      !date ||
      date.state !== "booked" ||
      date.version !== command.version ||
      date.revision !== command.revision
    )
      return { error: "changed" };
    const url =
      command.kind === "join"
        ? canJoin(date, now) && entry.row?.joinUrl
        : date.replay && entry.row?.replayUrl;
    return url && url.startsWith("https://") ? { url } : { error: "changed" };
  },
});

export const write = internalMutation({
  args: {
    anchor,
    rateKey: v.string(),
    command: v.object({
      ...target,
      kind: v.union(v.literal("book"), v.literal("cancel")),
    }),
  },
  handler: async (ctx, { anchor, rateKey, command }): Promise<GuestResult> => {
    const owner = await ctx.db.get("free_registrations", anchor);
    if (!active(owner)) return { error: "access" };
    const { sessionId, revision, version } = command;
    const now = Date.now();
    const entry = await lookup(ctx, owner.email, sessionId);
    const date = describeDate(entry, now);
    if (!date || revision !== date.revision || version !== date.version)
      return { error: "changed" };
    if (command.kind === "cancel") {
      if (
        !entry.seat ||
        date.state === "available" ||
        (date.state !== "postponed" && now >= date.startsAt)
      )
        return { error: "changed" };
      if (!(await releaseSeat(ctx, entry.seat._id, true))) return { error: "changed" };
    } else {
      if (date.state !== "available") return { error: "changed" };
      const result = await reserveDates(
        ctx,
        {
          sessionId,
          revision,
          email: owner.email,
          firstName: owner.firstName,
          timeZone: owner.timeZone,
          marketing: false,
          rateKey,
          recipientKey: "guest:" + anchor,
        },
        true,
      );
      if (!result.ok) return { error: result.error === "limited" ? "limited" : "changed" };
    }
    return schedule(ctx, owner, now);
  },
});
