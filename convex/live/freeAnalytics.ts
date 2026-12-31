import { HOUR, RateLimiter } from "@convex-dev/rate-limiter";
import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import { signupDay } from "../../lib/live/workshop-admin";
import { components, internal } from "../_generated/api";
import { internalMutation, internalQuery } from "../_generated/server";
import { requireSuperAdmin } from "../admin/superAdmin";
import { workshopVisit } from "./freeTables";

const limiter = new RateLimiter(components.rateLimiter, {
  workshopMeasurement: {
    kind: "token bucket",
    rate: 120,
    period: HOUR,
    capacity: 60,
  },
});

export const observe = internalMutation({
  args: { visit: workshopVisit, started: v.boolean(), rateKey: v.string() },
  handler: async (ctx, { visit, started, rateKey }) => {
    if (!(await limiter.limit(ctx, "workshopMeasurement", { key: rateKey })).ok)
      return;
    const day = signupDay(Date.now());
    const rows = await ctx.db
      .query("free_workshop_visits")
      .withIndex("by_day_and_browser", (q) =>
        q.eq("day", day).eq("browser", visit.browser),
      )
      .take(64);
    const row = rows.find(
      (r) =>
        r.emailLink === visit.emailLink &&
        r.landing === visit.landing &&
        r.campaign === visit.campaign &&
        r.source === visit.source,
    );
    if (row) {
      if (started && !row.started)
        await ctx.db.patch("free_workshop_visits", row._id, { started });
    } else if (rows.length < 64) {
      await ctx.db.insert("free_workshop_visits", { ...visit, day, started });
    }
  },
});

// Only the reservation transaction can supply seat IDs. A booking is itself
// evidence of a visit and form start, even if the beacon arrived late.
export const convert = internalMutation({
  args: { visit: workshopVisit, seats: v.array(v.id("free_registrations")) },
  handler: async (ctx, { visit, seats }) => {
    await ctx.db.insert("free_workshop_visits", {
      ...visit,
      day: signupDay(Date.now()),
      started: true,
      seats,
    });
  },
});

export const read = internalQuery({
  args: {
    now: v.number(),
    firstDay: v.string(),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, { now, firstDay, paginationOpts }) => {
    await requireSuperAdmin(ctx, now);
    return ctx.db
      .query("free_workshop_visits")
      .withIndex("by_day_and_browser", (q) => q.gte("day", firstDay))
      .paginate(paginationOpts);
  },
});

export const expire = internalMutation({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db
      .query("free_workshop_visits")
      .withIndex("by_creation_time", (q) =>
        q.lt("_creationTime", Date.now() - 15 * 24 * HOUR),
      )
      .take(500);
    for (const row of rows)
      await ctx.db.delete("free_workshop_visits", row._id);
    if (rows.length === 500)
      await ctx.scheduler.runAfter(0, internal.live.freeAnalytics.expire, {});
  },
});
