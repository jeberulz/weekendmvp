import { ArrowRight, Check, Clock3, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { Announcement, WorkshopCard } from "@/lib/live/hub";
import { workshopPath } from "@/lib/live/workshop-links";
import { WorkshopArt } from "./WorkshopArt";
import {
  dateTile,
  londonMonth,
  workshopHours,
  workshopTime,
} from "./workshop-time";
import s from "./workshops.module.css";

export type PublicDate = Announcement | WorkshopCard;

export function Tile({
  start,
  highlight = false,
}: {
  start: number;
  highlight?: boolean;
}) {
  const { day, month } = dateTile(start);
  return (
    <div className={s.date} aria-hidden>
      <b className={highlight ? s.highlight : undefined}>{month}</b>
      <strong>{day}</strong>
    </div>
  );
}

export function WorkshopRow({
  date,
  next = false,
  onToggle,
  selected = false,
  showTime = true,
  compact = false,
}: {
  date: PublicDate;
  next?: boolean;
  onToggle?: (date: WorkshopCard) => void;
  selected?: boolean;
  showTime?: boolean;
  compact?: boolean;
}) {
  const time = workshopTime(date);
  const { day, month } = dateTile(date.startsAt);
  return (
    <article
      id={date.id}
      className={compact ? s.row : `${s.row} ${s.illustrated}`}
    >
      <Tile start={date.startsAt} highlight={next} />
      <div className={s.grow}>
        {!compact && (
          <span aria-hidden className={s.mobileDate}>
            {day} {month}
          </span>
        )}
        {(next || !("revision" in date)) && (
          <div className={s.kicker}>
            {next && (
              <>
                <span className={s.dot} /> Next workshop
              </>
            )}
            {!("revision" in date) &&
              (next ? " · Registration opens soon" : "Registration opens soon")}
          </div>
        )}
        <h3>
          <Link href={workshopPath(date.id)} prefetch={false}>
            {date.title}
          </Link>
        </h3>
        <p>{date.outcome}</p>
        <time
          className={showTime ? s.minor : "sr-only"}
          dateTime={new Date(date.startsAt).toISOString()}
        >
          {time}
        </time>
      </div>
      {!compact && <WorkshopArt id={date.id} placement="thumbnail" />}
      {onToggle && "revision" in date ? (
        <button
          type="button"
          aria-label={"Select " + time}
          className={s.pick}
          aria-pressed={selected}
          onClick={() => onToggle(date)}
        >
          {selected ? <Check size={18} /> : <Plus size={18} />}
        </button>
      ) : (
        <span className={s.end} aria-hidden>
          <span>View workshop</span>
          <ArrowRight size={18} />
        </span>
      )}
    </article>
  );
}

type Picker = {
  blocked: boolean;
  selection: WorkshopCard[];
  onSelect: (next: WorkshopCard[]) => void;
  onContinue: () => void;
  onCancel: () => void;
};

export function WorkshopCalendar({
  dates,
  heading,
  featured,
  picker,
}: {
  dates: PublicDate[];
  heading: string;
  featured?: string;
  picker?: Picker;
}) {
  const [filter, setFilter] = useState("");
  const months = [...new Set(dates.map((d) => londonMonth.format(d.startsAt)))];
  const active = months.includes(filter) ? filter : "";
  const visible = dates.filter(
    (d) => !active || londonMonth.format(d.startsAt) === active,
  );
  const first = dates[0];
  const commonTime =
    first &&
    dates.every(
      (d) =>
        dateTile(d.startsAt).weekday === "Sat" &&
        workshopHours(d) === workshopHours(first),
    );
  const open = dates.filter((d): d is WorkshopCard => "revision" in d);
  const selection = picker?.selection ?? [];
  const has = (id: string) => selection.some((d) => d.id === id);
  const all = open.length > 0 && open.every((d) => has(d.id));
  function toggle(d: WorkshopCard) {
    picker?.onSelect(
      has(d.id)
        ? selection.filter((item) => item.id !== d.id)
        : [...selection, d].sort((a, b) => a.startsAt - b.startsAt),
    );
  }
  return (
    <section id="calendar" tabIndex={-1} className="scroll-mt-5 outline-none">
      <div className={s.toolbar}>
        <h2>{picker ? "Choose your Saturdays" : heading}</h2>
        {months.length > 1 && (
          <div className={s.tabs} role="group" aria-label="Filter by month">
            {["", ...months].map((month) => (
              <button
                key={month}
                type="button"
                aria-pressed={month === active}
                onClick={() => setFilter(month)}
              >
                {month ? month.split(" ")[0] : "All " + dates.length}
              </button>
            ))}
          </div>
        )}
      </div>
      {commonTime && (
        <div className={`${s.inline} ${s.minor} mb-5`}>
          <Clock3 size={18} aria-hidden />
          Saturdays, {workshopHours(first)} · Online
        </div>
      )}
      {picker && (
        <div className={s.selectbar}>
          <button
            disabled={picker.blocked}
            className={s.link}
            onClick={() => picker.onSelect(all ? [] : open)}
          >
            {all ? "Clear all" : "Select all " + open.length}
          </button>
          <button
            className={s.primary}
            disabled={picker.blocked || !selection.length}
            onClick={picker.onContinue}
          >
            Continue with {selection.length}{" "}
            {selection.length === 1 ? "date" : "dates"}{" "}
            <ArrowRight size={17} aria-hidden />
          </button>
          <button className={s.link} onClick={picker.onCancel}>
            Cancel
          </button>
        </div>
      )}
      <div className={s.schedule}>
        {visible.map((d) => (
          <WorkshopRow
            key={d.id}
            date={d}
            compact={!!picker}
            next={featured === d.id}
            onToggle={picker && !picker.blocked ? toggle : undefined}
            selected={has(d.id)}
            showTime={!commonTime}
          />
        ))}
      </div>
      <p className={s.note}>Already booked on Luma? Your place is saved.</p>
    </section>
  );
}
