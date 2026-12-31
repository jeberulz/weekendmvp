import { useRef, useState } from "react";
import {
  ArrowDownWideNarrow,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  EyeOff,
  Globe,
  Link2,
  LockKeyhole,
  Mail,
  Users,
  X,
} from "lucide-react";
import {
  workshopState,
  type AdminWorkshop,
  type WorkshopData,
} from "@/lib/live/workshop-admin";
import type {
  Breakdown,
  RegistrationReport,
} from "@/lib/live/workshop-analytics";
import { fmt, pct, RegistrationTrend, shortDate } from "./RegistrationTrend";
import s from "./analytics.module.css";

function Meter({
  n,
  total,
  colour,
}: {
  n: number;
  total: number;
  colour?: string;
}) {
  return (
    <span className={s.meter} aria-hidden>
      <i
        style={{
          width: Math.min(100, (100 * n) / Math.max(total, 1)) + "%",
          background: colour,
        }}
      />
    </span>
  );
}

function Attendance({ session }: { session: AdminWorkshop }) {
  const attended = session.guests.filter((guest) => guest.attended).length;
  const missed = session.guests.filter(
    (guest) => guest.attended === false,
  ).length;
  const marked = attended + missed,
    total = session.guests.length;
  return (
    <details className={s.board}>
      <summary>
        <span className={s.flex}>
          <Users aria-hidden />
          Attendance · {shortDate(session.startsAt)}
        </span>
        <b>
          {marked
            ? Math.round((100 * attended) / marked) + "% attended"
            : "No marks yet"}
        </b>
        <ChevronDown aria-hidden />
      </summary>
      <div className={s.more}>
        <strong>{session.title}</strong>
        <div className={s.meter}>
          {[attended, missed, total - marked].map((n, i) => (
            <i
              key={i}
              style={{
                flex: n,
                background: ["var(--green)", "var(--amber)", "var(--edge)"][i],
              }}
            />
          ))}
        </div>
        <div className={s.row}>
          <span>{attended} attended</span>
          <span>{missed} no-shows</span>
          <span>{total - marked} unmarked</span>
        </div>
        <p className={s.desc}>
          Only guests marked as attended or no-show count toward the rate.
        </p>
      </div>
    </details>
  );
}

function SeriesCapacity({ data }: { data: WorkshopData }) {
  const [sort, order] = useState("date");
  const [expanded, show] = useState(false);
  const sessions = data.sessions
    .map((session) => {
      const status = workshopState(session, data.asOf);
      const booked = session.guests.length;
      const left =
        status === "open" || status === "full"
          ? Math.max(0, session.capacity - booked)
          : null;
      return { session, status, booked, left };
    })
    .sort((a, b) => a.session.startsAt - b.session.startsAt);
  const ended = sessions.filter((row) => row.status === "ended");
  if (sort !== "date")
    sessions.sort((a, b) =>
      a.left === null
        ? Number(b.left !== null)
        : b.left === null
          ? -1
          : (a.left - b.left) * (sort === "most" ? -1 : 1),
    );
  return (
    <section className={s.block}>
      <div className={s.row}>
        <div>
          <h2>Workshop capacity</h2>
          <p>Full series · Website bookings through {shortDate(data.asOf)}</p>
        </div>
        <label className={s.filter}>
          <ArrowDownWideNarrow aria-hidden />
          <select
            aria-label="Sort workshops"
            value={sort}
            onChange={(e) => order(e.target.value)}
          >
            <option value="date">By date</option>
            <option value="left">Fewest seats left</option>
            <option value="most">Most seats left</option>
          </select>
          <ChevronDown aria-hidden />
        </label>
      </div>
      <div className={s.board}>
        <table className={s.dates} aria-label="Workshop capacity">
          <thead>
            <tr>
              <th>Workshop</th>
              <th>Booked</th>
              <th>Seats left</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {sessions
              .slice(0, expanded ? sessions.length : 4)
              .map(({ session, status, booked, left }) => {
                const filling =
                  status === "open" && booked >= session.capacity * 0.7;
                const colour =
                  left === null
                    ? "var(--sub)"
                    : filling || status === "full"
                      ? "var(--amber)"
                      : "var(--green)";
                const label =
                  status === "ended"
                    ? "Completed"
                    : filling
                      ? "Filling up"
                      : status[0].toUpperCase() + status.slice(1);
                return (
                  <tr key={session.sessionId}>
                    <td>
                      <div className={s.datebox}>
                        <time>{shortDate(session.startsAt)}</time>
                        {session.title}
                      </div>
                    </td>
                    <td>
                      <div className={s.measure}>
                        <Meter
                          n={booked}
                          total={session.capacity}
                          colour={colour}
                        />
                        {booked} / {session.capacity || "—"}
                      </div>
                    </td>
                    <td>
                      <strong style={{ color: colour }}>{left ?? "—"}</strong>
                    </td>
                    <td style={{ color: colour }}>{label}</td>
                  </tr>
                );
              })}
          </tbody>
        </table>
        {sessions.length > 4 && (
          <button
            className={s.show}
            aria-expanded={expanded}
            onClick={() => show(!expanded)}
          >
            {expanded ? (
              <>
                Show fewer dates <ChevronUp aria-hidden />
              </>
            ) : (
              <>
                Show all {sessions.length} workshops <ChevronDown aria-hidden />
              </>
            )}
          </button>
        )}
      </div>
      {ended.map(({ session }) => (
        <Attendance key={session.sessionId} session={session} />
      ))}
    </section>
  );
}

function Results({
  report,
  sessions,
}: {
  report: RegistrationReport;
  sessions: AdminWorkshop[];
}) {
  const [period, change] = useState(0);
  const [mode, switchTo] = useState<"campaign" | "source">("campaign");
  const [path, filter] = useState<string[]>([]);
  const start = useRef<HTMLDivElement>(null);
  const periodReport = report[period];
  const first = periodReport[mode].find((group) => group.name === path[0]);
  const focus =
    first?.children.find((group) => group.name === path[1]) ?? first;
  const landing = focus && (mode === "campaign" || focus !== first);
  const rows = focus?.children ?? periodReport[mode];
  const field = landing
    ? "Landing page"
    : focus || mode === "campaign"
      ? "Campaign"
      : "Source";
  const group = focus ?? periodReport;
  const max = Math.max(1, ...rows.map((row) => row.totals.people));
  function select(row: Breakdown) {
    filter(first ? [first.name, row.name] : [row.name]);
    start.current?.focus();
  }
  function label(name: string) {
    if (!landing) return name;
    if (name === "/live") return "Workshop calendar";
    const session = sessions.find((item) => "/live/" + item.sessionId === name);
    return session ? shortDate(session.startsAt) + " · " + session.title : name;
  }
  return (
    <>
      <header className={s.row}>
        <div>
          <h2>Registration analytics</h2>
          <p>Q1 2027 · {sessions.length} free workshops · London time</p>
        </div>
        <label className={s.filter}>
          <CalendarDays aria-hidden />
          <select
            aria-label="Registration period"
            value={period}
            onChange={(e) => {
              change(Number(e.target.value));
              filter([]);
            }}
          >
            {report.map(({ days }, i) => (
              <option key={i} value={i}>
                {shortDate(days[0].day)} –{" "}
                {shortDate(days[days.length - 1].day)}{" "}
                {days[days.length - 1].day.slice(0, 4)}
              </option>
            ))}
          </select>
          <ChevronDown aria-hidden />
        </label>
      </header>
      <div ref={start} tabIndex={-1} className={s.scope}>
        {focus && (
          <>
            <span>
              Filtered by <strong>{path.join(" › ")}</strong>
            </span>
            <button onClick={() => filter([])}>
              Clear filter <X aria-hidden />
            </button>
          </>
        )}
      </div>
      <RegistrationTrend group={group} emailDay={group.emailDay} />
      <section className={s.block}>
        <div className={s.row}>
          <div>
            <h2>
              {landing
                ? "Landing pages"
                : focus
                  ? focus.name + " campaigns"
                  : "Where bookings came from"}
            </h2>
            <p>
              {landing
                ? "First workshop page visited via " + focus.name
                : focus
                  ? "Choose a campaign to compare landing pages."
                  : "Select a " + mode + " to see its results."}
            </p>
          </div>
          {!focus && (
            <div className={s.toggle}>
              {(["campaign", "source"] as const).map((key) => (
                <button
                  key={key}
                  aria-pressed={key === mode}
                  onClick={() => switchTo(key)}
                >
                  {key === "campaign" ? "Campaigns" : "Sources"}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className={s.board}>
          {rows.length ? (
            <table className={s.channels} aria-label={field + " results"}>
              <thead>
                <tr>
                  <th>{field}</th>
                  <th>Visitors</th>
                  <th>People</th>
                  <th>Seats</th>
                  <th>Conv.</th>
                  <th>New subs</th>
                  <th aria-label="Details" />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const { name, totals: t } = row;
                  const drill = row.children.length > 0;
                  const Icon = landing
                    ? name === "/live"
                      ? CalendarDays
                      : Link2
                    : row.emailDay
                      ? Mail
                      : name === "Untracked"
                        ? EyeOff
                        : Globe;
                  return (
                    <tr
                      key={name}
                      className={drill ? s.action : undefined}
                      onClick={drill ? () => select(row) : undefined}
                    >
                      <td>
                        <div className={s.flex}>
                          <span className={s.icon} data-email={!!row.emailDay}>
                            <Icon aria-hidden />
                          </span>
                          {drill ? <button>{label(name)}</button> : label(name)}
                        </div>
                        <small className={s.mobileTotals}>
                          {fmt(t.visitors)} visitors · {fmt(t.seats)} seats
                        </small>
                      </td>
                      <td>{fmt(t.visitors)}</td>
                      <td>
                        <div className={s.measure}>
                          <Meter n={t.people} total={max} />
                          <b>{fmt(t.people)}</b>
                        </div>
                      </td>
                      <td>{fmt(t.seats)}</td>
                      <td>{pct(t.booked, t.visitors)}</td>
                      <td>{fmt(t.subscribers)}</td>
                      <td>{drill && <ChevronRight aria-hidden />}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <p className={s.noResults}>No visits or bookings in this period.</p>
          )}
        </div>
        <p className={s.desc}>
          {fmt(group.totals.subscribers)} new active Beehiiv{" "}
          {group.totals.subscribers === 1 ? "subscriber" : "subscribers"}.
          {group.totals.people > group.totals.tracked && (
            <>
              {" "}
              Conversion excludes{" "}
              {fmt(group.totals.people - group.totals.tracked)} untracked{" "}
              {group.totals.people - group.totals.tracked === 1
                ? "registrant"
                : "registrants"}
              .
            </>
          )}
        </p>
      </section>
    </>
  );
}

export function RegistrationAnalytics({ data }: { data: WorkshopData }) {
  return (
    <div id="workshop-analytics" tabIndex={-1} className={s.analytics}>
      {data.analytics ? (
        <Results report={data.analytics} sessions={data.sessions} />
      ) : (
        <>
          <h2>Registration analytics</h2>
          <p role="status">
            The full traffic report is unavailable. Refresh data to try again.
          </p>
        </>
      )}
      <SeriesCapacity data={data} />
      <footer className={s.row}>
        <span className={s.flex}>
          <LockKeyhole aria-hidden />
          Admin only
        </span>
        <span>Luma RSVPs are counted separately.</span>
      </footer>
    </div>
  );
}
