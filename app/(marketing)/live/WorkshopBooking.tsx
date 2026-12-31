"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { useConsent } from "@/components/consent/ConsentProvider";
import { DateTile } from "@/components/live/DateTile";
import { LiveButton } from "@/components/live/LiveButton";
import { live } from "@/components/live/tokens";
import type { LiveHubCopy } from "@/lib/landing/read-live-hub";
import type { hubScheduleAt, WorkshopCard } from "@/lib/live/hub";
import {
  DateChecklist,
  DateIssues,
  SessionTime,
  WorkshopConfirmation,
  type DateIssue,
} from "./WorkshopDates";
import {
  readWorkshopAttribution,
  trackWorkshopRegistration,
} from "@/lib/live/workshop-attrib";
import { dateTile, workshopTime } from "./workshop-time";

type Props = Pick<
  ReturnType<typeof hubScheduleAt>,
  "unavailable" | "nextRefreshAt" | "bookable" | "announced"
> & {
  workshops: WorkshopCard[];
  outage: boolean;
  themeTitle?: string;
  hasOtherDates: boolean;
  hero: LiveHubCopy["hero"];
  calendarHeading: string;
  closingHeading: string;
  children: ReactNode;
};

const messages = {
  closed: "Registration for this workshop has closed.",
  cancelled: "This workshop has been cancelled.",
  postponed: "This workshop has been postponed.",
  full: "This workshop is full.",
  ended: "This workshop has ended.",
  changed:
    "This workshop has changed. Check the updated details and choose a date again.",
  invalid: "Check your name and email address and try again.",
  limited: "Please wait a few minutes before trying again.",
  unavailable: "We couldn’t confirm your registration. Please try again.",
};
type Problem = keyof typeof messages;

const link =
  "inline-flex min-h-11 items-center text-sm font-semibold text-home-orange-ink underline underline-offset-4";
const input =
  "mt-1.5 block min-h-12 w-full rounded-xl border border-home-ink-3 bg-white px-3 text-base font-normal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-home-orange-ink";

type Result = { sessionId: string } & (
  | { ok: true; created: boolean }
  | { ok: false; error: Problem }
);

function bookingResults(
  dates: WorkshopCard[],
  result: { created?: boolean; results?: Result[] },
) {
  const registered: WorkshopCard[] = [];
  const created: WorkshopCard[] = [];
  const issues: DateIssue[] = [];
  for (const workshop of dates) {
    const row =
      dates.length === 1
        ? { ok: true as const, created: result.created }
        : result.results?.find((item) => item.sessionId === workshop.id);
    if (!row || (row.ok && typeof row.created !== "boolean"))
      throw new Error("Missing booking result");
    if (row.ok) {
      registered.push(workshop);
      if (row.created) created.push(workshop);
    } else {
      issues.push({
        workshop,
        message: messages[row.error] ?? messages.unavailable,
      });
    }
  }
  return { registered, created, issues };
}

function FallbackLinks({ filtered }: { filtered: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
      <LiveButton
        href="/5-to-9-starter"
        className="h-auto min-h-[52px] py-2 text-center whitespace-normal"
      >
        Get the free 5-to-9 Starter
      </LiveButton>
      <Link className={link} href={filtered ? "/live" : "/newsletter"}>
        {filtered
          ? "See the full workshop calendar"
          : "Join the newsletter for future dates"}
      </Link>
    </div>
  );
}

export function WorkshopBooking({
  workshops,
  announced,
  bookable,
  unavailable,
  nextRefreshAt,
  outage,
  themeTitle,
  hasOtherDates,
  hero,
  calendarHeading,
  closingHeading,
  children,
}: Props) {
  const router = useRouter();
  const { consent, hasAnalyticsConsent } = useConsent();
  const heading = useRef<HTMLHeadingElement>(null);
  // Snapshot each chosen date, including its revision. Opening another session
  // or refreshing the schedule must never add, replace or remove a selection.
  const [choice, setChoice] = useState<{
    lead: WorkshopCard;
    dates: WorkshopCard[];
  }>();
  const [confirmed, setConfirmed] = useState<WorkshopCard[]>();
  const [refused, setRefused] = useState<DateIssue[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem>();
  const [newsletter, setNewsletter] = useState(true);
  const dates = choice?.dates ?? workshops.slice(0, 1);
  const selected =
    confirmed?.find((item) => item.id === choice?.lead.id) ??
    confirmed?.[0] ??
    choice?.lead ??
    workshops[0];
  const featured = selected ? undefined : announced[0];
  const upcoming = featured ? announced.slice(1) : announced;
  const issues: DateIssue[] = [];
  if (!confirmed && !outage) {
    for (const workshop of dates) {
      const active = bookable.find((row) => row.id === workshop.id);
      const rejected = refused.find((row) => row.workshop.id === workshop.id);
      if (rejected) issues.push(rejected);
      else if (!active)
        issues.push({
          workshop,
          message: messages[unavailable[workshop.id] ?? "closed"],
        });
      else if (
        active.revision !== workshop.revision ||
        active.startsAt !== workshop.startsAt ||
        active.endsAt !== workshop.endsAt
      ) {
        issues.push({ workshop, message: messages.changed });
      }
    }
  }
  const blocked = outage || issues.length > 0;
  const error = outage ? "unavailable" : problem;
  const alternatives = workshops.filter(
    (row) =>
      !confirmed?.some((item) => item.id === row.id) &&
      (row.id !== selected?.id || row.revision !== selected?.revision),
  );

  useEffect(() => {
    const refresh = () => router.refresh();
    window.addEventListener("focus", refresh);
    const timer =
      nextRefreshAt === null
        ? undefined
        : window.setTimeout(
            refresh,
            Math.max(
              1000,
              Math.min(nextRefreshAt - Date.now() + 100, 2_147_000_000),
            ),
          );
    return () => {
      window.removeEventListener("focus", refresh);
      window.clearTimeout(timer);
    };
  }, [router, nextRefreshAt]);

  function focusRegistration() {
    requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: "start" });
    });
  }

  function selectDates(next: WorkshopCard[]) {
    const lead =
      next.find((item) => item.id === selected.id) ?? next[0] ?? selected;
    setChoice({ lead, dates: next });
    setConfirmed(undefined);
    setRefused([]);
    setProblem(undefined);
  }

  const multiple = !confirmed && dates.length > 1;

  function removeUnavailable() {
    const conflicts = new Set(issues.map(({ workshop }) => workshop.id));
    selectDates(dates.filter((item) => !conflicts.has(item.id)));
    setExpanded(true);
    requestAnimationFrame(() => {
      heading.current?.parentElement
        ?.querySelector<HTMLButtonElement>("[aria-controls=workshop-dates]")
        ?.focus();
    });
  }

  function startRegistration() {
    if (!choice) setChoice({ lead: selected, dates });
    focusRegistration();
    router.refresh();
  }

  function choose(session: WorkshopCard) {
    if (multiple && blocked) return focusRegistration();
    if (multiple) {
      const next = dates.some((date) => date.id === session.id)
        ? dates
        : [...dates, session].sort((a, b) => a.startsAt - b.startsAt);
      setChoice({ lead: session, dates: next });
      setProblem(undefined);
    } else {
      selectDates([session]);
    }
    setExpanded(false);
    focusRegistration();
    router.refresh();
  }

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || blocked || !selected || dates.length === 0) return;
    const form = new FormData(event.currentTarget);
    const sessions = dates.map(({ id, revision }) => ({
      sessionId: id,
      revision,
    }));
    setChoice({ lead: selected, dates });
    setBusy(true);
    setProblem(undefined);
    try {
      const response = await fetch("/api/live/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: String(form.get("email")).trim(),
          firstName: String(form.get("firstName")).trim() || undefined,
          ...(sessions.length === 1 ? sessions[0] : { sessions }),
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          marketing: form.has("marketing"),
          analyticsConsent: consent === true && hasAnalyticsConsent(),
          attribution: readWorkshopAttribution(),
        }),
      });
      const result = await response.json();
      if (response.ok && result.ok === true) {
        const { registered, created, issues } = bookingResults(dates, result);
        setRefused(issues);
        if (registered.length) setConfirmed(registered);
        focusRegistration();
        for (const item of created) {
          trackWorkshopRegistration(item.id, item.theme, item.startsAt);
        }
      } else {
        const reason: Problem = Object.hasOwn(messages, result.error)
          ? result.error
          : "unavailable";
        if (
          dates.length === 1 &&
          !["invalid", "limited", "unavailable"].includes(reason)
        ) {
          setRefused([{ workshop: selected, message: messages[reason] }]);
        } else setProblem(reason);
      }
    } catch {
      setProblem("unavailable");
    } finally {
      setBusy(false);
      router.refresh();
    }
  }

  return (
    <>
      <header className="mx-auto max-w-[1120px] px-5 pt-[104px] pb-12 sm:px-10 sm:pt-36 sm:pb-16">
        <p className={`${live.mono} text-home-orange-ink`}>{hero.eyebrow}</p>
        {selected ? (
          <div className="mt-5 grid items-start gap-8 lg:grid-cols-[1fr_40%] lg:gap-14">
            <div id={selected.id} className="min-w-0 scroll-mt-28">
              <h1 className="font-editorial text-[clamp(38px,5vw,68px)] leading-[1.02] font-medium tracking-[-0.03em] text-balance">
                {selected.title}
              </h1>
              <p className="mt-5 max-w-lg text-lg leading-snug text-home-ink-2 sm:text-xl">
                {selected.outcome}
              </p>
              <div className="my-6 flex items-center gap-4 border-y border-home-rule py-5">
                <DateTile {...dateTile(selected.startsAt)} />
                <SessionTime workshop={selected} />
              </div>
              {!confirmed && !blocked && (
                <LiveButton
                  className="mb-3 lg:hidden"
                  disabled={busy}
                  onClick={startRegistration}
                >
                  Register free
                </LiveButton>
              )}
              <p className="max-w-xl leading-relaxed text-home-ink-2">
                {hero.exercise}
              </p>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-home-ink-3">
                {selected.prerequisites}
              </p>
              {(themeTitle || alternatives.length > 0) && (
                <Link
                  className={`${link} mt-3`}
                  href={themeTitle ? "/live" : "#calendar"}
                >
                  See the full workshop calendar
                </Link>
              )}
            </div>
            <div className="min-w-0 rounded-[22px] border border-home-rule bg-home-card p-5 shadow-sm sm:p-8">
              <h2
                id="registration"
                ref={heading}
                tabIndex={-1}
                className="scroll-mt-28 font-editorial text-[28px] leading-tight font-medium tracking-tight outline-none"
              >
                <span
                  className={`${live.mono} mb-2 block text-home-orange-ink`}
                >
                  {confirmed ? "You’re registered" : "Free registration"}
                </span>
                {confirmed && dates.length > 1
                  ? `${confirmed.length} of ${dates.length} workshops confirmed`
                  : dates.length > 1
                    ? "Your workshop dates"
                    : selected.title}
              </h2>
              {confirmed ? (
                <WorkshopConfirmation confirmed={confirmed} issues={refused} />
              ) : (
                <form
                  method="post"
                  aria-labelledby="registration"
                  onSubmit={register}
                  onFocus={() => {
                    if (!choice) {
                      setChoice({ lead: selected, dates });
                      router.refresh();
                    }
                  }}
                >
                  <fieldset
                    className="mt-5 min-w-0 space-y-4"
                    disabled={blocked || busy}
                  >
                    <label className="block text-sm font-semibold">
                      Email address
                      <input
                        required
                        type="email"
                        name="email"
                        autoComplete="email"
                        maxLength={254}
                        className={input}
                      />
                    </label>
                    <label className="block text-sm font-semibold">
                      First name{" "}
                      <span className="font-normal text-home-ink-3">
                        (optional)
                      </span>
                      <input
                        type="text"
                        name="firstName"
                        autoComplete="given-name"
                        maxLength={60}
                        className={input}
                      />
                    </label>
                    <label className="flex items-start gap-2.5 text-sm leading-relaxed text-home-ink-2">
                      <input
                        type="checkbox"
                        name="marketing"
                        checked={newsletter}
                        onChange={(event) =>
                          setNewsletter(event.target.checked)
                        }
                        className="mt-1 size-4 shrink-0 accent-home-orange-ink"
                      />
                      Send me the Weekend MVP newsletter and workshop tips. I
                      can unsubscribe anytime.
                    </label>
                    <DateChecklist
                      dates={dates}
                      bookable={bookable}
                      expanded={expanded && !blocked}
                      onExpand={(open) => {
                        setExpanded(open);
                        if (open) router.refresh();
                      }}
                      onSelect={selectDates}
                    />
                  </fieldset>
                  {issues.length > 0 && (
                    <div role="alert" className="mt-4">
                      <DateIssues issues={issues} />
                      {bookable.length > 0 && (
                        <button
                          type="button"
                          className={link}
                          disabled={busy}
                          onClick={removeUnavailable}
                        >
                          Remove unavailable dates
                        </button>
                      )}
                    </div>
                  )}
                  {error && (
                    <p
                      role="alert"
                      className="mt-4 text-sm font-semibold text-home-orange-ink"
                    >
                      {messages[error]}
                    </p>
                  )}
                  {!blocked && (
                    <button
                      type="submit"
                      disabled={busy || !dates.length}
                      className="mt-4 min-h-[52px] w-full rounded-full bg-home-orange-ink px-4 font-semibold text-white hover:bg-[#8f3f00] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-home-orange-ink disabled:opacity-60"
                    >
                      {busy ? (
                        "Registering…"
                      ) : (
                        <>
                          {dates.length > 1
                            ? `Register for ${dates.length} free workshops`
                            : "Register free"}
                          {newsletter && " and subscribe"}
                        </>
                      )}
                    </button>
                  )}
                  {outage ? (
                    <button
                      type="button"
                      className={link}
                      onClick={() => router.refresh()}
                    >
                      Check availability again
                    </button>
                  ) : blocked ? (
                    multiple &&
                    bookable.length > 0 ? null : alternatives.length ? (
                      <Link className={link} href="#calendar">
                        Choose another session
                      </Link>
                    ) : (
                      <FallbackLinks filtered={hasOtherDates} />
                    )
                  ) : (
                    <p className="mt-3 text-sm leading-relaxed text-home-ink-3">
                      We’ll email your joining details, calendar invite and
                      reminders for{" "}
                      {dates.length > 1 ? "these workshops" : "this workshop"}.
                    </p>
                  )}
                </form>
              )}
            </div>
          </div>
        ) : featured ? (
          <div className="mt-5 grid items-start gap-7 lg:grid-cols-[1fr_38%] lg:gap-14">
            <div id={featured.id} className="min-w-0 scroll-mt-28">
              <h1 className="font-editorial text-[clamp(38px,5vw,68px)] leading-[1.02] font-medium tracking-[-0.03em] text-balance">
                {featured.title}
              </h1>
              <p className="mt-5 max-w-lg text-lg leading-snug text-home-ink-2 sm:text-xl">
                {featured.outcome}
              </p>
              <div className="mt-6 flex items-center gap-4 border-y border-home-rule py-5">
                <DateTile {...dateTile(featured.startsAt)} />
                <SessionTime workshop={featured} />
              </div>
            </div>
            <div className="rounded-[22px] border border-home-rule bg-home-card p-6 sm:p-8">
              <h2 className="font-editorial text-3xl font-medium">
                Registration opens soon
              </h2>
              <p className="my-4 leading-relaxed text-home-ink-2">
                {hero.exercise}
              </p>
              <LiveButton
                href="/newsletter"
                className="h-auto min-h-[52px] py-2 whitespace-normal"
              >
                Get workshop updates
              </LiveButton>
              {(hasOtherDates || upcoming.length > 0) && (
                <div className="mt-2">
                  <Link
                    className={link}
                    href={hasOtherDates ? "/live" : "#calendar"}
                  >
                    {hasOtherDates
                      ? "See the full workshop calendar"
                      : "See all upcoming dates"}
                  </Link>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-5 max-w-3xl">
            <h1 className="font-editorial text-[clamp(38px,6vw,76px)] leading-[1.02] font-medium tracking-tight text-balance">
              {hasOtherDates ? themeTitle : hero.title}
            </h1>
            <p className="mt-5 text-lg font-semibold">
              {outage
                ? "We can’t check availability right now."
                : hasOtherDates
                  ? "There are no open workshops on this topic right now."
                  : "No workshops are open for registration right now."}
            </p>
            {outage && (
              <button
                type="button"
                className={link}
                onClick={() => router.refresh()}
              >
                Check availability again
              </button>
            )}
            <p className="mt-3 mb-6 max-w-xl leading-relaxed text-home-ink-2">
              {hero.intro}
            </p>
            <FallbackLinks filtered={hasOtherDates} />
          </div>
        )}
      </header>
      {alternatives.length > 0 && (
        <section
          id="calendar"
          className="mx-auto max-w-[1120px] scroll-mt-24 px-5 py-6 sm:px-10"
        >
          <h2 className="font-editorial text-4xl font-medium tracking-tight sm:text-5xl">
            {calendarHeading}
          </h2>
          <p className="mt-2 mb-6 text-home-ink-2">
            Choose a date and see what you’ll leave with.
          </p>
          <div className="divide-y divide-home-rule border-y border-home-rule">
            {alternatives.map((session) => (
              <article
                key={session.id}
                id={session.id === selected?.id ? undefined : session.id}
                className="grid scroll-mt-24 grid-cols-[auto_1fr] items-start gap-4 py-6 sm:gap-6 lg:grid-cols-[auto_1fr_auto] lg:items-center"
              >
                <DateTile {...dateTile(session.startsAt)} />
                <div className="min-w-0">
                  <h3 className="mb-2 font-editorial text-2xl leading-tight font-medium sm:text-3xl">
                    {session.title}
                  </h3>
                  <p className="mb-3 leading-relaxed text-home-ink-2">
                    {session.outcome}
                  </p>
                  <div className="text-sm">
                    <SessionTime workshop={session} />
                  </div>
                </div>
                <div className="col-span-full lg:col-span-1">
                  <LiveButton
                    variant="ghost"
                    disabled={busy}
                    onClick={() => choose(session)}
                    className="h-auto min-h-[52px] px-5 py-2 whitespace-normal max-lg:w-full"
                  >
                    {multiple
                      ? blocked || dates.some((date) => date.id === session.id)
                        ? "Review my dates"
                        : "Add to my dates"
                      : "Register for this session"}{" "}
                    <span className="sr-only">on {workshopTime(session)}</span>
                  </LiveButton>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
      {upcoming.length > 0 && (
        <section
          id={alternatives.length ? "upcoming" : "calendar"}
          className="mx-auto max-w-[1120px] scroll-mt-24 px-5 py-6 sm:px-10"
        >
          <h2 className="font-editorial text-4xl font-medium tracking-tight sm:text-5xl">
            {featured ? calendarHeading : "Registration opens soon"}
          </h2>
          <p className="mt-3 text-home-ink-2">
            These dates aren’t open for booking yet.
          </p>
          <div className="mt-6 divide-y divide-home-rule border-y border-home-rule">
            {upcoming.map((session) => (
              <article
                key={session.id}
                id={session.id}
                className="grid scroll-mt-24 grid-cols-[auto_1fr] items-start gap-4 py-6 sm:gap-6 lg:grid-cols-[auto_1fr_260px] lg:items-center"
              >
                <DateTile {...dateTile(session.startsAt)} />
                <div>
                  <h3 className="mb-2 font-editorial text-2xl leading-tight font-medium sm:text-3xl">
                    {session.title}
                  </h3>
                  <p className="leading-relaxed text-home-ink-2">
                    {session.outcome}
                  </p>
                </div>
                <div className="col-start-2 text-sm lg:col-start-3">
                  <SessionTime workshop={session} />
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
      {children}
      {!confirmed && (
        <section className="mx-auto flex max-w-[760px] flex-col items-center gap-6 px-5 pb-24 text-center sm:px-10">
          <h2 className="font-editorial text-4xl font-medium tracking-tight sm:text-5xl">
            {closingHeading}
          </h2>
          {selected && !blocked ? (
            <LiveButton disabled={busy} onClick={startRegistration}>
              Register free
            </LiveButton>
          ) : (
            <FallbackLinks filtered={hasOtherDates} />
          )}
        </section>
      )}
    </>
  );
}
