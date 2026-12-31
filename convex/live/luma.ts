import { v, type Infer } from "convex/values";
import { internal } from "../_generated/api";
import {
  action,
  env,
  internalMutation,
  internalQuery,
  type ActionCtx,
  type MutationCtx,
  type QueryCtx,
} from "../_generated/server";
import { requireSuperAdmin } from "../admin/superAdmin";
import {
  lumaSlug,
  uniqueGuests,
  type LumaImport,
  type LumaReport,
} from "../../lib/live/luma";
import type { AdminResult, AdminWorkshop } from "../../lib/live/workshop-admin";
import { lumaEvent } from "./freeTables";
const calendarId = "cal-4uocICaFyJvslvM";
const maxEvents = 30;
const maxPeople = 5000;
type Snapshot = Infer<typeof lumaEvent>;
const signingReady = () => (env.LIVE_REGISTER_SECRET?.length ?? 0) >= 32;
const failure = (message: string): AdminResult => ({ ok: false, message });
async function matcher() {
  const encode = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encode.encode(env.LIVE_REGISTER_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  async function fingerprint(value: string) {
    const bytes = new Uint8Array(
      await crypto.subtle.sign(
        "HMAC",
        key,
        encode.encode("wmvp-luma-v1:" + value),
      ),
    );
    return Array.from(bytes.slice(0, 16), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("");
  }
  async function match(emails: string[]) {
    const result: string[] = [];
    for (let i = 0; i < emails.length; i += 50) {
      result.push(
        ...(await Promise.all(
          emails
            .slice(i, i + 50)
            .map((s) => fingerprint(s.trim().toLowerCase())),
        )),
      );
    }
    return result;
  }
  return { match, version: await fingerprint("key-version") };
}

async function snapshot(
  event: LumaImport,
  key: Awaited<ReturnType<typeof matcher>>,
): Promise<Snapshot> {
  const guests = uniqueGuests(event.guests);
  const approved = guests.filter((g) => g.status === "approved");
  return {
    slug: lumaSlug(event.slug),
    title: event.title.trim(),
    startsAt: event.startsAt,
    updatedAt: Date.now(),
    matches: await key.match(approved.map((g) => g.email)),
    pending: guests.filter((g) => g.status === "pending").length,
    waitlist: guests.filter((g) => g.status === "waitlist").length,
    checkedIn: approved.filter((g) => g.checkedIn).length,
    joined: approved.filter((g) => g.joined).length,
  };
}

function current(ctx: QueryCtx) {
  return ctx.db
    .query("free_luma_reports")
    .withIndex("by_calendarId", (q) => q.eq("calendarId", calendarId))
    .unique();
}

async function audit(ctx: MutationCtx, verb: string) {
  const admin = await requireSuperAdmin(ctx, Date.now());
  await ctx.db.insert("audit_events", {
    ownerId: admin.user._id,
    actorUserId: admin.user._id,
    actorType: "user",
    action: "workshop.luma." + verb,
    subjectType: "free_luma_reports",
    subjectId: calendarId,
    metadata: "{}",
    createdAt: Date.now(),
  });
}

export const authorized = internalQuery({
  args: {},
  handler: async (ctx) => {
    await requireSuperAdmin(ctx, Date.now());
    return current(ctx);
  },
});

export async function lumaReport(
  ctx: ActionCtx,
  sessions: AdminWorkshop[],
): Promise<LumaReport> {
  const row = await ctx.runQuery(internal.live.luma.authorized, {});
  const direct = new Set(
    sessions
      .filter((s) => s.status === "open" || s.status === "closed")
      .flatMap((s) => s.guests.map((g) => g.email.trim().toLowerCase())),
  );
  const report: LumaReport = {
    canMatch: signingReady(),
    events: [],
    people: 0,
    overlap: 0,
    combined: direct.size,
    updatedAt: row?.updatedAt,
  };
  if (!row?.events.length || !signingReady()) return report;
  const key = await matcher();
  if (row.keyVersion !== key.version) {
    report.error = "The matching key changed. Reimport all guest lists.";
    return report;
  }
  const known = new Set(await key.match([...direct]));
  const people = new Set<string>();
  for (const { matches, ...stats } of row.events) {
    for (const value of matches) people.add(value);
    report.events.push({
      ...stats,
      approved: matches.length,
      overlap: matches.filter((v) => known.has(v)).length,
    });
  }
  report.events.sort((a, b) => a.startsAt - b.startsAt);
  report.people = people.size;
  report.overlap = [...people].filter((v) => known.has(v)).length;
  report.combined += report.people - report.overlap;
  return report;
}

export const saveCsv = internalMutation({
  args: {
    slug: v.string(),
    snapshot: v.optional(lumaEvent),
    keyVersion: v.string(),
  },
  handler: async (ctx, args): Promise<AdminResult> => {
    await requireSuperAdmin(ctx, Date.now());
    const row = await current(ctx);
    const events =
      row?.keyVersion === args.keyVersion
        ? row.events.filter((event) => event.slug !== args.slug)
        : [];
    if (args.snapshot) events.push(args.snapshot);
    if (
      events.length > maxEvents ||
      events.reduce((n, item) => n + item.matches.length, 0) > maxPeople
    )
      return failure(
        "Remove an old event first. Reporting supports 30 events and 5,000 approved registrations.",
      );
    await audit(ctx, args.snapshot ? "import" : "remove");
    const next = { events, updatedAt: Date.now(), keyVersion: args.keyVersion };
    if (row) await ctx.db.patch("free_luma_reports", row._id, next);
    else await ctx.db.insert("free_luma_reports", { calendarId, ...next });
    return { ok: true };
  },
});

export const manage = action({
  args: {
    command: v.union(
      v.object({ kind: v.literal("remove"), slug: v.string() }),
      v.object({
        kind: v.literal("import"),
        event: v.object({
          title: v.string(),
          startsAt: v.number(),
          slug: v.string(),
          guests: v.array(
            v.object({
              email: v.string(),
              status: v.union(
                v.literal("approved"),
                v.literal("waitlist"),
                v.literal("pending"),
              ),
              checkedIn: v.boolean(),
              joined: v.boolean(),
            }),
          ),
        }),
      }),
    ),
  },
  handler: async (ctx, { command }): Promise<AdminResult> => {
    await ctx.runQuery(internal.live.luma.authorized, {});
    if (!signingReady()) return failure("CSV reporting is unavailable.");
    const key = await matcher();
    if (command.kind === "remove")
      return ctx.runMutation(internal.live.luma.saveCsv, {
        slug: command.slug,
        keyVersion: key.version,
      });
    const { event } = command;
    if (
      !event.title.trim() ||
      event.title.length > 180 ||
      !Number.isSafeInteger(event.startsAt) ||
      event.startsAt < 0 ||
      event.startsAt > 4_102_444_800_000 ||
      !event.guests.length ||
      event.guests.length > 1500
    )
      return failure("Check the event details. Upload 1 to 1,500 guests.");
    let data: Snapshot;
    try {
      data = await snapshot(event, key);
    } catch {
      return failure("Check the event link and guest addresses.");
    }
    return ctx.runMutation(internal.live.luma.saveCsv, {
      slug: data.slug,
      snapshot: data,
      keyVersion: key.version,
    });
  },
});
