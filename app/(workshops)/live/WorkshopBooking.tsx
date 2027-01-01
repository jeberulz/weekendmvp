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
import { measureWorkshop, workshopVisit } from "@/lib/live/workshop-visit";
import { useConsent } from "@/components/consent/ConsentProvider";
import { ArrowLeft, ArrowRight, Radio, Video } from "lucide-react";
import { Logo } from "@/components/primitives/Logo";
import {
  type WorkshopTheme,
  type WorkshopDetails,
  workshopThemes,
} from "@/lib/live/q1";
import { workshopPath } from "@/lib/live/workshop-links";
import {
  WorkshopCalendar,
  WorkshopRow,
  Tile,
  type PublicDate,
} from "./WorkshopCalendar";
import { Portrait, ShareWorkshop, WorkshopInfo } from "./WorkshopInfo";
import { WorkshopArt } from "./WorkshopArt";
import s from "./workshops.module.css";
import type { LiveHubCopy } from "@/lib/landing/read-live-hub";
import type { hubScheduleAt, WorkshopCard } from "@/lib/live/hub";
import {
  DateIssues,
  SessionTime,
  WorkshopConfirmation,
  type DateIssue,
} from "./WorkshopDates";
import {
  readWorkshopAttribution,
  trackWorkshopRegistration,
} from "@/lib/live/workshop-attrib";
import { londonDay, londonMonth } from "./workshop-time";
type Props = Pick<
  ReturnType<typeof hubScheduleAt>,
  "unavailable" | "nextRefreshAt" | "bookable"
> & {
  dates: PublicDate[];
  detail?: WorkshopDetails;
  theme?: WorkshopTheme;
  outage: boolean;
  hero: LiveHubCopy["hero"];
  calendarHeading: string;
  closingHeading: string;
  host: string;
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

export function WorkshopBooking({
  detail,
  theme,
  dates: calendar,
  bookable,
  unavailable,
  nextRefreshAt,
  outage,
  hero,
  calendarHeading,
  closingHeading,
  host,
  children,
}: Props) {
  const router = useRouter();
  const shell = useRef<HTMLDivElement>(null);
  // Next can keep a previously visited page mounted but hidden.
  function focusSection(id: "main" | "registration" | "calendar") {
    requestAnimationFrame(() => {
      const node = shell.current?.querySelector<HTMLElement>("#" + id);
      node?.focus({ preventScroll: true });
      node?.scrollIntoView({ block: "start" });
    });
  }
  const { consent, hasAnalyticsConsent } = useConsent();
  const started = useRef(false);
  useEffect(() => {
    started.current = false;
    measureWorkshop(consent === true && hasAnalyticsConsent(), false);
  }, [consent, hasAnalyticsConsent, detail?.id]);
  const [mode, setMode] = useState<"browse" | "pick" | "review">("browse");
  // Retain exact revisions until the visitor explicitly edits the selection.
  const [choice, setChoice] = useState<WorkshopCard[]>();
  const [confirmed, setConfirmed] = useState<WorkshopCard[]>();
  const [refused, setRefused] = useState<DateIssue[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem>();
  const [newsletter, setNewsletter] = useState(true);
  const [guest, setGuest] = useState({ email: "", firstName: "" });
  const current = calendar.find((row) => row.id === detail?.id);
  const direct = bookable.find((row) => row.id === detail?.id);
  const dates = choice ?? (direct ? [direct] : []);
  const selected = dates[0];
  const displayed = current ?? selected;
  const filtered = calendar.filter((row) => !theme || row.theme === theme);
  const featured = filtered.find((d) => "revision" in d) ?? filtered[0];
  const next = current && calendar.find((d) => d.startsAt > current.startsAt);
  const picking = mode === "pick";
  const reviewing = mode === "review";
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

  function selectDates(next: WorkshopCard[]) {
    setChoice(next);
    setRefused([]);
    setProblem(undefined);
  }

  function chooseDates() {
    if (busy) return;
    if (confirmed) {
      setConfirmed(undefined);
      selectDates([]);
    } else if (!choice) selectDates(dates);
    setMode("pick");
    focusSection("calendar");
    router.refresh();
  }

  function resetHub() {
    if (!detail && !theme && !busy && mode !== "browse") {
      setConfirmed(undefined);
      cancel();
    }
  }

  function cancel() {
    setMode("browse");
    setChoice(undefined);
    setProblem(undefined);
    setRefused([]);
    focusSection("main");
  }

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || blocked || !selected || dates.length === 0) return;
    const form = new FormData(event.currentTarget);
    const sessions = dates.map(({ id, revision }) => ({
      sessionId: id,
      revision,
    }));
    setChoice(dates);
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
          visit: workshopVisit(consent === true && hasAnalyticsConsent()),
        }),
      });
      const result = await response.json();
      if (response.ok && result.ok === true) {
        const { registered, created, issues } = bookingResults(dates, result);
        setRefused(issues);
        if (registered.length) setConfirmed(registered);
        focusSection("registration");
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

  const problems = (
    <>
      {issues.length > 0 && (
        <div role="alert" className="my-4">
          <DateIssues issues={issues} />
          {bookable.length > 0 && (
            <button
              className={s.link}
              type="button"
              onClick={() => {
                const conflicts = new Set(
                  issues.map((issue) => issue.workshop.id),
                );
                selectDates(dates.filter((item) => !conflicts.has(item.id)));
                setMode("pick");
                focusSection("calendar");
              }}
            >
              Remove unavailable dates
            </button>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="my-4 text-home-orange-ink">
          {messages[error]}
        </p>
      )}
      {blocked && (
        <button
          className={s.link}
          type="button"
          onClick={() => router.refresh()}
        >
          Check availability again
        </button>
      )}
    </>
  );

  const ticket = (
    <aside className={s.book} aria-labelledby="registration">
      <h2 id="registration" tabIndex={-1} className="scroll-mt-6">
        {confirmed
          ? dates.length > 1
            ? `${confirmed.length} of ${dates.length} workshops confirmed`
            : "You’re registered"
          : reviewing
            ? "Your workshop dates"
            : direct || choice
              ? "Save your place"
              : current
                ? "Registration opens soon"
                : "Workshop update"}
      </h2>
      {confirmed ? (
        <WorkshopConfirmation confirmed={confirmed} issues={refused} />
      ) : (
        <>
          {reviewing ? (
            <div className="mt-3">
              <ul className="divide-y divide-home-rule text-sm">
                {dates.map((item) => (
                  <li key={item.id} className="py-3">
                    <p>{item.title}</p>
                    <SessionTime workshop={item} />
                  </li>
                ))}
              </ul>
              <button className={s.link} onClick={chooseDates} disabled={busy}>
                Edit dates
              </button>
            </div>
          ) : (
            (selected || current) && (
              <div className={s.when}>
                <Tile start={(selected ?? current).startsAt} highlight />
                <SessionTime workshop={selected ?? current} />
              </div>
            )
          )}
          <div className={s.inline}>
            <Video size={17} aria-hidden />
            Free · Online · 60 minutes
          </div>
          <div className={s.tear} />
          {dates.length > 0 ? (
            <form
              method="post"
              onSubmit={register}
              onFocus={() => {
                if (!started.current && consent === true && hasAnalyticsConsent()) {
                  started.current = true;
                  measureWorkshop(true, true);
                }
                if (!choice) {
                  setChoice(dates);
                  router.refresh();
                }
              }}
            >
              <fieldset disabled={blocked || busy} className="min-w-0">
                <label>
                  Email address
                  <input
                    required
                    type="email"
                    name="email"
                    value={guest.email}
                    onChange={(e) =>
                      setGuest({ ...guest, email: e.target.value })
                    }
                    placeholder="you@example.com"
                    autoComplete="email"
                    maxLength={254}
                  />
                </label>
                <label>
                  First name <small>(optional)</small>
                  <input
                    type="text"
                    name="firstName"
                    value={guest.firstName}
                    onChange={(e) =>
                      setGuest({ ...guest, firstName: e.target.value })
                    }
                    autoComplete="given-name"
                    maxLength={60}
                  />
                </label>
                <label className={s.opt}>
                  <input
                    type="checkbox"
                    name="marketing"
                    checked={newsletter}
                    onChange={(e) => setNewsletter(e.target.checked)}
                  />
                  Send me the Weekend MVP newsletter and workshop tips. I can
                  unsubscribe anytime.
                </label>
              </fieldset>
              {problems}
              {!blocked && (
                <>
                  <button type="submit" className={s.primary} disabled={busy}>
                    {busy ? (
                      "Registering…"
                    ) : (
                      <>
                        {dates.length > 1
                          ? `Register for ${dates.length} free workshops`
                          : "Register free"}
                        {newsletter && " and subscribe"}
                        <ArrowRight size={18} aria-hidden />
                      </>
                    )}
                  </button>
                  <p className={`${s.center} ${s.minor}`}>
                    We’ll email your joining details, calendar invite and
                    reminders.
                  </p>
                </>
              )}
            </form>
          ) : current ? (
            <Link href="/newsletter" className={s.primary}>
              Get workshop updates <ArrowRight size={18} aria-hidden />
            </Link>
          ) : (
            problems
          )}
          <div className={s.tear} />
          <p className={s.minor}>
            Already registered on Luma? Your place is saved.
          </p>
        </>
      )}
    </aside>
  );

  const fallback = (
    <div className="py-12">
      <h1>{detail?.title ?? (theme ? workshopThemes[theme] : hero.title)}</h1>
      <p className="my-6 font-semibold">
        {outage
          ? "We can’t check availability right now."
          : detail
            ? messages[unavailable[detail.id] ?? "closed"]
            : theme
              ? "There are no upcoming workshops on this topic."
              : "No workshops are open for registration right now."}
      </p>
      {outage && (
        <button className={s.link} onClick={() => router.refresh()}>
          Check availability again
        </button>
      )}
      <p className={s.lede}>{hero.intro}</p>
      <div className={s.controls}>
        <Link className={s.primary} href="/5-to-9-starter">
          Get the free 5-to-9 Starter
        </Link>
        <Link className={s.link} href="/newsletter">
          Join the newsletter for future dates
        </Link>
      </div>
    </div>
  );

  const first = filtered[0],
    last = filtered.at(-1);
  const season =
    first &&
    last &&
    londonMonth.format(first.startsAt) !== londonMonth.format(last.startsAt)
      ? new Intl.DateTimeFormat("en-GB", {
          month: "long",
          year: "numeric",
          timeZone: "Europe/London",
        }).formatRange(first.startsAt, last.startsAt)
      : first && londonMonth.format(first.startsAt);
  const title = detail?.title
    .slice(0, -detail.accent.length)
    .replace(/ · $/, " ");
  return (
    <div className={s.shell} ref={shell}>
      <header className={s.header}>
        <Link
          onClick={resetHub}
          className={s.brand}
          href="/live"
          aria-label="Weekend MVP Live"
        >
          <Logo className="h-4 w-[116px] sm:h-5 sm:w-[153px]" />
          <span>
            <Radio size={17} aria-hidden />
            Live
          </span>
        </Link>
        <nav className={s.nav}>
          <Link onClick={resetHub} href="/live#calendar">
            Workshops
          </Link>
          {bookable.length > 0 ? (
            <button
              className={s.bordered}
              disabled={busy}
              onClick={chooseDates}
            >
              Choose dates
            </button>
          ) : (
            <Link className={s.bordered} href="/newsletter">
              Get updates
            </Link>
          )}
        </nav>
      </header>
      <main id="main" tabIndex={-1} className="outline-none">
        {(detail || theme) && (
          <div className={s.crumb}>
            <Link href="/live" className={s.inline}>
              <ArrowLeft size={17} aria-hidden /> All workshops
            </Link>
            {detail && <ShareWorkshop path={workshopPath(detail.id)} />}
          </div>
        )}
        {picking ? (
          <div className="pt-8">
            {problems}
            <WorkshopCalendar
              dates={bookable}
              heading={calendarHeading}
              picker={{
                selection: dates,
                onSelect: selectDates,
                onContinue: () => {
                  setMode("review");
                  focusSection("registration");
                  router.refresh();
                },
                onCancel: cancel,
                blocked,
              }}
            />
          </div>
        ) : reviewing ? (
          <div className={`${s.detail} py-10`}>
            <div className={s.intro}>
              <div className={s.kicker}>Free Saturday workshops</div>
              <h1>
                {confirmed ? (
                  "Your workshop booking"
                ) : (
                  <>
                    One booking for{" "}
                    <em>
                      {dates.length === 1
                        ? "your Saturday"
                        : dates.length + " Saturdays"}
                    </em>
                  </>
                )}
              </h1>
              {!confirmed && (
                <p className={s.lede}>
                  Your confirmation email will include a private joining link
                  for each new workshop. Add your dates to your calendar in one
                  go.
                </p>
              )}
              <button
                className={s.link}
                onClick={() => {
                  setConfirmed(undefined);
                  cancel();
                }}
                disabled={busy}
              >
                {confirmed ? "Back to workshops" : "Cancel selection"}
              </button>
            </div>
            {ticket}
          </div>
        ) : detail ? (
          <>
            {displayed ? (
              <section className={s.detail}>
                <div className={s.intro}>
                  <div className={s.kicker}>
                    <span className={s.dot} /> Free live workshop ·{" "}
                    {londonDay.format(displayed.startsAt)}
                  </div>
                  <h1>
                    {title}
                    {detail.title.includes(" · ") ||
                    title?.trimEnd().endsWith("?") ? (
                      <br />
                    ) : null}
                    <em>{detail.accent}</em>
                  </h1>
                  {direct && !blocked && !confirmed && (
                    <a
                      href="#registration"
                      onClick={(event) => {
                        event.preventDefault();
                        focusSection("registration");
                      }}
                      className={`${s.primary} ${s.jump}`}
                    >
                      Register free <ArrowRight size={17} aria-hidden />
                    </a>
                  )}
                  <WorkshopArt id={detail.id} placement="scene" />
                  <p className={s.lede}>{detail.intro}</p>
                  <div className={s.host}>
                    <Portrait />
                    <div>
                      <b>John Iseghohi</b>
                      <p className={s.minor}>
                        Staff product designer & founder of Weekend MVP
                      </p>
                    </div>
                  </div>
                </div>
                {ticket}
                <WorkshopInfo
                  detail={detail}
                  startsAt={displayed.startsAt}
                  host={host}
                />
              </section>
            ) : (
              <div className={s.detail}>
                {fallback}
                <WorkshopArt id={detail.id} placement="scene" />
              </div>
            )}
            {next && (
              <section className={s.related}>
                <h2>Next workshop</h2>
                <WorkshopRow date={next} />
              </section>
            )}
          </>
        ) : featured ? (
          <>
            <section className={s.hero}>
              <div>
                <div className={s.kicker}>
                  <span className={s.dot} /> {hero.eyebrow} · {season}
                </div>
                <h1>
                  {theme ? (
                    workshopThemes[theme]
                  ) : (
                    <>
                      Free Saturday <br />
                      <em>workshops</em>
                    </>
                  )}
                </h1>
                <p className={s.lede}>{hero.exercise}</p>
                <div className={s.controls}>
                  <Link className={s.primary} href={workshopPath(featured.id)}>
                    Next workshop <ArrowRight size={18} aria-hidden />
                  </Link>
                  {bookable.length > 1 ? (
                    <button className={s.link} onClick={chooseDates}>
                      Book several dates
                    </button>
                  ) : (
                    <Link className={s.link} href="/newsletter">
                      Get workshop updates
                    </Link>
                  )}
                </div>
              </div>
              <Link className={s.print} href={workshopPath(featured.id)}>
                <WorkshopArt id={featured.id} placement="feature" />
                <span className={s.caption}>
                  <span className={s.kicker}>
                    Next up · {londonDay.format(featured.startsAt)}
                  </span>
                  {featured.title}
                </span>
              </Link>
            </section>
            <WorkshopCalendar
              dates={filtered}
              heading={calendarHeading}
              featured={featured.id}
            />
          </>
        ) : (
          fallback
        )}
        {!picking && !reviewing && children}
        {!detail &&
          mode === "browse" &&
          !filtered.some((row) => "revision" in row) &&
          featured && (
            <section className={s.sect}>
              <h2>{closingHeading}</h2>
              <Link className={s.link} href="/5-to-9-starter">
                Get the free 5-to-9 Starter
              </Link>
            </section>
          )}
      </main>
      <footer className={s.footer}>
        <Link href="/">Weekend MVP</Link>
        <Link href="/privacy-policy">Privacy</Link>
        <Link onClick={resetHub} href="/live" className={s.link}>
          All workshops
        </Link>
      </footer>
    </div>
  );
}
