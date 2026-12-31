import {
  signupDay,
  workshopPeople,
  type AdminWorkshop,
} from "./workshop-admin";

export type Visit = {
  day: string;
  browser: string;
  started: boolean;
  emailLink: boolean;
  source?: string;
  campaign?: string;
  landing: string;
  seats?: string[];
};

export function reportDays(now: number) {
  const today = Date.parse(signupDay(now) + "T00:00:00Z");
  return Array.from({ length: 14 }, (_, i) =>
    new Date(today - (13 - i) * 86_400_000).toISOString().slice(0, 10),
  );
}

type Observation = {
  day: string;
  source: string;
  campaign: string;
  landing: string;
  browser?: string;
  started?: boolean;
  emailLink?: boolean;
  person?: string;
  subscriber?: boolean;
};

function counts(rows: Observation[]) {
  const visitors = new Set<string>(),
    starts = new Set<string>(),
    booked = new Set<string>();
  const people = new Set<string>(),
    tracked = new Set<string>(),
    subscribers = new Set<string>();
  let seats = 0;
  for (const row of rows) {
    if (row.browser) {
      visitors.add(row.browser);
      if (row.started) starts.add(row.browser);
    }
    if (!row.person) continue;
    seats++;
    people.add(row.person);
    if (row.subscriber) subscribers.add(row.person);
    if (row.browser) {
      booked.add(row.browser);
      tracked.add(row.person);
    }
  }
  return {
    visitors: visitors.size,
    starts: starts.size,
    booked: booked.size,
    people: people.size,
    tracked: tracked.size,
    seats,
    subscribers: subscribers.size,
  };
}

export type Totals = ReturnType<typeof counts>;
export type Breakdown = {
  name: string;
  emailDay?: string;
  totals: Totals;
  days: (Totals & { day: string })[];
  children: Breakdown[];
};

function summarize(rows: Observation[], days: string[], name = ""): Breakdown {
  const daily = new Map(days.map((day) => [day, [] as Observation[]]));
  for (const row of rows) daily.get(row.day)?.push(row);
  return {
    name,
    totals: counts(rows),
    children: [],
    emailDay: days.find((day) => daily.get(day)?.some((row) => row.emailLink)),
    days: Array.from(daily, ([day, values]) => ({ day, ...counts(values) })),
  };
}

type Dimension = "campaign" | "source" | "landing";
function groups(
  rows: Observation[],
  days: string[],
  field: Dimension,
): Breakdown[] {
  const buckets = new Map<string, Observation[]>();
  for (const row of rows) {
    const key = row[field];
    const bucket = buckets.get(key);
    if (bucket) bucket.push(row);
    else buckets.set(key, [row]);
  }
  return Array.from(buckets, ([name, values]) => {
    const group = summarize(values, field === "landing" ? [] : days, name);
    if (field !== "landing" && name !== "Untracked") {
      group.children = groups(
        values,
        days,
        field === "source" ? "campaign" : "landing",
      );
    }
    return group;
  }).sort(
    (a, b) =>
      b.totals.people - a.totals.people ||
      b.totals.visitors - a.totals.visitors ||
      a.name.localeCompare(b.name),
  );
}

// Run only behind the admin guard. Browser keys, seat references and emails
// stay out of the returned report. Match against remaining confirmed seats
// so cancellation also removes conversions without rewriting visit history.
export function registrationReport(
  sessions: AdminWorkshop[],
  now: number,
  visits: Visit[],
) {
  const days = reportDays(now);
  const bySeat = new Map<string, Visit>();
  const rows: Observation[] = [];
  const { people } = workshopPeople(sessions);
  for (const visit of visits) {
    for (const id of visit.seats ?? []) bySeat.set(id, visit);
  }
  // Bound the aggregate response even if arbitrary campaign labels are sent.
  // Give confirmed bookings priority over visit-only labels.
  const channels = new Set<string>();
  function channel(
    visit: Visit | undefined,
    campaign?: string,
    source?: string,
  ) {
    const tags = {
      campaign:
        visit?.campaign ||
        campaign ||
        (visit || source ? "Untagged visits" : "Untracked"),
      source:
        visit?.source ||
        source ||
        (visit || campaign ? "Direct / other" : "Untracked"),
    };
    const key = JSON.stringify(tags);
    if (channels.size >= 50 && !channels.has(key))
      return { campaign: "Other campaigns", source: "Other sources" };
    channels.add(key);
    return tags;
  }
  for (const session of sessions) {
    if (session.status !== "open" && session.status !== "closed") continue;
    for (const guest of session.guests) {
      const day = signupDay(guest.confirmedAt);
      if (day < days[0] || day > days[13]) continue;
      const visit = bySeat.get(guest.registrationId);
      const person = guest.email.trim().toLowerCase();
      rows.push({
        day,
        person,
        browser: visit?.browser,
        started: Boolean(visit),
        landing: visit?.landing ?? "Unknown landing page",
        ...channel(
          visit,
          visit ? undefined : guest.emailTouch || guest.campaign,
          visit ? undefined : guest.emailTouch ? "Email" : guest.source,
        ),
        subscriber:
          guest.marketing &&
          guest.beehiivCreated &&
          people.get(person)?.checked?.beehiivStatus === "active",
      });
    }
  }
  for (const visit of visits) {
    rows.push({
      ...channel(visit),
      day: visit.day,
      browser: visit.browser,
      started: visit.started,
      emailLink: visit.emailLink,
      landing: visit.landing,
    });
  }
  return [days, days.slice(7), days.slice(0, 7)].map((window) => {
    const selected = rows.filter((row) => window.includes(row.day));
    return {
      ...summarize(selected, window),
      campaign: groups(selected, window, "campaign"),
      source: groups(selected, window, "source"),
    };
  });
}

export type RegistrationReport = ReturnType<typeof registrationReport>;
