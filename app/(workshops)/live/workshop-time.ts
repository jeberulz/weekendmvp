import type { WorkshopCard } from "@/lib/live/hub";

const zone = "Europe/London";
const date = new Intl.DateTimeFormat("en-GB", {
  timeZone: zone,
  weekday: "long",
  month: "long",
  day: "numeric",
});
const time = new Intl.DateTimeFormat("en-GB", {
  timeZone: zone,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const label = new Intl.DateTimeFormat("en-GB", {
  timeZone: zone,
  timeZoneName: "shortOffset",
});

export function workshopHours({
  startsAt,
  endsAt,
}: Pick<WorkshopCard, "startsAt" | "endsAt">) {
  const offset = label
    .formatToParts(startsAt)
    .find((part) => part.type === "timeZoneName")?.value;
  // Browsers vary between GMT and GMT+0 for London in winter.
  const name = offset === "GMT+1" ? "BST" : "GMT";
  return `${time.format(startsAt)}–${time.format(endsAt)} ${name}`;
}

export function workshopTime(
  workshop: Pick<WorkshopCard, "startsAt" | "endsAt">,
) {
  return `${date.format(workshop.startsAt)} · ${workshopHours(workshop)}`;
}

export function dateTile(startsAt: number) {
  const format = (part: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-GB", { timeZone: zone, ...part }).format(
      startsAt,
    );
  return {
    weekday: format({ weekday: "short" }),
    month: format({ month: "short" }),
    day: format({ day: "numeric" }),
  };
}

export const fullDay = new Intl.DateTimeFormat("en-GB", {
  timeZone: zone,
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});
export const londonDay = new Intl.DateTimeFormat("en-GB", {
  timeZone: zone,
  day: "numeric",
  month: "long",
  year: "numeric",
});
export const londonMonth = new Intl.DateTimeFormat("en-GB", {
  timeZone: zone,
  month: "short",
  year: "numeric",
});

export function agendaTime(start: number, from: number, to: number) {
  return (
    time.format(start + from * 60_000) + "–" + time.format(start + to * 60_000)
  );
}
