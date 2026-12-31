import { ConvexError, v } from "convex/values";
import { registrationReport, reportDays, type Visit } from "../../lib/live/workshop-analytics";
import { Q1_SESSIONS } from "../../lib/live/q1";
import type {
  AdminCommand,
  AdminGuest,
  AdminResult,
  AdminWorkshop,
  WorkshopData,
} from "../../lib/live/workshop-admin";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { action, env, internalQuery, mutation, type MutationCtx } from "../_generated/server";
import { requireSuperAdmin } from "../admin/superAdmin";
import { bookingSetup, readiness, settings } from "./freeBooking";
import { lumaReport } from "./luma";
import { roster } from "./freeOperator";
import { sessionStatus } from "./freeTables";

// Only the operator's named reporting fields are returned. In particular, never
// pass through raw attribution, private rooms, replay URLs or provider records.
function toGuest(row: Doc<"free_registrations">): AdminGuest {
  const { acquisition, placement, emailTouch } = row.attribution ?? {};
  return {
    registrationId: row._id,
    email: row.email,
    firstName: row.firstName,
    confirmedAt: row.confirmedAt,
    attended: row.attended,
    marketing: row.marketing,
    beehiivStatus: row.beehiivStatus,
    beehiivCheckedAt: row.beehiivCheckedAt,
    beehiivFailedAt: row.beehiivFailedAt,
    beehiivCreated: row.beehiivCreated,
    source: acquisition?.utm_source,
    campaign: acquisition?.utm_campaign,
    placement: placement?.utm_content,
    emailTouch: emailTouch?.utm_campaign ?? emailTouch?.utm_content,
  };
}

// Actions have no database access. Their internal reads receive the same
// verified identity and a server-supplied clock for stored session expiry.
export const authorizedRoom = internalQuery({
  args: { sessionId: v.string(), now: v.number() },
  handler: async (ctx, { sessionId, now }): Promise<AdminWorkshop> => {
    await requireSuperAdmin(ctx, now);
    const workshop = Q1_SESSIONS.find((s) => s.id === sessionId);
    if (!workshop) throw new ConvexError({ code: "NOT_FOUND" });
    const row = await settings(ctx, sessionId);
    const endsAt = row?.endsAt ?? Date.parse(workshop.endsAt);
    return {
      sessionId,
      title: workshop.title,
      theme: workshop.theme,
      startsAt: row?.startsAt ?? Date.parse(workshop.startsAt),
      endsAt,
      registrationClosesAt: row?.registrationClosesAt ?? endsAt,
      revision: row?.revision ?? 0,
      status: row?.status ?? "unconfigured",
      capacity: row?.capacity ?? 0,
      hasReplay: Boolean(row?.replayUrl),
      guests: row ? (await roster(ctx, sessionId)).map(toGuest) : [],
    };
  },
});

export const authorizedFailures = internalQuery({
  args: { now: v.number() },
  handler: async (ctx, { now }): Promise<WorkshopData["failed"]> => {
    await requireSuperAdmin(ctx, now);
    const jobs = await ctx.runQuery(internal.live.freeJobs.failed, {});
    const failed: WorkshopData["failed"] = [];
    const ids = [...new Set(jobs.map((job) => job.registrationId))];
    const sessions = new Map(
      await Promise.all(
        ids.map(async (id) => {
          const guest = await ctx.db.get("free_registrations", id);
          return [id, guest?.sessionId] as const;
        }),
      ),
    );
    for (const job of jobs) {
      const sessionId = sessions.get(job.registrationId);
      if (sessionId)
        failed.push({
          jobId: job._id,
          sessionId,
          kind: job.kind,
          attempts: job.attempts,
          dueAt: job.dueAt,
        });
    }
    return failed;
  },
});

export const overview = action({
  args: {},
  handler: async (ctx): Promise<WorkshopData> => {
    const asOf = Date.now();
    const read = ({ id }: { id: string }) =>
      ctx.runQuery(internal.live.freeAdmin.authorizedRoom, { sessionId: id, now: Date.now() });
    // Authenticate before fan-out. Each bounded room has its own read budget.
    // The final check also rejects access lost while assembling the roster.
    const first = await read(Q1_SESSIONS[0]);
    const remaining = await Promise.all(Q1_SESSIONS.slice(1).map(read));
    const sessions = [first, ...remaining];
    const luma = await lumaReport(ctx, sessions);
    let analytics: WorkshopData["analytics"];
    try {
      const visits: Visit[] = [];
      let cursor: string | null = null;
      const firstDay = reportDays(asOf)[0];
      // Bound fan-out and suppress incomplete denominators on overload.
      for (let i = 0; i < 20; i++) {
        const result: { page: Visit[]; isDone: boolean; continueCursor: string } =
          await ctx.runQuery(internal.live.freeAnalytics.read, {
            now: Date.now(), firstDay, paginationOpts: { cursor, numItems: 1000 },
          });
        visits.push(...result.page);
        if (result.isDone) {
          analytics = registrationReport(sessions, asOf, visits);
          break;
        }
        cursor = result.continueCursor;
      }
    } catch {
      // Keep guest management available if measurement reads fail.
    }
    const failed = await ctx.runQuery(internal.live.freeAdmin.authorizedFailures, {
      now: Date.now(),
    });
    return {
      asOf,
      analytics,
      bookingReady: readiness(),
      bookingSetup: bookingSetup(),
      beehiivReady: Boolean(env.BEEHIIV_API_KEY?.trim() && env.BEEHIIV_PUBLICATION_ID?.trim()),
      sessions,
      luma,
      failed,
    };
  },
});

const commandValidator = v.union(
  v.object({
    kind: v.literal("configure"),
    sessionId: v.string(),
    expectedRevision: v.number(),
    status: sessionStatus,
    capacity: v.optional(v.number()),
    room: v.optional(v.string()),
    startsAt: v.optional(v.number()),
    registrationClosesAt: v.optional(v.number()),
  }),
  v.object({
    kind: v.literal("attendance"),
    sessionId: v.string(),
    entries: v.array(
      v.object({ registrationId: v.id("free_registrations"), attended: v.boolean() }),
    ),
  }),
  v.object({ kind: v.literal("cancelRegistration"), registrationId: v.id("free_registrations") }),
  v.object({ kind: v.literal("shareReplay"), sessionId: v.string(), recording: v.string() }),
  v.object({ kind: v.literal("retry"), jobId: v.id("free_delivery_jobs") }),
);

export async function auditWorkshop(
  ctx: MutationCtx,
  adminId: Id<"users">,
  kind: string,
  subjectId: string,
  now: number,
  metadata: Record<string, number | string | boolean> = {},
) {
  const subjectType =
    kind === "cancelRegistration"
      ? "free_registrations"
      : kind === "retry"
        ? "free_delivery_jobs"
        : "free_session_settings";
  await ctx.db.insert("audit_events", {
    ownerId: adminId,
    actorType: "user",
    actorUserId: adminId,
    action: "workshop." + kind,
    subjectType,
    subjectId,
    metadata: JSON.stringify(metadata),
    createdAt: now,
  });
}

// Nested mutations keep the operator rules, scheduler writes, admin check and
// audit in one transaction. Do not log the request or include links in metadata.
async function apply(
  ctx: MutationCtx,
  command: AdminCommand,
  adminId: Id<"users">,
  now: number,
): Promise<AdminResult> {
  const { freeOperator, freeJobs } = internal.live;
  switch (command.kind) {
    case "configure": {
      const { kind, room, ...fields } = command;
      if (fields.status === "open" && !readiness())
        return {
          ok: false,
          message: "Check the registration and email settings before opening this workshop.",
        };
      const result = await ctx.runMutation(freeOperator.configure, { ...fields, joinUrl: room });
      await auditWorkshop(ctx, adminId, kind, command.sessionId, now, {
        status: result.status,
        revision: result.revision,
        capacity: result.capacity,
        startsAt: result.startsAt,
        registrationClosesAt: result.registrationClosesAt,
      });
      break;
    }
    case "attendance": {
      const { kind, sessionId, entries } = command;
      const changed = await ctx.runMutation(freeOperator.attendance, { sessionId, entries });
      if (changed) await auditWorkshop(ctx, adminId, kind, sessionId, now, { changed });
      break;
    }
    case "cancelRegistration": {
      const { registrationId } = command;
      if (!(await ctx.runMutation(freeOperator.cancelRegistration, { registrationId })))
        return { ok: false, message: "This registration can no longer be cancelled." };
      await auditWorkshop(ctx, adminId, command.kind, registrationId, now);
      break;
    }
    case "shareReplay": {
      const { sessionId, recording } = command;
      if (!(await ctx.runMutation(freeOperator.shareReplay, { sessionId, replayUrl: recording })))
        return { ok: false, message: "A replay has already been shared for this workshop." };
      await auditWorkshop(ctx, adminId, command.kind, sessionId, now);
      break;
    }
    case "retry": {
      const { jobId } = command;
      if (!(await ctx.runMutation(freeJobs.retry, { jobId })))
        return { ok: false, message: "This delivery is no longer awaiting retry." };
      await auditWorkshop(ctx, adminId, command.kind, jobId, now);
      break;
    }
  }
  return { ok: true };
}

export const manage = mutation({
  args: { command: commandValidator },
  returns: v.union(
    v.object({ ok: v.literal(true) }),
    v.object({ ok: v.literal(false), message: v.string() }),
  ),
  handler: async (ctx, { command }): Promise<AdminResult> => {
    const now = Date.now();
    const admin = await requireSuperAdmin(ctx, now);
    try {
      return await apply(ctx, command, admin.user._id, now);
    } catch (error) {
      if (error instanceof ConvexError && error.data?.code === "INVALID_WORKSHOP") {
        return { ok: false, message: error.data.message };
      }
      throw error;
    }
  },
});
