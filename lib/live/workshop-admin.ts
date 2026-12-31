import type { Id } from "@/convex/_generated/dataModel";

export type AdminGuest = {
  registrationId: Id<"free_registrations">;
  email: string;
  firstName?: string;
  confirmedAt: number;
  attended?: boolean;
  marketing: boolean;
  beehiivStatus?: "active" | "pending" | "inactive" | "missing";
  beehiivCheckedAt?: number;
  beehiivFailedAt?: number;
  beehiivCreated?: boolean;
  source?: string;
  campaign?: string;
  placement?: string;
  emailTouch?: string;
};

export type AdminStatus = "announced" | "open" | "closed" | "postponed" | "cancelled";
export type AdminWorkshop = {
  sessionId: string;
  title: string;
  theme: string;
  startsAt: number;
  endsAt: number;
  registrationClosesAt: number;
  revision: number;
  status: AdminStatus | "unconfigured";
  capacity: number;
  hasReplay: boolean;
  guests: AdminGuest[];
};

export type WorkshopData = {
  analytics?: import("./workshop-analytics").RegistrationReport;
  luma?: import("./luma").LumaReport;
  asOf: number;
  bookingReady: boolean;
  bookingSetup?: {
    signingKey: boolean;
    deliveryKey: boolean;
    sender: boolean;
    enabled: boolean;
  };
  websiteConnection?: "missing" | "unverified" | "connected";
  beehiivReady: boolean;
  sessions: AdminWorkshop[];
  failed: {
    jobId: Id<"free_delivery_jobs">;
    sessionId: string;
    kind: string;
    attempts: number;
    dueAt: number;
  }[];
};

export type AdminCommand =
  | {
      kind: "configure";
      sessionId: string;
      expectedRevision: number;
      status: AdminStatus;
      capacity?: number;
      room?: string;
      startsAt?: number;
      registrationClosesAt?: number;
    }
  | {
      kind: "attendance";
      sessionId: string;
      entries: {
        registrationId: Id<"free_registrations">;
        attended: boolean;
      }[];
    }
  | { kind: "cancelRegistration"; registrationId: Id<"free_registrations"> }
  | { kind: "shareReplay"; sessionId: string; recording: string }
  | { kind: "retry"; jobId: Id<"free_delivery_jobs"> };

export type AdminResult = { ok: true } | { ok: false; message: string };

export function workshopState(
  session: AdminWorkshop,
  now: number,
): AdminStatus | "unconfigured" | "full" | "ended" {
  if (session.status === "announced")
    return now >= session.endsAt ? "ended" : now >= session.startsAt ? "closed" : "announced";
  if (session.status !== "open" && session.status !== "closed")
    return session.status;
  if (now >= session.endsAt) return "ended";
  if (now >= session.registrationClosesAt || session.status === "closed")
    return "closed";
  return session.guests.length >= session.capacity ? "full" : "open";
}

const londonDay = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: "Europe/London",
});
export function signupDay(instant: number) {
  const parts = londonDay.formatToParts(instant);
  return ["year", "month", "day"]
    .map((key) => parts.find((p) => p.type === key)?.value)
    .join("-");
}

// Count people by normalized email, using the earliest remaining signup for
// acquisition and the latest observation for current subscription status.
// A later request for tips never counts as evidence of an active subscription.
export function workshopPeople(sessions: AdminWorkshop[]) {
  const people = new Map<
    string,
    {
      first: AdminGuest;
      checked?: AdminGuest;
      failedAt: number;
      requested: boolean;
      created: boolean;
      attended: boolean;
      seats: number;
    }
  >();
  let confirmed = 0,
    attended = 0,
    noShow = 0;
  for (const session of sessions) {
    if (session.status !== "open" && session.status !== "closed") continue;
    for (const guest of session.guests) {
      confirmed++;
      if (guest.attended) attended++;
      if (guest.attended === false) noShow++;
      const key = guest.email.trim().toLowerCase();
      let person = people.get(key);
      if (!person) {
        person = {
          first: guest,
          failedAt: 0,
          requested: false,
          created: false,
          attended: false,
          seats: 0,
        };
        people.set(key, person);
      }
      person.seats++;
      person.attended ||= guest.attended === true;
      if (guest.confirmedAt < person.first.confirmedAt) person.first = guest;
      if (guest.marketing) {
        person.requested = true;
        person.created ||= guest.beehiivCreated === true;
        person.failedAt = Math.max(person.failedAt, guest.beehiivFailedAt ?? 0);
        if (
          guest.beehiivStatus &&
          guest.beehiivCheckedAt !== undefined &&
          guest.beehiivCheckedAt > (person.checked?.beehiivCheckedAt ?? -1)
        )
          person.checked = guest;
      }
    }
  }
  return { people, confirmed, attended, noShow };
}

export function workshopMetrics(data: WorkshopData) {
  const { people, confirmed, attended, noShow } = workshopPeople(data.sessions);
  // Step calendar dates, not elapsed hours, across changes of the UK clock.
  const today = Date.parse(signupDay(data.asOf) + "T00:00:00Z");
  const trend = Array.from({ length: 7 }, (_, i) => ({
    day: new Date(today - (6 - i) * 86_400_000).toISOString().slice(0, 10),
    people: 0,
  }));
  const bySource = new Map<
    string,
    { source: string; people: number; attendees: number }
  >();
  let repeatPeople = 0,
    optedIn = 0,
    activeSubscribers = 0,
    newSubscribers = 0,
    pendingSubscribers = 0,
    failedSync = 0;
  const lumaReferrals = { people: 0, seats: 0, attended: 0, newSubscribers: 0 };
  for (const person of people.values()) {
    if (person.seats > 1) repeatPeople++;
    const day = signupDay(person.first.confirmedAt);
    const bucket = trend.find((row) => row.day === day);
    if (bucket) bucket.people++;
    const source = person.first.source || "Unattributed";
    const row = bySource.get(source) ?? { source, people: 0, attendees: 0 };
    row.people++;
    if (person.attended) row.attendees++;
    bySource.set(source, row);
    if (source.trim().toLowerCase() === "luma") {
      lumaReferrals.people++;
      lumaReferrals.seats += person.seats;
      if (person.attended) lumaReferrals.attended++;
      if (person.created && person.checked?.beehiivStatus === "active")
        lumaReferrals.newSubscribers++;
    }
    if (person.requested) optedIn++;
    if (person.failedAt > (person.checked?.beehiivCheckedAt ?? 0)) failedSync++;
    if (person.checked?.beehiivStatus === "pending") pendingSubscribers++;
    if (person.checked?.beehiivStatus === "active") {
      activeSubscribers++;
      if (person.created) newSubscribers++;
    }
  }
  return {
    confirmed,
    uniquePeople: people.size,
    lumaReferrals,
    repeatPeople,
    weekSignups: trend.reduce((sum, row) => sum + row.people, 0),
    attended,
    noShow,
    unknown: confirmed - attended - noShow,
    attendanceRate:
      attended + noShow
        ? Math.round((100 * attended) / (attended + noShow))
        : null,
    optedIn,
    activeSubscribers,
    newSubscribers,
    pendingSubscribers,
    failedSync,
    trend,
    sources: [...bySource.values()].sort(
      (a, b) => b.people - a.people || a.source.localeCompare(b.source),
    ),
  };
}
