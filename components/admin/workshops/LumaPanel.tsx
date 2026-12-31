"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, Copy } from "lucide-react";
import { Card, Notice } from "@/components/admin/ai-costs/primitives";
import { workshopThemes } from "@/lib/live/q1";
import { lumaReferralHref } from "@/lib/live/workshop-links";
import type { AdminResult, workshopMetrics } from "@/lib/live/workshop-admin";
import {
  lumaSlug,
  type LumaCommand,
  type LumaGuest,
  type LumaReport,
} from "@/lib/live/luma";
import { parseLumaCsv } from "@/lib/live/luma-csv";
import {
  count,
  danger,
  input,
  label,
  primary,
  secondary,
  small,
  when,
} from "./controls";

const eventDay = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Europe/London",
});
export type LumaOperation = (command: LumaCommand) => Promise<AdminResult>;

export function LumaPanel({
  report,
  referrals,
  manage,
}: {
  report: LumaReport;
  referrals: ReturnType<typeof workshopMetrics>["lumaReferrals"];
  manage: LumaOperation;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string>();
  const [remove, setRemove] = useState<string>();
  const [guests, setGuests] = useState<LumaGuest[]>([]);
  const [link, setLink] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const selection = useRef(0);
  const { events } = report;
  const importer = useRef<HTMLDetailsElement>(null);
  const file = useRef<HTMLInputElement>(null);
  let slug = "";
  try {
    slug = lumaSlug(link);
  } catch {
    /* Incomplete input. */
  }
  const previous = events.find((item) => item.slug === slug);

  function run(command: LumaCommand) {
    setMessage(undefined);
    start(async () => {
      try {
        const result = await manage(command);
        if (result.ok) {
          if (command.kind === "import") {
            setGuests([]);
            setLink("");
            form.current?.reset();
          }
          setRemove(undefined);
          setMessage(
            command.kind === "remove"
              ? "Import removed."
              : "Guest report saved.",
          );
        } else setMessage(result.message);
      } catch {
        setMessage(
          "Couldn’t verify the update. Refresh data before trying again.",
        );
      }
      router.refresh();
    });
  }

  async function select(file?: File) {
    const id = ++selection.current;
    setMessage(undefined);
    setGuests([]);
    if (!file) return;
    try {
      if (file.size > 2_000_000) throw Error();
      const result = parseLumaCsv(await file.text());
      if (id === selection.current) setGuests(result);
    } catch {
      if (id === selection.current)
        setMessage(
          "Check the guest CSV. Include email and approval status, with 1 to 1,500 guests in a file up to 2 MB.",
        );
    }
  }

  return (
    <section aria-label="Luma acquisition">
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Luma acquisition</h2>
            <p className={small}>
              {report.updatedAt ? (
                <>Guest lists updated {when(report.updatedAt)}</>
              ) : (
                "Website referrals and guest lists"
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              className={secondary}
              href="https://luma.com/weekend-mvp"
              target="_blank"
              rel="noopener noreferrer"
            >
              Weekend MVP Live <ExternalLink size={14} aria-hidden />
            </a>
          </div>
        </div>
        <ReferralLinks referrals={referrals} />
        {!report.canMatch ? (
          <Notice tone="warning">
            Finish the workshop signing key setup to compare audiences.
          </Notice>
        ) : (
          <>
            {report.error && <Notice tone="warning">{report.error} </Notice>}
            {events.length > 0 ? (
              <>
                <dl className="grid grid-cols-2 gap-3 border-y border-(--ed-border) py-3 sm:grid-cols-4">
                  {(
                    [
                      ["Approved on Luma", report.people],
                      ["Luma only", report.people - report.overlap],
                      ["Both channels", report.overlap],
                      ["Combined reach", report.combined],
                    ] as const
                  ).map(([name, value]) => (
                    <div key={name}>
                      <dt className={small}>{name}</dt>
                      <dd className="text-xl font-semibold tabular-nums">
                        {count(value)}
                      </dd>
                    </div>
                  ))}
                </dl>
                <p className={small}>
                  Each email counts once across these Luma events and all
                  website workshops. Luma guests do not use website seats or
                  join the newsletter through this report.
                </p>
                <details>
                  <summary className="cursor-pointer text-sm font-medium">
                    Event breakdown ({events.length})
                  </summary>
                  <ul className="mt-2 divide-y divide-(--ed-border)">
                    {events.map((event) => (
                      <li
                        key={event.slug}
                        className="flex flex-wrap items-center gap-3 py-3"
                      >
                        <div className="min-w-0 flex-1 basis-60">
                          <p className={small}>
                            {eventDay.format(event.startsAt)} · Updated{" "}
                            {when(event.updatedAt)}
                          </p>
                          <a
                            className="text-sm font-medium underline underline-offset-2 [overflow-wrap:anywhere]"
                            href={"https://luma.com/" + event.slug}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {event.title}
                          </a>
                        </div>
                        <dl className="grid grow basis-96 grid-cols-3 gap-2 sm:grid-cols-6">
                          {(
                            [
                              ["Approved", event.approved],
                              ["Also on site", event.overlap],
                              ["Pending", event.pending],
                              ["Waitlist", event.waitlist],
                              ["Check-ins", event.checkedIn],
                              ["Join clicks", event.joined],
                            ] as const
                          ).map(([name, value]) => (
                            <div key={name}>
                              <dt className={small}>{name}</dt>
                              <dd className="text-sm font-semibold tabular-nums">
                                {count(value)}
                              </dd>
                            </div>
                          ))}
                        </dl>
                        {remove === event.slug ? (
                          <div className="flex flex-wrap gap-1">
                            <button
                              className={secondary}
                              disabled={pending}
                              onClick={() => setRemove(undefined)}
                            >
                              Keep
                            </button>
                            <button
                              className={danger}
                              disabled={pending}
                              onClick={() =>
                                run({ kind: "remove", slug: event.slug })
                              }
                            >
                              Remove import
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            <button
                              className={secondary}
                              disabled={pending}
                              aria-label={
                                "Update guest list for " + event.title
                              }
                              onClick={() => {
                                if (!importer.current || !file.current) return;
                                importer.current.open = true;
                                setLink("https://luma.com/" + event.slug);
                                setRemove(undefined);
                                file.current.value = "";
                                void select();
                                file.current.focus();
                              }}
                            >
                              Update CSV
                            </button>
                            <button
                              className={secondary}
                              disabled={pending}
                              aria-label={"Remove import for " + event.title}
                              onClick={() => setRemove(event.slug)}
                            >
                              Remove
                            </button>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                  <p className={small}>
                    Check-ins and join clicks count approved guests with those
                    signals. A click alone doesn’t verify attendance.
                  </p>
                </details>
              </>
            ) : (
              <p className={small}>
                Import a guest list to compare Luma RSVPs with website signups.
              </p>
            )}
            <details ref={importer}>
              <summary className="cursor-pointer text-sm font-medium">
                Import a Luma guest list
              </summary>
              <p className={small}>
                Choose Download All Guests in the event’s Guests tab. A new
                export replaces the previous report for that link. The file
                stays in this browser. Only email, approval, check-in and join
                fields are used to match and count guests.
              </p>
              <form
                ref={form}
                className="mt-3 space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  const data = new FormData(e.currentTarget);
                  if (!slug || !guests.length) return;
                  run({
                    kind: "import",
                    event: {
                      slug,
                      title: String(data.get("title")),
                      startsAt: Date.parse(data.get("date") + "T12:00:00Z"),
                      guests,
                    },
                  });
                }}
              >
                <fieldset
                  className="grid min-w-0 gap-3 sm:grid-cols-2"
                  disabled={pending}
                >
                  <label className={label}>
                    Luma event link
                    <input
                      required
                      type="url"
                      className={input}
                      value={link}
                      onChange={(e) => {
                        setLink(e.target.value);
                      }}
                      placeholder="https://luma.com/…"
                    />
                    {link && !slug && (
                      <span className={small}>
                        Enter an individual Luma event link.
                      </span>
                    )}
                  </label>
                  <label className={label}>
                    Event name
                    <input
                      required
                      maxLength={180}
                      className={input}
                      name="title"
                      key={"name" + previous?.slug}
                      defaultValue={previous?.title}
                    />
                  </label>
                  <label className={label}>
                    Event date
                    <input
                      required
                      type="date"
                      className={input}
                      name="date"
                      key={"day" + previous?.slug}
                      defaultValue={
                        previous &&
                        new Date(previous.startsAt).toISOString().slice(0, 10)
                      }
                    />
                  </label>
                  <label className={label}>
                    Guest CSV
                    <input
                      required
                      type="file"
                      ref={file}
                      className={input}
                      accept=".csv,text/csv"
                      onChange={(e) => select(e.target.files?.[0])}
                    />
                  </label>
                </fieldset>
                {guests.length > 0 && (
                  <p role="status" className={small}>
                    {count(
                      guests.filter((g) => g.status === "approved").length,
                    )}{" "}
                    approved ·{" "}
                    {count(guests.filter((g) => g.status === "pending").length)}{" "}
                    pending ·{" "}
                    {count(
                      guests.filter((g) => g.status === "waitlist").length,
                    )}{" "}
                    waitlisted
                    {previous && " · Replaces “" + previous.title + "”"}
                  </p>
                )}
                <button
                  className={primary}
                  disabled={pending || !guests.length || !slug}
                >
                  {previous ? "Replace report" : "Save report"}
                </button>
              </form>
            </details>
          </>
        )}
        {message && (
          <p role="status" className="text-sm">
            {message}
          </p>
        )}
      </Card>
    </section>
  );
}

function ReferralLinks({
  referrals,
}: {
  referrals: ReturnType<typeof workshopMetrics>["lumaReferrals"];
}) {
  const [theme, setTheme] = useState("");
  const [feedback, setFeedback] = useState("");
  const url = lumaReferralHref(theme);
  const field = useRef<HTMLInputElement>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setFeedback("Link copied.");
    } catch {
      field.current?.focus();
      field.current?.select();
      setFeedback("The link is selected. Copy it to your clipboard.");
    }
  }
  return (
    <div className="space-y-2">
      <p className="text-sm">
        <strong>{count(referrals.people)} people</strong> first registered on
        the website from Luma
        {" · "}
        {count(referrals.seats)} seats · {count(referrals.attended)} attended ·{" "}
        {count(referrals.newSubscribers)} new subscribers
      </p>
      <p className={small}>
        Add a link to your Luma listing. Website signups appear here when
        visitors allow analytics and Luma is their first recorded source.
      </p>
      <div className="grid gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] sm:items-end">
        <label className={label}>
          Link destination
          <select
            value={theme}
            className={input}
            onChange={(e) => {
              setTheme(e.target.value);
              setFeedback("");
            }}
          >
            <option value="">All workshops</option>
            {Object.entries(workshopThemes).map(([value, title]) => (
              <option value={value} key={value}>
                {title}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          Website link for Luma
          <input
            ref={field}
            readOnly
            value={url}
            className={input}
            onFocus={(e) => e.currentTarget.select()}
          />
        </label>
        <button className={primary} onClick={copy}>
          <Copy size={14} aria-hidden />
          Copy link
        </button>
      </div>
      {feedback && (
        <p role="status" className={small}>
          {feedback}
        </p>
      )}
    </div>
  );
}
