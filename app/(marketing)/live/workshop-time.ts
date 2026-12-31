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

export function workshopTime({
  startsAt,
  endsAt,
}: Pick<WorkshopCard, "startsAt" | "endsAt">) {
  const offset = label
    .formatToParts(startsAt)
    .find((part) => part.type === "timeZoneName")?.value;
  // Browsers vary between GMT and GMT+0 for London in winter.
  const name = offset === "GMT+1" ? "BST" : "GMT";
  return `${date.format(startsAt)} · ${time.format(startsAt)}–${time.format(endsAt)} UK (${name})`;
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
