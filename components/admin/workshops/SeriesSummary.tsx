import {
  Card,
  StatGrid,
  StatTile,
} from "@/components/admin/ai-costs/primitives";
import { workshopMetrics, type WorkshopData } from "@/lib/live/workshop-admin";
import { count, small } from "./controls";

export function SeriesSummary({ data }: { data: WorkshopData }) {
  const m = workshopMetrics(data);
  const ceiling = Math.max(1, ...m.trend.map((row) => row.people));
  const today = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "Europe/London",
  });
  return (
    <section className="space-y-3" aria-label="All workshop dates">
      <StatGrid label="Series totals">
        <StatTile
          label="Confirmed seats"
          value={count(m.confirmed)}
          detail="One seat per person per date"
        />
        <StatTile
          label="Unique people"
          value={count(m.uniquePeople)}
          detail={`${count(m.repeatPeople)} booked multiple dates`}
        />
        <StatTile
          label="Attendance rate"
          value={
            m.attendanceRate === null ? "—" : Math.round(m.attendanceRate) + "%"
          }
          detail={`${count(m.attended)} attended · ${count(m.noShow)} absent · ${count(m.unknown)} unmarked`}
        />
        <StatTile
          label="Active on Beehiiv"
          value={count(m.activeSubscribers)}
          detail={`${count(m.newSubscribers)} new via workshops · ${count(m.optedIn)} newsletter requests`}
        />
      </StatGrid>
      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold">New people in the last 7 days</h2>
            <strong className="text-xl tabular-nums">
              {count(m.weekSignups)}
            </strong>
          </div>
          <ol
            aria-label="Daily first registrations in London time"
            className="mt-4 grid grid-cols-7 gap-1.5 text-center sm:gap-4"
          >
            {m.trend.map(({ day, people }) => (
              <li key={day} className="flex min-w-0 flex-col">
                <div className="flex h-20 flex-col items-center justify-end">
                  <span className="mb-1 text-xs font-semibold tabular-nums">
                    {count(people)}
                  </span>
                  <div
                    aria-hidden="true"
                    className={`w-full max-w-11 rounded-t-sm ${people ? "bg-(--ed-success)" : "bg-(--ed-border-strong)"}`}
                    style={{ height: Math.max(2, (people / ceiling) * 58) }}
                  />
                </div>
                <time
                  dateTime={day}
                  className="mt-2 text-xs text-(--ed-text-2)"
                >
                  {today.format(new Date(day + "T12:00:00Z"))}
                </time>
              </li>
            ))}
          </ol>
        </Card>
        <Card className="min-w-0">
          <h2 className="font-semibold">Where people came from</h2>
          <div className="mt-1 max-h-40 overflow-auto">
            {m.sources.length ? (
              <table className="w-full text-left text-sm tabular-nums">
                <thead className="sticky top-0 bg-(--ed-surface) text-xs text-(--ed-text-2)">
                  <tr>
                    <th className="py-2 font-medium" scope="col">
                      First source
                    </th>
                    <th scope="col" className="pl-2 text-right font-medium">
                      People
                    </th>
                    <th scope="col" className="pl-2 text-right font-medium">
                      Attended
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {m.sources.map(({ source, people, attendees }) => (
                    <tr key={source} className="border-t border-(--ed-border)">
                      <th
                        scope="row"
                        className="py-1.5 font-normal [overflow-wrap:anywhere]"
                      >
                        {source}
                      </th>
                      <td className="pl-2 text-right">{count(people)}</td>
                      <td className="pl-2 text-right">{count(attendees)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="my-5 text-sm text-(--ed-text-2)">
                Sources appear after the first signup.
              </p>
            )}
          </div>
        </Card>
      </div>
      <p className={small}>
        Totals exclude cancelled and postponed dates. Attendance excludes
        unmarked seats. Beehiiv counts use the latest status check.{" "}
        {count(m.pendingSubscribers)} pending · {count(m.failedSync)} failed
        checks.
      </p>
    </section>
  );
}
