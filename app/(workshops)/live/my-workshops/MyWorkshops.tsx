"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Radio,
  ArrowUpRight,
  Globe2,
  ChevronDown,
  ChevronRight,
  CalendarDays,
  Clock3,
  CalendarPlus,
  Video,
  FileText,
  BookOpen,
  Check,
  X,
  LockKeyhole,
  Play,
  Download,
  CalendarX2,
  LogOut,
} from "lucide-react";
import {
  canJoin,
  type GuestCommand,
  type GuestDate,
  type GuestResult,
  type GuestSchedule,
} from "@/lib/live/guest";
import { calendars, info, timing, worksheet, zones } from "./helpers";
import s from "./guest.module.css";

type Panel =
  | "browse"
  | "manage"
  | "calendar"
  | "prep"
  | "cancel"
  | "book"
  | "details"
  | "access"
  | "preview";
type Schedule = GuestSchedule & { view: string; preview?: boolean };
type RequestBody = GuestCommand | { kind: "logout" };
type Remote = GuestResult & { view: string; preview?: boolean };
async function request(command: RequestBody, view?: string): Promise<Remote> {
  const response = await fetch("/api/live/my", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
    body: JSON.stringify("sessionId" in command ? { ...command, view } : command),
  });
  return response.json();
}

export function MyWorkshops() {
  const [schedule, setSchedule] = useState<Schedule>();
  const [state, setState] = useState<"loading" | "access" | "unavailable" | "logout">("loading");
  const [zone, setZone] = useState(zones[0]);
  const [past, setPast] = useState(false);
  const [notice, setNotice] = useState("");
  const [released, setReleased] = useState<string>();
  const [panel, setPanel] = useState<{ kind: Panel; date?: GuestDate }>();
  const [notes, setNotes] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const generation = useRef(0);
  const changing = useRef(false);
  const identity = useRef("");

  const forget = useCallback(() => {
    identity.current = "";
    setPanel(undefined);
    setSchedule(undefined);
    setNotes({});
    setNotice("");
    setReleased(undefined);
    setPast(false);
  }, []);
  const update = useCallback(
    (data: Remote & { schedule: GuestSchedule }) => {
      if (identity.current && identity.current !== data.view) forget();
      setNotice((old) => (old.startsWith("You’re offline") ? "" : old));
      identity.current = data.view;
      setSchedule({ ...data.schedule, view: data.view, preview: data.preview });
    },
    [forget],
  );
  useEffect(() => {
    let mounted = true;
    async function load() {
      if (changing.current || document.hidden) return;
      const seq = ++generation.current;
      try {
        const result = await request({ kind: "read" });
        if (!mounted || seq !== generation.current) return;
        if ("schedule" in result) update(result);
        else {
          forget();
          setState("error" in result && result.error === "access" ? "access" : "unavailable");
        }
      } catch {
        if (mounted && seq === generation.current) {
          setNotice("You’re offline. We’ll check your bookings again shortly.");
          setState("unavailable");
        }
      }
    }
    void load();
    const timer = setInterval(load, 60_000);
    document.addEventListener("visibilitychange", load);
    window.addEventListener("pageshow", load);
    return () => {
      mounted = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
      window.removeEventListener("pageshow", load);
    };
  }, [reload, forget, update]);
  const viewReady = !!schedule && !schedule.preview;
  useEffect(() => {
    if (!viewReady) return;

    const tick = setInterval(
      () => setSchedule((old) => (old && !old.preview ? { ...old, now: old.now + 1000 } : old)),
      1000,
    );
    return () => clearInterval(tick);
  }, [viewReady]);
  useEffect(() => {
    if (panel) {
      dialog.current?.showModal();
      dialog.current?.scrollTo?.(0, 0);
    } else dialog.current?.close();
  }, [panel]);

  const open = (kind: Panel, date?: GuestDate) => setPanel({ kind, date });
  const close = () => setPanel(undefined);
  const view = schedule?.view;
  async function submit(command: RequestBody) {
    if (changing.current) return;
    if (schedule?.preview && (command.kind === "join" || command.kind === "replay")) {
      open("preview");
      return;
    }
    generation.current++;
    changing.current = true;
    setBusy(true);
    setReleased(undefined);
    setNotice("");
    try {
      const result = await request(command, view);
      if ("error" in result) {
        close();
        if (result.error === "access") {
          forget();
          setState("access");
          return;
        }
        setNotice(
          result.error === "limited"
            ? "Please wait a while before booking again."
            : result.error === "changed"
              ? "This booking or its availability changed. Check your updated schedule."
              : "We couldn’t complete that request. Please try again.",
        );
        setReload((x) => x + 1);
        return;
      }
      if (command.kind === "logout") {
        forget();
        setState("logout");
        return;
      }
      if ("url" in result) {
        window.location.assign(result.url);
        return;
      }
      update(result);
      setPast(false);
      close();
      if ("sessionId" in command) {
        if (command.kind === "cancel") setReleased(command.sessionId);
        const date = schedule?.dates.find((d) => d.sessionId === command.sessionId);
        const label =
          date && date.state !== "postponed"
            ? timing(date, zone).full
            : date
              ? info(date).title
              : "Workshop";
        setNotice(
          label +
            (command.kind === "cancel" ? " cancelled." : " booked.") +
            (schedule?.preview ? " Demo only." : ""),
        );
      }
    } catch {
      close();
      setNotice("We couldn’t verify that request. Check your schedule before trying again.");
      setReload((x) => x + 1);
    } finally {
      changing.current = false;
      setBusy(false);
    }
  }
  function act(kind: "book" | "cancel" | "join" | "replay", date: GuestDate) {
    const { sessionId, revision, version } = date;
    void submit({ kind, sessionId, revision, version });
  }

  const now = schedule?.now ?? 0;
  const dates = schedule?.dates ?? [];
  const upcoming = dates.filter((d) => d.state === "booked" && d.endsAt > now);
  const later = dates.filter((d) => d.state === "postponed");
  const previous = dates.filter((d) => d.state === "booked" && d.endsAt <= now).reverse();
  const available = dates.filter((d) => d.state === "available");
  const rebook = available.find((d) => d.sessionId === released);
  const featured = past ? previous[0] : upcoming[0];
  const zoneLabel = zone.split("/").pop()?.replaceAll("_", " ");
  function meta(d: GuestDate) {
    if (d.state === "postponed") return <p>Postponed. We’ll email you when a new date is set.</p>;
    const t = timing(d, zone);
    return (
      <div className={s.meta}>
        <span>
          <CalendarDays />
          {t.full}
        </span>
        <span>
          <Clock3 />
          {t.hours}
        </span>
      </div>
    );
  }
  function row(d: GuestDate) {
    const t = timing(d, zone);
    const waiting = d.state === "postponed";
    return (
      <button
        className={s.row}
        key={d.sessionId}
        onClick={() => open(d.state === "available" ? "book" : "manage", d)}
      >
        {waiting ? (
          <CalendarDays />
        ) : (
          <span className={s.date}>
            <small>{t.month}</small>
            <strong>{t.day}</strong>
          </span>
        )}
        <span className={s.event}>
          <span className={s.name}>{info(d).agendaTitle}</span>
          <span className={s.detail}>
            {waiting
              ? "New date to come"
              : t.weekday + " · " + t.hours + (d.replay ? " · Replay available" : "")}
          </span>
        </span>
        <ChevronRight />
      </button>
    );
  }
  function primary(d: GuestDate) {
    if (d.endsAt <= now)
      return d.replay ? (
        <button disabled={busy} className={s.primary} onClick={() => act("replay", d)}>
          <Play />
          Watch replay
        </button>
      ) : null;
    return canJoin(d, now) ? (
      <button disabled={busy} className={s.primary} onClick={() => act("join", d)}>
        <Video />
        Join workshop
      </button>
    ) : null;
  }
  function hero(d: GuestDate) {
    const live = canJoin(d, now);
    const mins = Math.ceil((d.startsAt - now) / 60000);
    const badge = past
      ? d.attended
        ? "Attended"
        : d.replay
          ? "Replay available"
          : "Finished"
      : live
        ? mins > 0
          ? "Starts in " + mins + " min"
          : "Live now"
        : "Confirmed";
    return (
      <article className={s.hero}>
        <div className={s.top}>
          <div className={s.art}>
            <Image width={540} height={270} unoptimized src="/image/workshop-sketch.png" alt="" />
          </div>
          <div className={s.status}>
            <span className={s.kicker}>{past ? "Past workshop" : "Up next"}</span>
            <span className={s.badge}>
              {live ? <span className={s.dot} /> : <Check />}
              {badge}
            </span>
          </div>
          <h2>{info(d).agendaTitle}</h2>
          {meta(d)}
          <div className={s.by}>
            <Image
              alt=""
              className={s.face}
              width={32}
              height={32}
              src="/image/john-portrait.webp"
            />
            Hosted by John Iseghohi
          </div>
          {!past && !live && <p className={s.hint}>Join here 10 minutes before the start.</p>}
          {past && !d.replay && <p className={s.hint}>No replay available yet.</p>}
          <div className={s.act}>
            {primary(d)}
            {(past || !live) && (
              <button
                className={past && d.replay ? s.btn : s.primary}
                onClick={() => open("prep", d)}
              >
                <FileText />
                {past ? "Worksheet" : "Workshop prep"}
              </button>
            )}
            {!past && (
              <button className={s.btn} onClick={() => open("calendar", d)}>
                <CalendarPlus />
                Add to calendar
              </button>
            )}
          </div>
        </div>
        {!past && (
          <div className={s.end}>
            <button onClick={() => open(live ? "prep" : "details", d)}>
              {live ? (
                <>
                  <FileText />
                  Prep &amp; worksheet
                </>
              ) : (
                <>
                  <BookOpen />
                  Workshop details
                </>
              )}
            </button>
            <button onClick={() => open("manage", d)}>
              Manage booking
              <ChevronRight />
            </button>
          </div>
        )}
      </article>
    );
  }

  function contents() {
    if (!panel || !schedule) return null;
    const d = panel.date;
    const { kind } = panel;
    if (kind === "browse")
      return (
        <>
          <h2 id="guest-title">Browse workshops</h2>
          <p>
            {available.length
              ? "Available dates in " + zoneLabel + " time. Each workshop is free."
              : "No more open workshops at the moment."}
          </p>
          {available.map(row)}
        </>
      );
    if (kind === "access")
      return (
        <>
          <h2 id="guest-title">Your private link</h2>
          <p>
            This page shows bookings for {schedule.email}. Open My workshops from your latest
            booking or reminder email to return on another device. Keep the link private.
          </p>
          {!schedule.preview && (
            <button className={s.btn} disabled={busy} onClick={() => submit({ kind: "logout" })}>
              <LogOut />
              Sign out on this device
            </button>
          )}
        </>
      );
    if (kind === "preview")
      return (
        <>
          <h2 id="guest-title">Local preview</h2>
          <p>Private rooms and recordings are disabled here. No booking emails will be sent.</p>
        </>
      );
    if (!d) return null;
    const item = info(d);
    const waiting = d.state === "postponed";
    const pastDate = !waiting && now >= d.endsAt;
    const cancelable = waiting || now < d.startsAt;
    const current = dates.find((x) => x.sessionId === d.sessionId);
    if (
      !current ||
      d.revision !== current.revision ||
      d.version !== current.version ||
      d.state !== current.state
    )
      return (
        <>
          <h2 id="guest-title">This date changed</h2>
          <p>Close this panel and check your updated schedule.</p>
        </>
      );
    const title = (
      <>
        <h2 id="guest-title">{item.agendaTitle}</h2>
        {meta(d)}
      </>
    );
    const outcomes = (
      <div className={s.note}>
        <b>What you’ll take away</b>
        <ul>
          {item.takeaways.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </div>
    );
    const prep = (
      <button className={s.choice} onClick={() => open("prep", d)}>
        <FileText />
        Prep &amp; worksheet
        <ChevronRight />
      </button>
    );
    if (kind === "book")
      return (
        <>
          {title}
          {outcomes}
          <p>Reserve this date for {schedule.email}. Your newsletter preferences won’t change.</p>
          <div className={s.act}>
            <button disabled={busy} className={s.primary} onClick={() => act("book", d)}>
              Book free seat
            </button>
            <button className={s.btn} onClick={() => open("browse")}>
              Back to dates
            </button>
          </div>
        </>
      );
    if (kind === "cancel")
      return (
        <>
          <h2 id="guest-title">Give up your seat?</h2>
          {meta(d)}
          <p>
            <b>{item.agendaTitle}</b>
          </p>
          <p>
            {cancelable
              ? "We’ll release this seat and stop reminders. Your other bookings won’t change."
              : "This workshop has started. Cancellation is closed."}
          </p>
          <div className={s.act}>
            <button disabled={busy} className={s.btn} onClick={close}>
              Keep my seat
            </button>
            {cancelable && (
              <button disabled={busy} className={s.red} onClick={() => act("cancel", d)}>
                Cancel booking
              </button>
            )}
          </div>
        </>
      );
    if (kind === "details")
      return (
        <>
          {title}
          {outcomes}
          {prep}
        </>
      );
    if (kind === "calendar") {
      const links = calendars(d, now);
      return (
        <>
          {title}
          <p>Use your confirmation email for the private meeting link.</p>
          <a className={s.choice} target="_blank" rel="noreferrer" href={links.google}>
            Google Calendar
            <ArrowUpRight />
          </a>
          <a className={s.choice} target="_blank" rel="noreferrer" href={links.outlook}>
            Outlook on the web
            <ArrowUpRight />
          </a>
          <a className={s.choice} download={d.sessionId + ".ics"} href={links.file}>
            Apple Calendar or .ics file
            <Download />
          </a>
        </>
      );
    }
    if (kind === "prep") {
      const responses = notes[d.sessionId] ?? [];
      const prompts = worksheet(d);
      const text = [
        item.title,
        item.exercise,
        ...prompts.map((q, i) => q + "\n" + (responses[i] ?? "")),
      ].join("\n\n");
      return (
        <>
          <h2 id="guest-title">{item.agendaTitle}</h2>
          <p>
            {item.id === "2027-01-16-claude-projects"
              ? "Bring an idea or a question about where to start."
              : item.prerequisites}
          </p>
          <p>
            <b>{item.exercise}</b>
          </p>
          {prompts.map((q, i) => (
            <label className={s.field} key={q}>
              {q}
              <textarea
                rows={2}
                maxLength={4000}
                value={responses[i] ?? ""}
                placeholder="Write a quick note…"
                onChange={(e) => {
                  const copy = [...responses];
                  copy[i] = e.target.value;
                  setNotes({ ...notes, [d.sessionId]: copy });
                }}
              />
            </label>
          ))}
          <p>Notes stay in this tab until you leave or refresh. Download a copy to keep them.</p>
          <div className={s.act}>
            <a
              className={s.btn}
              href={"data:text/plain;charset=utf-8," + encodeURIComponent(text)}
              download={d.sessionId + ".txt"}
            >
              <Download />
              Save notes
            </a>
            {primary(current)}
          </div>
        </>
      );
    }
    return (
      <>
        {title}
        <p>
          Booked for {schedule.email}.
          {!waiting && !pastDate && !canJoin(d, now)
            ? " Join here 10 minutes before the start."
            : ""}
        </p>
        {!waiting && (
          <>
            {primary(current)}
            {prep}
            {!pastDate && (
              <button className={s.choice} onClick={() => open("calendar", d)}>
                <CalendarPlus />
                Add to calendar
                <ChevronRight />
              </button>
            )}
            <button className={s.choice} onClick={() => open("details", d)}>
              <BookOpen />
              Workshop details
              <ChevronRight />
            </button>
          </>
        )}
        {cancelable && (
          <button className={s.danger} onClick={() => open("cancel", d)}>
            <CalendarX2 />
            Cancel this booking
            <ChevronRight />
          </button>
        )}
      </>
    );
  }

  const heading = {
    browse: "Weekend MVP Live",
    manage: "Your booking",
    calendar: "Add to calendar",
    prep: "Workshop worksheet",
    cancel: "Cancel one date",
    book: "Free online workshop",
    details: "Workshop details",
    access: "Private access",
    preview: "Preview",
  };
  const count = upcoming.length + later.length;
  const greeting = schedule?.firstName
    ? "Welcome back, " + schedule.firstName + "."
    : "Welcome back.";
  const allSaturdays =
    upcoming.length > 0 &&
    !later.length &&
    upcoming.every((d) => timing(d, zone).weekday === "Saturday");
  return (
    <main className={s.paper}>
      <div className={s.shell}>
        <header>
          <div className={s.brand}>
            <Image src="/image/weekendmvp-logo.svg" width={148} height={19} alt="Weekend MVP" />
            <span>
              <Radio />
              Live
            </span>
          </div>
          {schedule ? (
            <button onClick={() => open("browse")}>
              <span>
                Browse<span className={s.wide}> workshops</span>
              </span>
              <ArrowUpRight />
            </button>
          ) : (
            <Link href="/live">
              All workshops
              <ArrowUpRight />
            </Link>
          )}
        </header>
        <div className={s.intro}>
          <h1>
            My <i>workshops</i>
          </h1>
          {schedule && (
            <p>
              {greeting}{" "}
              {count
                ? "You’re booked for " +
                  count +
                  (allSaturdays ? " Saturday" : " workshop") +
                  (count === 1 ? "" : "s") +
                  "."
                : "Find your next workshop."}
            </p>
          )}
        </div>
        {!schedule ? (
          <div role="status" className={s.note}>
            {state === "loading" ? (
              "Opening your schedule…"
            ) : state === "unavailable" ? (
              <>
                We couldn’t load your schedule.{" "}
                <button onClick={() => setReload((n) => n + 1)}>Try again</button>
              </>
            ) : (
              <>
                {state === "logout" ? "You’re signed out. " : ""}Open the private My workshops link
                in your latest confirmation or reminder email to see your bookings.
              </>
            )}
          </div>
        ) : (
          <>
            <div className={s.bar}>
              <nav className={s.tabs} aria-label="My workshops">
                {[false, true].map((previousTab) => (
                  <button
                    key={String(previousTab)}
                    aria-pressed={past === previousTab}
                    className={past === previousTab ? s.on : ""}
                    onClick={() => setPast(previousTab)}
                  >
                    {previousTab ? "Past" : "Upcoming"}{" "}
                    <b>{previousTab ? previous.length : count}</b>
                  </button>
                ))}
              </nav>
              <label className={s.zone}>
                <Globe2 />
                <span>
                  {featured && <span className={s.wide}>{zoneLabel} · </span>}
                  {featured ? timing(featured, zone).abbr : zoneLabel}
                </span>
                <ChevronDown />
                <select
                  aria-label="Time zone"
                  value={zone}
                  onChange={(e) => setZone(e.target.value)}
                >
                  {zones.map((zone) => (
                    <option key={zone} value={zone}>
                      {zone.replaceAll("_", " ")}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className={s.msg} role="status">
              {notice && (
                <>
                  <span>
                    {notice}{" "}
                    {rebook && (
                      <button className={s.again} onClick={() => open("book", rebook)}>
                        Book again
                      </button>
                    )}
                  </span>
                  <button aria-label="Dismiss" onClick={() => setNotice("")}>
                    <X />
                  </button>
                </>
              )}
            </div>
            <section aria-label={past ? "Past workshops" : "Upcoming workshops"}>
              {featured
                ? hero(featured)
                : (past || !later.length) && (
                    <div className={s.empty}>
                      <h2>{past ? "No past workshops yet" : "Your schedule is clear"}</h2>
                      <p>
                        {past
                          ? "Replays will appear here when available."
                          : "Choose another date when you’re ready."}
                      </p>
                      {!past && (
                        <button className={s.primary} onClick={() => open("browse")}>
                          Browse workshops
                        </button>
                      )}
                    </div>
                  )}
              {past ? (
                previous.slice(1).map(row)
              ) : (
                <>
                  {upcoming.length > 1 && (
                    <>
                      <h3>Also booked</h3>
                      {upcoming.slice(1).map(row)}
                    </>
                  )}
                  {later.length > 0 && (
                    <>
                      <h3>Postponed</h3>
                      {later.map(row)}
                    </>
                  )}
                </>
              )}
            </section>
            <footer>
              <button className={s.private} onClick={() => open("access")}>
                <LockKeyhole />
                Private link for {schedule.email}
              </button>
              {schedule.preview && <span>Local demo</span>}
            </footer>
          </>
        )}
        <dialog ref={dialog} aria-labelledby="guest-title" onCancel={close}>
          <div className={s.tool}>
            <span className={s.kicker}>{panel && heading[panel.kind]}</span>
            <button className={s.close} aria-label="Close" onClick={close}>
              <X />
            </button>
          </div>
          {contents()}
        </dialog>
      </div>
    </main>
  );
}
