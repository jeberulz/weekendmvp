"use client";

import { useRef, useState, useTransition } from "react";
import { ExternalLink, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import editorial from "@/components/admin/editorial/editorial.module.css";
import { Card, Notice } from "@/components/admin/ai-costs/primitives";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  workshopState,
  workshopMetrics,
  type AdminCommand,
  type AdminResult,
  type WorkshopData,
} from "@/lib/live/workshop-admin";
import {
  button,
  Capacity,
  day,
  input,
  label,
  primary,
  seats,
  secondary,
  small,
  Status,
  when,
  type Review,
} from "./controls";
import { BookingSetup } from "./BookingSetup";
import { GuestRoster } from "./GuestRoster";
import { LumaPanel, type LumaOperation } from "./LumaPanel";
import { RegistrationAnalytics } from "./RegistrationAnalytics";
import { SeriesSummary } from "./SeriesSummary";
import { DeliveryFailures, WorkshopSettings } from "./WorkshopSettings";

type Props = {
  data: WorkshopData;
  luma?: LumaOperation;
  manage: (command: AdminCommand) => Promise<AdminResult>;
  refresh: (sessionId: string) => Promise<AdminResult>;
};
type Tab = "Guests" | "Settings" | "Delivery";

export function WorkshopDashboard({ data, manage, refresh, luma }: Props) {
  const router = useRouter();
  const [pending, transition] = useTransition();
  const [sessionId, setSessionId] = useState<string>();
  const [analytics, showAnalytics] = useState(false);
  const [view, setView] = useState<Tab>();
  const [confirmation, review] = useState<Review>();
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string }>();
  const [generation, setGeneration] = useState(0);
  const activeButton = useRef<HTMLElement | null>(null);
  const metrics = workshopMetrics(data);
  const sessions = [...data.sessions].sort((a, b) => a.startsAt - b.startsAt);
  const session =
    sessions.find((row) => row.sessionId === sessionId) ??
    sessions.find(
      (row) => row.endsAt > data.asOf && row.status !== "cancelled",
    ) ??
    sessions.at(-1);
  const state = session && workshopState(session, data.asOf);
  const tab = view ?? (state === "unconfigured" || state === "announced" ? "Settings" : "Guests");
  const jobs = data.failed.filter(
    (job) => job.sessionId === session?.sessionId,
  );

  function select(id: string, next?: Tab) {
    setSessionId(id);
    setView(next);
    setFeedback(undefined);
    review(undefined);
  }

  function change(proposal: Review) {
    activeButton.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    if (session) setSessionId(session.sessionId);
    review(proposal);
    setFeedback(undefined);
  }

  function perform(action: () => Promise<AdminResult>, success: string) {
    if (pending || !session) return;
    setSessionId(session.sessionId);
    setFeedback(undefined);
    transition(async () => {
      let result: AdminResult;
      try {
        result = await action();
      } catch {
        result = {
          ok: false,
          message:
            "Could not verify this change. Refresh data before trying again.",
        };
      }
      transition(() => {
        review(undefined);
        setFeedback({
          ok: result.ok,
          text: result.ok ? success : result.message,
        });
        if (result.ok) setGeneration((value) => value + 1);
        router.refresh();
      });
    });
  }

  return (
    <div
      className={`${editorial.theme} ${editorial.root}`}
      data-ph-no-capture
      data-private
    >
      <a
        className="sr-only focus:not-sr-only focus:block focus:p-3"
        href={analytics ? "#workshop-analytics" : "#workshop-management"}
      >
        Skip to workshop {analytics ? "analytics" : "management"}
      </a>
      <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-7 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Workshops</h1>
            <p className="mt-1 text-sm text-(--ed-text-2)">
              Updated {when(data.asOf)} · London time
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              className={secondary}
              disabled={pending}
              onClick={() => {
                setFeedback(undefined);
                transition(() => router.refresh());
              }}
            >
              <RefreshCw size={15} aria-hidden />
              Refresh data
            </button>
            <a
              className={primary}
              href="/live"
              target="_blank"
              rel="noopener noreferrer"
            >
              Public calendar <ExternalLink size={15} aria-hidden />
            </a>
          </div>
        </div>
        <div className="flex gap-5 border-b border-(--ed-border)" role="group" aria-label="Workshop sections">
          {["Manage", "Analytics"].map((name) => (
            <button
              key={name}
              aria-pressed={analytics === (name === "Analytics")}
              className="border-b-2 border-transparent px-1 pb-3 text-sm font-medium text-(--ed-text-2) aria-pressed:border-(--ed-success) aria-pressed:text-(--ed-success)"
              onClick={() => showAnalytics(name === "Analytics")}
              disabled={pending}
            >
              {name}
            </button>
          ))}
        </div>
        {analytics && <RegistrationAnalytics data={data} />}
        <div hidden={analytics} className="space-y-6">
          <BookingSetup data={data} />
          {(!data.beehiivReady || data.failed.length > 0) && (
            <div>
              {!data.beehiivReady && (
                <Notice tone="warning">
                  Beehiiv is disconnected. Subscription checks are unavailable.
                </Notice>
              )}
              {data.failed.length > 0 && (
                <Notice tone="critical">
                  {data.failed.length} failed deliveries.{" "}
                  <button
                    className="font-semibold underline"
                    disabled={pending}
                    onClick={() => {
                      select(data.failed[0].sessionId, "Delivery");
                      document.getElementById("workshop-management")?.focus();
                    }}
                  >
                    Review failures
                  </button>
                </Notice>
              )}
            </div>
          )}
          <div className="space-y-3">
            <h2 className="font-semibold">Website registrations</h2>
            <SeriesSummary metrics={metrics} />
          </div>
          {data.luma && luma && (
            <LumaPanel
              referrals={metrics.lumaReferrals}
              report={data.luma}
              manage={luma}
            />
          )}
          <section
            id="workshop-management"
            tabIndex={-1}
            className="scroll-mt-6 outline-hidden"
            aria-label="Workshop management"
          >
            <h2 className="mb-3 text-lg font-semibold">Manage a workshop</h2>
            {feedback && (
              <div
                role={feedback.ok ? "status" : "alert"}
                className={`sticky top-2 z-10 mb-3 rounded-md border px-4 py-3 text-sm font-medium ${feedback.ok ? "border-(--ed-success) bg-(--ed-success-bg) text-(--ed-success)" : "border-(--ed-danger) bg-(--ed-danger-bg) text-(--ed-danger)"}`}
              >
                {feedback.text}
              </div>
            )}
            {pending && (
              <p role="status" className="mb-2 text-sm">
                Updating workshop data…
              </p>
            )}
            {session && state ? (
              <fieldset
                disabled={pending}
                aria-busy={pending}
                className="grid min-w-0 items-start gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]"
              >
                <legend className="sr-only">
                  Choose a date and manage registrations
                </legend>
                <label className={label + " lg:hidden"}>
                  Workshop date
                  <select
                    className={input}
                    value={session.sessionId}
                    onChange={(event) => select(event.target.value)}
                  >
                    {sessions.map((row) => (
                      <option key={row.sessionId} value={row.sessionId}>
                        {day(row.startsAt)} · {seats(row)} ·{" "}
                        {workshopState(row, data.asOf)}
                      </option>
                    ))}
                  </select>
                </label>
                <div
                  className="hidden max-h-[46rem] overflow-y-auto rounded-lg border border-(--ed-border) bg-(--ed-surface) lg:block"
                  aria-label="Workshop dates"
                  role="group"
                >
                  {sessions.map((row) => {
                    const active = row.sessionId === session.sessionId;
                    const failed = data.failed.filter(
                      (job) => job.sessionId === row.sessionId,
                    ).length;
                    return (
                      <button
                        key={row.sessionId}
                        aria-pressed={active}
                        className={`block w-full space-y-2 border-b border-(--ed-border) p-3 text-left text-sm last:border-b-0 hover:bg-(--ed-sunk) focus-visible:outline-2 focus-visible:-outline-offset-2 ${active ? "bg-(--ed-selected) shadow-[inset_3px_0_var(--ed-text)]" : ""}`}
                        onClick={() => select(row.sessionId)}
                      >
                        <span className="flex items-center justify-between gap-2">
                          <strong className="font-semibold">
                            {day(row.startsAt)}
                          </strong>
                          <Status value={workshopState(row, data.asOf)} />
                        </span>
                        <span className="block truncate">{row.title}</span>
                        <span className="flex items-center justify-between gap-2 text-xs text-(--ed-text-2)">
                          {seats(row)}
                          {failed > 0 && (
                            <span className="font-medium text-(--ed-danger)">
                              {failed} failed
                            </span>
                          )}
                        </span>
                        <Capacity session={row} />
                      </button>
                    );
                  })}
                </div>
                <Card className="min-w-0 p-4 sm:p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Status value={state} />
                    <p className={small}>
                      {when(session.startsAt)} · London time
                    </p>
                  </div>
                  <h3 className="mt-2 text-xl font-semibold leading-tight">
                    {session.title}
                  </h3>
                  <div className="my-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <strong className="font-medium tabular-nums">
                        {seats(session)}
                        {session.capacity ? " seats" : ""}
                      </strong>
                      {state === "ended" ? (
                        <span>
                          {session.guests.filter((g) => g.attended).length}{" "}
                          attended ·{" "}
                          {
                            session.guests.filter((g) => g.attended === undefined)
                              .length
                          }{" "}
                          unmarked
                        </span>
                      ) : (
                        session.capacity > 0 &&
                        state !== "cancelled" &&
                        state !== "postponed" && (
                          <span className={small}>
                            Registration cutoff ·{" "}
                            {when(session.registrationClosesAt)}
                          </span>
                        )
                      )}
                    </div>
                    <Capacity session={session} />
                  </div>
                  <div
                    role="group"
                    aria-label="Workshop views"
                    className="mb-5 flex flex-wrap gap-x-1 border-b border-(--ed-border)"
                  >
                    {(["Guests", "Settings", "Delivery"] as const).map((item) => (
                      <button
                        key={item}
                        aria-pressed={tab === item}
                        className={`border-b-2 px-2 py-2.5 text-sm hover:bg-(--ed-sunk) ${item === tab ? "border-(--ed-text) font-semibold" : "border-transparent text-(--ed-text-2)"}`}
                        onClick={() => select(session.sessionId, item)}
                      >
                        {item === "Settings" && state === "ended"
                          ? "Replay"
                          : item}
                        {item === "Delivery" && jobs.length > 0
                          ? ` (${jobs.length})`
                          : ""}
                      </button>
                    ))}
                  </div>
                  <div
                    key={`${session.sessionId}-${session.revision}-${generation}`}
                  >
                    {tab === "Guests" && (
                      <GuestRoster
                        session={session}
                        review={change}
                        asOf={data.asOf}
                        beehiivReady={data.beehiivReady}
                        check={() =>
                          perform(
                            () => refresh(session.sessionId),
                            "Beehiiv check requested. Use Refresh data to see the latest results.",
                          )
                        }
                      />
                    )}
                    {tab === "Settings" && (
                      <WorkshopSettings
                        session={session}
                        review={change}
                        asOf={data.asOf}
                        bookingReady={data.bookingReady}
                      />
                    )}
                    {tab === "Delivery" && (
                      <DeliveryFailures jobs={jobs} review={change} />
                    )}
                  </div>
                </Card>
              </fieldset>
            ) : (
              <p>No workshop dates are configured.</p>
            )}
          </section>
        </div>
      </main>
      <Dialog
        open={Boolean(confirmation)}
        onOpenChange={(open) => {
          if (!pending && !open) review(undefined);
        }}
      >
        {confirmation && session && (
          <DialogContent
            data-ph-no-capture
            data-private
            className={`${editorial.theme} max-h-[90dvh] overflow-auto`}
            showCloseButton={false}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              activeButton.current?.focus();
            }}
          >
            <DialogTitle>{confirmation.title}</DialogTitle>
            <DialogDescription className="[overflow-wrap:anywhere]">
              <span className="mb-2 block font-medium text-(--ed-text)">
                {session.title} · {when(session.startsAt)} London time
              </span>
              {confirmation.detail}
            </DialogDescription>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                className={secondary}
                disabled={pending}
                onClick={() => review(undefined)}
              >
                Go back
              </button>
              <button
                disabled={pending}
                className={
                  confirmation.destructive
                    ? button +
                      " bg-(--ed-danger) text-white hover:bg-(--ed-danger-hover)"
                    : primary
                }
                onClick={() =>
                  perform(
                    () => manage(confirmation.command),
                    "Workshop updated.",
                  )
                }
              >
                {pending ? "Saving…" : confirmation.action}
              </button>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
