import { LocalTime } from "@/components/live/LocalTime";
import { LiveButton } from "@/components/live/LiveButton";
import { workshopCalendarFile } from "@/lib/live/calendar";
import type { WorkshopCard } from "@/lib/live/hub";
import { dateTile, workshopTime } from "./workshop-time";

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
        {workshopTime(workshop)}
      </time>
      <LocalTime
        startMs={workshop.startsAt}
        endMs={workshop.endsAt}
        className="mt-1 text-sm text-home-ink-3"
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

function dateSummary(dates: WorkshopCard[]) {
  const groups = new Map<string, string[]>();
  for (const { startsAt } of dates) {
    const { day, month } = dateTile(startsAt);
    groups.set(month, [...(groups.get(month) ?? []), day]);
  }
  return [...groups]
    .map(([month, days]) => days.join(", ") + " " + month)
    .join(" · ");
}

const checkbox = "mt-0.5 size-4 shrink-0 accent-home-orange-ink";
export function DateChecklist({
  dates,
  bookable,
  expanded,
  onExpand,
  onSelect,
}: {
  dates: WorkshopCard[];
  bookable: WorkshopCard[];
  expanded: boolean;
  onExpand: (open: boolean) => void;
  onSelect: (dates: WorkshopCard[]) => void;
}) {
  const ids = new Set(dates.map((date) => date.id));
  const all = dates.length === bookable.length;
  function select(ids: Set<string>) {
    onSelect(
      bookable
        .filter((row) => ids.has(row.id))
        .map((row) => dates.find((date) => date.id === row.id) ?? row),
    );
  }
  return (
    <div className="border-t border-home-rule pt-4 text-sm">
      <div aria-live="polite">
        {dates.length === 1 ? (
          <SessionTime workshop={dates[0]} />
        ) : dates.length ? (
          <>
            <p className="font-semibold">{dates.length} workshops selected</p>
            <p className="mt-1 leading-relaxed text-home-ink-2">
              {dateSummary(dates)} (UK)
            </p>
          </>
        ) : (
          <p className="font-semibold">Choose at least one workshop.</p>
        )}
      </div>
      {(bookable.length > 1 || !dates.length || expanded) && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls="workshop-dates"
          onClick={() => onExpand(!expanded)}
          className="mt-1 flex min-h-11 w-full items-center justify-between gap-2 text-left font-semibold text-home-orange-ink underline underline-offset-4"
        >
          {expanded
            ? "Close date list"
            : dates.length === 1
              ? "Add more workshop dates"
              : "Choose workshop dates"}
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            className={`size-5 shrink-0 ${expanded ? "rotate-180" : ""}`}
          >
            <path
              d="m4 7 6 6 6-6"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
            />
          </svg>
        </button>
      )}
      <div id="workshop-dates" hidden={!expanded}>
        {expanded && (
          <>
            <div className="flex items-center gap-2.5 border-y border-home-rule">
              <label className="flex min-h-12 flex-1 cursor-pointer items-center gap-2.5 font-semibold">
                <input
                  type="checkbox"
                  checked={all}
                  className={checkbox}
                  onChange={() =>
                    select(new Set(all ? [] : bookable.map((row) => row.id)))
                  }
                />
                Select all open workshops
              </label>
              <span
                className="ml-auto shrink-0 font-mono text-xs font-normal text-home-ink-3"
                aria-hidden="true"
              >
                {dates.length} / {bookable.length}
              </span>
            </div>
            <fieldset className="max-h-[min(45vh,22rem)] min-w-0 divide-y divide-home-rule overflow-y-auto border-b border-home-rule pr-2">
              <legend className="sr-only">
                Open dates across all workshop topics
              </legend>
              {bookable.map((workshop) => (
                <div key={workshop.id} className="py-3">
                  <label className="flex cursor-pointer gap-2.5">
                    <input
                      type="checkbox"
                      className={checkbox}
                      checked={ids.has(workshop.id)}
                      aria-describedby={"local-" + workshop.id}
                      onChange={(event) => {
                        const next = new Set(ids);
                        if (event.target.checked) next.add(workshop.id);
                        else next.delete(workshop.id);
                        select(next);
                      }}
                    />
                    <span>
                      <span className="block font-semibold">
                        {workshopTime(workshop)}
                      </span>
                      <span className="mt-1 block text-home-ink-2">
                        {workshop.title}
                      </span>
                    </span>
                  </label>
                  <div id={"local-" + workshop.id} className="ml-[26px]">
                    <LocalTime
                      startMs={workshop.startsAt}
                      endMs={workshop.endsAt}
                      className="mt-1 text-home-ink-3"
                    />
                  </div>
                </div>
              ))}
            </fieldset>
          </>
        )}
      </div>
    </div>
  );
}
