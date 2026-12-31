import { workshopCalendar } from "@/lib/live/calendar";
import { Q1_SESSIONS } from "@/lib/live/q1";
import type { GuestDate } from "@/lib/live/guest";

export const zones = [
  "Europe/London",
  "America/New_York",
  "America/Los_Angeles",
  "Africa/Lagos",
  "Asia/Dubai",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Australia/Sydney",
];

export function info(date: GuestDate) {
  return Q1_SESSIONS.find((s) => s.id === date.sessionId)!;
}

export function timing(date: GuestDate, timeZone: string) {
  const fmt = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-GB", { timeZone, ...options }).format(date.startsAt);
  const clock = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  const show = (time: number) =>
    clock.format(time).toLowerCase().replace(":00", "").replace(/\s/g, " ");
  const start = show(date.startsAt),
    end = show(date.endsAt);
  const abbr = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    timeZoneName: "short",
  })
    .formatToParts(date.startsAt)
    .find((p) => p.type === "timeZoneName")?.value;
  const sameDay =
    fmt({ dateStyle: "short" }) ===
    new Intl.DateTimeFormat("en-GB", { timeZone, dateStyle: "short" }).format(date.endsAt);
  const hours =
    (start.slice(-2) === end.slice(-2) ? start.slice(0, -3) : start) +
    "–" +
    end +
    " " +
    abbr +
    (sameDay ? "" : " (+1 day)");
  return {
    hours,
    abbr,
    weekday: fmt({ weekday: "long" }),
    day: fmt({ day: "numeric" }),
    month: fmt({ month: "short" }),
    full: fmt({ weekday: "long", day: "numeric", month: "long" }),
  };
}

// Calendar providers receive the public title and times only.
export function calendars(date: GuestDate, now: number) {
  const { sessionId } = date;
  const title = info(date).title;
  const startsAt = new Date(date.startsAt).toISOString(),
    endsAt = new Date(date.endsAt).toISOString();
  const stamp = (s: string) => s.replace(/[-:]/g, "").replace(".000", "");
  const details = "See your Weekend MVP confirmation email for joining details.";
  const google = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates: stamp(startsAt) + "/" + stamp(endsAt),
    details,
    location: "Online",
  });
  const outlook = new URLSearchParams({
    path: "/calendar/action/compose",
    rru: "addevent",
    subject: title,
    startdt: startsAt,
    enddt: endsAt,
    body: details,
    location: "Online",
  });
  return {
    google: "https://calendar.google.com/calendar/render?" + google,
    outlook: "https://outlook.live.com/calendar/0/deeplink/compose?" + outlook,
    file:
      "data:text/calendar;charset=utf-8," +
      encodeURIComponent(
        workshopCalendar({
          sessionId,
          title,
          startsAt,
          endsAt,
          revision: (date.inviteRevision ?? date.revision) + date.version,
          generatedAt: now,
        }),
      ),
  };
}

export function worksheet(date: GuestDate) {
  const workshop = info(date);
  if (date.sessionId === Q1_SESSIONS[1].id)
    return [
      "Which feature do you want to work on?",
      "What should someone be able to do?",
      "What would you ask Claude to do first?",
    ];
  return workshop.takeaways;
}
