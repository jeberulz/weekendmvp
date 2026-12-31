import type {
  AdminCommand,
  AdminWorkshop,
  workshopState,
} from "@/lib/live/workshop-admin";

export const button =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--ed-focus) disabled:cursor-not-allowed disabled:opacity-55";
export const primary =
  button + " bg-(--ed-text) text-white hover:bg-(--ed-primary-hover)";
export const secondary =
  button + " border border-(--ed-input) bg-(--ed-surface) hover:bg-(--ed-sunk)";
export const danger =
  button +
  " border border-(--ed-danger) text-(--ed-danger) hover:bg-(--ed-danger-bg)";
export const input =
  "min-h-10 min-w-0 w-full rounded-md border border-(--ed-input) bg-(--ed-surface) px-3 py-2 text-sm font-normal text-(--ed-text) placeholder:text-(--ed-text-2) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--ed-focus)";
export const label = "grid min-w-0 gap-1.5 text-sm font-medium";
export const small = "text-xs leading-5 text-(--ed-text-2)";
export type Review = {
  command: AdminCommand;
  title: string;
  detail: string;
  action: string;
  destructive?: boolean;
};
export type Operator = {
  review: (change: Review) => void;
  session: AdminWorkshop;
};

const date = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/London",
});
export const when = (ms: number) => date.format(ms);
export const day = (ms: number) =>
  new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Europe/London",
  }).format(ms);
export const count = (value: number) => value.toLocaleString("en-GB");
export const seats = (session: AdminWorkshop) =>
  session.capacity
    ? `${session.guests.length} / ${session.capacity}`
    : "No capacity set";

const states = {
  announced: ["Opens soon", "bg-(--ed-info-bg) text-(--ed-info)"],
  open: ["Open", "bg-(--ed-success-bg) text-(--ed-success)"],
  full: ["Full", "bg-(--ed-warning-bg) text-(--ed-warning)"],
  closed: ["Closed", "bg-(--ed-sunk) text-(--ed-text-2)"],
  postponed: ["Postponed", "bg-(--ed-warning-bg) text-(--ed-warning)"],
  cancelled: ["Cancelled", "bg-(--ed-danger-bg) text-(--ed-danger)"],
  ended: ["Ended", "bg-(--ed-info-bg) text-(--ed-info)"],
  unconfigured: ["Not set up", "bg-(--ed-sunk) text-(--ed-text-2)"],
} as const;
export function Status({ value }: { value: ReturnType<typeof workshopState> }) {
  const [name, tone] = states[value];
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded px-2 py-1 text-xs font-semibold ${tone}`}
    >
      {name}
    </span>
  );
}

export function Capacity({ session }: { session: AdminWorkshop }) {
  if (!session.capacity) return null;
  return (
    <span
      aria-hidden="true"
      className="block h-1.5 overflow-hidden rounded-full bg-(--ed-sunk)"
    >
      <span
        className={`block h-full rounded-full ${session.guests.length >= session.capacity ? "bg-(--ed-warning)" : "bg-(--ed-success)"}`}
        style={{
          width:
            Math.min(100, (100 * session.guests.length) / session.capacity) +
            "%",
        }}
      />
    </span>
  );
}
