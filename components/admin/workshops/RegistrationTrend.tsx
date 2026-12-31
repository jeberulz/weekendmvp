import { useId, useState, type PointerEvent } from "react";
import {
  ArrowRight,
  Info,
  MousePointer2,
  Percent,
  Ticket,
  Users,
} from "lucide-react";
import type { Breakdown, Totals } from "@/lib/live/workshop-analytics";
import s from "./analytics.module.css";

const short = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "Europe/London",
});
export const shortDate = (when: string | number) =>
  short.format(typeof when === "string" ? Date.parse(when) : when);
export const fmt = (n: number) => n.toLocaleString("en-GB");
export const pct = (n: number, total: number) =>
  total ? ((100 * n) / total).toFixed(1) + "%" : "—";

const metrics = [
  ["visitors", "Visitors", "Daily visitors", MousePointer2],
  ["people", "Registrants", "Daily registrants", Users],
  ["seats", "Seats booked", "Daily seat bookings", Ticket],
  ["conversion", "Conversion", "Daily conversion", Percent],
] as const;
type Metric = (typeof metrics)[number][0];

function value(row: Totals, metric: Metric) {
  return metric === "conversion"
    ? row.visitors
      ? (100 * row.booked) / row.visitors
      : null
    : row[metric];
}

function Chart({
  days,
  metric,
  emailDay,
}: Pick<Breakdown, "days"> & { metric: Metric; emailDay?: string }) {
  const gradient = useId();
  const [active, highlight] = useState<number>();
  const values = days.map((day) => value(day, metric));
  const peak = Math.max(1, ...values.map((n) => n ?? 0));
  const unit = 10 ** Math.floor(Math.log10(peak / 4));
  const step = Math.max(1, Math.ceil(peak / 4 / unit) * unit);
  const last = days.length - 1;
  const x = (i: number) => (1000 * i) / last;
  const y = (n: number) => 150 - (n * 150) / (step * 4);
  const display = (i: number) => {
    const n = values[i];
    return (
      shortDate(days[i].day) +
      " · " +
      (n == null
        ? "No visits"
        : metric === "conversion"
          ? n.toFixed(1) + "%"
          : fmt(n))
    );
  };
  // A day without a denominator is a gap, never a zero conversion rate.
  const runs: number[][] = [];
  values.forEach((n, i) => {
    if (n === null) return;
    if (values[i - 1] == null) runs.push([]);
    runs[runs.length - 1].push(i);
  });
  function point(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    highlight(
      Math.min(
        last,
        Math.max(0, Math.round(((e.clientX - rect.left) * last) / rect.width)),
      ),
    );
  }
  const cursor = active !== undefined && active <= last ? active : undefined;
  const marker = days.findIndex((d) => d.day === emailDay);
  return (
    <div
      className={s.plot}
      tabIndex={0}
      role="img"
      aria-label={days.map((_, i) => display(i)).join(". ")}
      onPointerMove={point}
      onPointerDown={point}
      onPointerLeave={() => highlight(undefined)}
      onFocus={() => highlight(0)}
      onBlur={() => highlight(undefined)}
      onKeyDown={(e) => {
        if (e.key === "Escape") highlight(undefined);
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          highlight(
            Math.min(
              last,
              Math.max(0, (cursor ?? 0) + (e.key === "ArrowRight" ? 1 : -1)),
            ),
          );
        }
      }}
    >
      {[0, 1, 2, 3, 4].map((k) => (
        <span key={k} className={s.grid} style={{ top: y(k * step) }}>
          <span>
            {fmt(k * step)}
            {metric === "conversion" ? "%" : ""}
          </span>
        </span>
      ))}
      {marker >= 0 && (
        <span className={s.marker} style={{ left: x(marker) / 10 + "%" }}>
          <span style={{ transform: "translateX(-" + x(marker) / 10 + "%)" }}>
            Email traffic
          </span>
        </span>
      )}
      <svg viewBox="0 0 1000 150" preserveAspectRatio="none" aria-hidden>
        <defs>
          <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--green)" stopOpacity=".24" />
            <stop offset="100%" stopColor="var(--green)" stopOpacity=".015" />
          </linearGradient>
        </defs>
        {runs.map((run) => {
          const path =
            "M" + run.map((i) => x(i) + "," + y(values[i]!)).join(" L");
          return (
            <g key={run[0]}>
              <path
                fill={"url(#" + gradient + ")"}
                d={
                  path +
                  " L" +
                  x(run[run.length - 1]) +
                  ",150 L" +
                  x(run[0]) +
                  ",150 Z"
                }
              />
              <path
                d={path}
                fill="none"
                stroke="var(--green)"
                strokeWidth="2.5"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            </g>
          );
        })}
      </svg>
      {values.map((n, i) => (
        <div
          key={i}
          className={s.column}
          style={{ left: x(i) / 10 + "%" }}
          data-active={i === cursor}
        >
          {n !== null && <i style={{ top: y(n) }} />}
          {(!i ||
            i === last ||
            days.length === 7 ||
            (i % 2 === 0 && i < last - 1)) && (
            <span
              className={
                i !== last && i % (days.length === 7 ? 2 : 4) !== 0
                  ? s.wideLabel
                  : undefined
              }
              style={{
                transform:
                  "translateX(-" + (i === last ? 100 : i ? 50 : 0) + "%)",
              }}
            >
              {shortDate(days[i].day)}
            </span>
          )}
        </div>
      ))}
      {!runs.length && (
        <span className={s.empty}>No tracked visits in this period</span>
      )}
      {cursor !== undefined && (
        <span
          className={s.tip}
          aria-live="polite"
          style={{
            left: x(cursor) / 10 + "%",
            transform: "translateX(-" + x(cursor) / 10 + "%)",
            top:
              y(values[cursor] ?? 0) + (y(values[cursor] ?? 0) < 45 ? 13 : -40),
          }}
        >
          {display(cursor)}
        </span>
      )}
    </div>
  );
}

export function RegistrationTrend({
  group,
  emailDay,
}: {
  group: Breakdown;
  emailDay?: string;
}) {
  const [metric, choose] = useState<Metric>("people");
  const [open, explain] = useState(false);
  const { totals: t, days } = group;
  const details = {
    visitors: "Unique, tracked",
    people: fmt(t.tracked) + " tracked",
    seats: t.people
      ? (t.seats / t.people).toFixed(2) + " per person"
      : "No bookings",
    conversion: fmt(t.booked) + " of " + fmt(t.visitors) + " visitors",
  };
  return (
    <section className={s.board} aria-label="Website registrations">
      <div className={s.stats}>
        {metrics.map(([key, label, , Icon]) => (
          <button
            key={key}
            className={s.stat}
            aria-pressed={key === metric}
            onClick={() => choose(key)}
          >
            <span>
              <Icon aria-hidden />
              {label}
            </span>
            <b>
              {key === "conversion" ? pct(t.booked, t.visitors) : fmt(t[key])}
            </b>
            <small>{details[key]}</small>
          </button>
        ))}
      </div>
      <div className={s.chart}>
        <div className={s.row}>
          <h3>
            <span className={s.dot} />
            {metrics.find(([key]) => key === metric)?.[2]}
          </h3>
          <span className={s.period}>
            {days.length} days · {group.name || "All traffic"}
          </span>
        </div>
        <Chart days={days} metric={metric} emailDay={emailDay} />
      </div>
      <div className={s.foot}>
        <span>
          <b>{fmt(t.visitors)}</b> visitors
        </span>
        <ArrowRight aria-hidden />
        <span>
          <b>{fmt(t.starts)}</b> form starts
        </span>
        <ArrowRight aria-hidden />
        <span>
          <b>{fmt(t.booked)}</b> booked
        </span>
        <button
          aria-expanded={open}
          aria-controls="workshop-definition"
          onClick={() => explain(!open)}
        >
          <Info aria-hidden />
          How it’s counted
        </button>
      </div>
      <div hidden={!open} className={s.explain} id="workshop-definition">
        <p>
          The funnel counts browsers that accepted analytics. A form starts on
          first focus. Conversion is the share of those visitors who booked at
          least one confirmed seat. An email marker shows the first tracked
          email visit in this period.
        </p>
        <p>
          Registrants are distinct email addresses. One person booking three
          dates counts as one registrant and three seats. Cancellations are
          excluded. A returning person or browser can appear on multiple days or
          under multiple links, and counts once in the overall total.
        </p>
        <p>
          New subscribers were created through these bookings and were active at
          the latest Beehiiv check. The newsletter checkbox alone doesn’t count.
        </p>
      </div>
    </section>
  );
}
