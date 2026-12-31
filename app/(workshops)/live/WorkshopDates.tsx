import { LocalTime } from "@/components/live/LocalTime";
import { LiveButton } from "@/components/live/LiveButton";
import { workshopCalendarFile } from "@/lib/live/calendar";
import type { WorkshopCard } from "@/lib/live/hub";
import { fullDay, workshopHours, workshopTime } from "./workshop-time";

export type DateIssue = { workshop: WorkshopCard; message: string };

export function SessionTime({
  workshop,
}: {
  workshop: Pick<WorkshopCard, "startsAt" | "endsAt">;
}) {
  return (
    <div>
      <time
        className="font-semibold"
        dateTime={new Date(workshop.startsAt).toISOString()}
      >
        {fullDay.format(workshop.startsAt)}
        <span className="mt-0.5 block text-sm font-normal text-home-ink-2">
          {workshopHours(workshop)}
        </span>
      </time>
      <LocalTime
        startMs={workshop.startsAt}
        endMs={workshop.endsAt}
        className="mt-1 text-[13px] text-home-ink-3"
      />
    </div>
  );
}

function addToCalendar(dates: WorkshopCard[]) {
  const generatedAt = Date.now();
  const calendar = workshopCalendarFile(
    dates.map((workshop) => ({
      sessionId: workshop.id,
      title: workshop.title,
      startsAt: new Date(workshop.startsAt).toISOString(),
      endsAt: new Date(workshop.endsAt).toISOString(),
      revision: workshop.revision,
      generatedAt,
    })),
  );
  const anchor = document.createElement("a");
  anchor.href = URL.createObjectURL(
    new Blob([calendar], { type: "text/calendar;charset=utf-8" }),
  );
  anchor.download =
    dates.length === 1 ? dates[0].id + ".ics" : "weekend-mvp-workshops.ics";
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
}

export function DateIssues({ issues }: { issues: DateIssue[] }) {
  return (
    <ul className="space-y-2 text-sm text-home-orange-ink">
      {issues.map(({ workshop, message }) => (
        <li key={workshop.id}>
          <strong>{workshop.title}</strong>
          <div>{workshopTime(workshop)}</div>
          <p>{message}</p>
        </li>
      ))}
    </ul>
  );
}

export function WorkshopConfirmation({
  confirmed,
  issues,
}: {
  confirmed: WorkshopCard[];
  issues: DateIssue[];
}) {
  const multiple = confirmed.length + issues.length > 1;
  return (
    <div className="mt-5 space-y-5" role="status">
      {!multiple && <SessionTime workshop={confirmed[0]} />}
      <p>Check your email for joining details and your calendar invitation.</p>
      <LiveButton onClick={() => addToCalendar(confirmed)}>
        Add to calendar
      </LiveButton>
      {issues.length > 0 && (
        <div>
          <h3 className="mb-2 font-semibold">Not registered</h3>
          <DateIssues issues={issues} />
        </div>
      )}
      {multiple && (
        <div>
          <h3 className="mb-2 font-semibold">Confirmed dates</h3>
          <ul className="divide-y divide-home-rule text-sm">
            {confirmed.map((workshop) => (
              <li key={workshop.id} className="space-y-1 py-3">
                <p>{workshop.title}</p>
                <SessionTime workshop={workshop} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
