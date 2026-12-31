import { defineTable } from "convex/server";
import { v, type Infer } from "convex/values";

const touch = v.record(v.string(), v.string());
export const attribution = v.object({
  acquisition: v.optional(touch),
  placement: v.optional(touch),
  emailTouch: v.optional(touch),
});

export const sessionStatus = v.union(
  v.literal("announced"),
  v.literal("open"),
  v.literal("closed"),
  v.literal("cancelled"),
  v.literal("postponed"),
);
export const publicAvailability = v.object({
  revision: v.number(),
  status: v.union(sessionStatus, v.literal("full")),
  startsAt: v.number(),
  endsAt: v.number(),
  registrationClosesAt: v.number(),
});

export const workshopVisit = v.object({
  browser: v.string(),
  emailLink: v.boolean(),
  landing: v.string(),
  source: v.optional(v.string()),
  campaign: v.optional(v.string()),
});

const choice = v.object({ sessionId: v.string(), revision: v.number() });
export const reservation = v.object({
  sessionId: v.optional(v.string()),
  revision: v.optional(v.number()),
  sessions: v.optional(v.array(choice)),
  email: v.string(),
  firstName: v.optional(v.string()),
  timeZone: v.optional(v.string()),
  marketing: v.boolean(),
  attribution: v.optional(attribution),
  visit: v.optional(workshopVisit),
  rateKey: v.string(),
  recipientKey: v.string(),
});

const seatResult = v.union(
  v.object({
    sessionId: v.string(),
    ok: v.literal(true),
    created: v.boolean(),
  }),
  v.object({
    sessionId: v.string(),
    ok: v.literal(false),
    error: v.union(
      v.literal("closed"),
      v.literal("cancelled"),
      v.literal("postponed"),
      v.literal("full"),
      v.literal("changed"),
    ),
  }),
);
export type SeatResult = Infer<typeof seatResult>;

export const receipt = v.union(
  v.object({ ok: v.literal(true), created: v.boolean() }),
  v.object({ ok: v.literal(true), results: v.array(seatResult) }),
  v.object({
    ok: v.literal(false),
    error: v.union(
      v.literal("closed"),
      v.literal("cancelled"),
      v.literal("postponed"),
      v.literal("full"),
      v.literal("invalid"),
      v.literal("unavailable"),
      v.literal("limited"),
    ),
  }),
);

const deliveryKind = v.union(
  v.literal("confirmation"),
  v.literal("reminder24"),
  v.literal("reminder1"),
  v.literal("update"),
  v.literal("cancel"),
  v.literal("replay"),
  v.literal("registered"),
  v.literal("attended"),
  v.literal("no-show"),
  v.literal("cancelled"),
);
export type DeliveryKind = Infer<typeof deliveryKind>;
const inviteSnapshot = v.object({
  registrationId: v.id("free_registrations"),
  inviteRevision: v.number(),
});
export type InviteSnapshot = Infer<typeof inviteSnapshot>;

const beehiivStatus = v.union(
  v.literal("active"),
  v.literal("pending"),
  v.literal("inactive"),
  v.literal("missing"),
);
// A failed observation has a timestamp but no status. Never infer a provider
// result from delivery success, an opt-in request or a transport failure.
export const subscriberObservation = v.object({
  at: v.number(),
  status: v.optional(beehiivStatus),
  created: v.optional(v.boolean()),
});
export type SubscriberObservation = Infer<typeof subscriberObservation>;

export const lumaEvent = v.object({
  slug: v.string(),
  title: v.string(),
  startsAt: v.number(),
  updatedAt: v.number(),
  matches: v.array(v.string()),
  pending: v.number(),
  waitlist: v.number(),
  checkedIn: v.number(),
  joined: v.number(),
});

export const freeWorkshopTables = {
  free_workshop_visits: defineTable({
    ...workshopVisit.fields,
    day: v.string(),
    started: v.boolean(),
    // Each conversion row references only new seats from one submission.
    seats: v.optional(v.array(v.id("free_registrations"))),
  }).index("by_day_and_browser", ["day", "browser"]),

  // Keep only one bounded snapshot for the calendar, never raw Luma addresses.
  free_luma_reports: defineTable({
    calendarId: v.string(),
    events: v.array(lumaEvent),
    keyVersion: v.string(),
    updatedAt: v.number(),
  }).index("by_calendarId", ["calendarId"]),

  // Operator-owned overrides and the seat counter serialize final-seat contention.
  free_session_settings: defineTable({
    sessionId: v.string(),
    status: sessionStatus,
    revision: v.number(),
    inviteRevision: v.number(),
    capacity: v.number(),
    confirmed: v.number(),
    startsAt: v.number(),
    endsAt: v.number(),
    registrationClosesAt: v.number(),
    joinUrl: v.string(),
    replayUrl: v.optional(v.string()),
  }).index("by_sessionId", ["sessionId"]),

  free_registrations: defineTable({
    sessionId: v.string(),
    email: v.string(),
    firstName: v.optional(v.string()),
    timeZone: v.optional(v.string()),
    marketing: v.boolean(),
    attribution: v.optional(attribution),
    confirmedAt: v.number(),
    beehiivStatus: v.optional(beehiivStatus),
    beehiivCheckedAt: v.optional(v.number()),
    beehiivFailedAt: v.optional(v.number()),
    beehiivCreated: v.optional(v.boolean()),
    cancelledAt: v.optional(v.number()),
    releasedByGuest: v.optional(v.boolean()),
    calendarOffset: v.optional(v.number()),
    attended: v.optional(v.boolean()),
  })
    .index("by_sessionId_and_email", ["sessionId", "email"])
    .index("by_sessionId_and_cancelledAt", ["sessionId", "cancelledAt"]),

  // Never store private join credentials in scheduler arguments.
  free_delivery_jobs: defineTable({
    registrationId: v.id("free_registrations"),
    kind: deliveryKind,
    inviteRevision: v.number(),
    additionalInvites: v.optional(v.array(inviteSnapshot)),
    calendarOffset: v.optional(v.number()),
    dueAt: v.number(),
    attempts: v.number(),
    state: v.union(
      v.literal("pending"),
      v.literal("sending"),
      v.literal("sent"),
      v.literal("skipped"),
      v.literal("failed"),
    ),
  })
    .index("by_registrationId", ["registrationId"])
    .index("by_state_and_dueAt", ["state", "dueAt"]),
};
