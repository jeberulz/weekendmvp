import { useState, type FormEvent } from "react";
import { workshopState, type WorkshopData } from "@/lib/live/workshop-admin";
import {
  danger,
  input,
  label,
  primary,
  secondary,
  small,
  when,
  type Operator,
} from "./controls";

function utc(value: number) {
  return new Date(value).toISOString().slice(0, 16);
}

function isPrivateLink(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function WorkshopSettings({
  session,
  review,
  asOf,
  bookingReady,
}: Operator & Pick<WorkshopData, "asOf" | "bookingReady">) {
  const [error, setError] = useState("");
  const [start, setStart] = useState(utc(session.startsAt));
  const [cutoff, setCutoff] = useState(utc(session.registrationClosesAt));
  const state = workshopState(session, asOf);
  const unconfigured = state === "unconfigured";
  const canAnnounce = session.guests.length === 0 && session.startsAt > asOf;
  const initialStatus =
    canAnnounce && (unconfigured || state === "announced")
      ? "announced"
      : bookingReady && (state === "open" || state === "full")
        ? "open"
        : "closed";
  const base = {
    kind: "configure",
    sessionId: session.sessionId,
    expectedRevision: session.revision,
  } as const;

  if (state === "cancelled")
    return <p>This workshop was cancelled and cannot be reopened.</p>;
  if (state === "ended") {
    if (session.hasReplay)
      return <p>Replay shared. Check the delivery list for failed messages.</p>;
    return (
      <form
        method="post"
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          const recording = String(
            new FormData(event.currentTarget).get("recording"),
          ).trim();
          if (!isPrivateLink(recording))
            return setError(
              "Enter an HTTPS link without embedded credentials.",
            );
          setError("");
          review({
            title: "Share the recording?",
            action: "Share replay",
            detail: `This queues a replay email for all ${session.guests.length} registrants. This link can only be submitted once.`,
            command: {
              kind: "shareReplay",
              sessionId: session.sessionId,
              recording,
            },
          });
        }}
      >
        <label className={label}>
          Private recording link
          <input
            name="recording"
            className={input}
            required
            type="password"
            maxLength={2048}
            autoComplete="new-password"
            placeholder="https://"
          />
        </label>
        {error && (
          <p className="text-(--ed-danger)" role="alert">
            {error}
          </p>
        )}
        <button className={primary} disabled={!session.guests.length}>
          Share replay
        </button>
      </form>
    );
  }

  function configure(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const status = form.get("status");
    if (status !== "announced" && status !== "open" && status !== "closed")
      return setError("Choose a registration status.");
    const capacity = Number(form.get("capacity"));
    const room = String(form.get("room")).trim();
    const startsAt = Date.parse(start + "Z");
    const registrationClosesAt = Date.parse(cutoff + "Z");
    if ((room || unconfigured) && !isPrivateLink(room))
      return setError(
        "Enter a private HTTPS room link without embedded credentials.",
      );
    if (
      !Number.isFinite(startsAt) ||
      !Number.isFinite(registrationClosesAt) ||
      registrationClosesAt > startsAt + 3_600_000
    )
      return setError(
        "Registration must close by the end of the one-hour workshop.",
      );
    if (startsAt !== session.startsAt && startsAt <= asOf)
      return setError("Choose a future start time.");
    if (status === "announced" && startsAt <= asOf)
      return setError("Choose a future start time for an announcement.");
    if (status === "open" && (!bookingReady || registrationClosesAt <= asOf))
      return setError(
        "Opening registration requires a working booking service and a future cutoff.",
      );
    setError("");
    const contact =
      session.guests.length &&
      (room || startsAt !== session.startsAt || session.status === "postponed");
    review({
      command: {
        ...base,
        status,
        capacity,
        startsAt,
        registrationClosesAt,
        ...(room ? { room } : {}),
      },
      title:
        status === "open"
          ? "Open registration with these settings?"
          : status === "announced"
            ? "Show this date as “Registration opens soon”?"
            : "Hide this date and close registration?",
      detail: `Starts ${when(startsAt)} London time. Capacity ${capacity}. Registration cutoff ${when(registrationClosesAt)} London time. ${contact ? "Existing guests will receive updated joining details." : "Existing bookings are kept."}`,
      action:
        status === "open"
          ? "Save and open"
          : status === "announced"
            ? "Save announcement"
            : "Save closed",
    });
  }

  return (
    <div className="space-y-6">
      <form method="post" className="space-y-4" onSubmit={configure}>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={label}>
            Registration
            <select
              name="status"
              className={input}
              defaultValue={initialStatus}
            >
              {canAnnounce && (
                <option value="announced">Registration opens soon</option>
              )}
              <option value="closed">Closed (hidden)</option>
              <option value="open" disabled={!bookingReady}>
                Open
              </option>
            </select>
          </label>
          <label className={label}>
            Seat limit (up to 150)
            <input
              className={input}
              name="capacity"
              required
              type="number"
              step={1}
              min={Math.max(1, session.guests.length)}
              max={150}
              defaultValue={session.capacity || ""}
            />
          </label>
          <label className={label}>
            Start time (UTC)
            <input
              className={input}
              type="datetime-local"
              required
              value={start}
              onChange={(event) => {
                const value = event.currentTarget.value;
                setStart(value);
                const nextStart = Date.parse(value + "Z");
                if (Number.isFinite(nextStart)) {
                  const offset =
                    Date.parse(cutoff + "Z") - Date.parse(start + "Z");
                  const nextCutoff =
                    nextStart +
                    (Number.isFinite(offset)
                      ? offset
                      : session.registrationClosesAt - session.startsAt);
                  if (Number.isFinite(new Date(nextCutoff).valueOf()))
                    setCutoff(utc(nextCutoff));
                }
              }}
            />
          </label>
          <label className={label}>
            Registration closes (UTC)
            <input
              className={input}
              type="datetime-local"
              required
              value={cutoff}
              onChange={(event) => setCutoff(event.currentTarget.value)}
            />
          </label>
        </div>
        <p className={small}>
          Workshops last one hour. Changing the start moves the cutoff by the
          same interval. Review both times before saving.
        </p>
        <label className={label}>
          Private room link{" "}
          {unconfigured
            ? "(required)"
            : "(leave blank to keep the current link)"}
          <input
            name="room"
            className={input}
            required={unconfigured}
            type="password"
            maxLength={2048}
            autoComplete="new-password"
            placeholder="https://"
          />
        </label>
        {error && (
          <p className="text-sm text-(--ed-danger)" role="alert">
            {error}
          </p>
        )}
        <button className={primary}>Review settings</button>
      </form>
      {!unconfigured && (
        <div className="flex flex-wrap gap-2 border-t border-(--ed-border) pt-4">
          {(state === "open" || state === "full") && (
            <button
              className={secondary}
              onClick={() =>
                review({
                  command: { ...base, status: "closed" },
                  title: "Close registration?",
                  detail:
                    "Stops new signups. All existing registrations stay in place.",
                  action: "Close registration",
                })
              }
            >
              Close registration
            </button>
          )}
          {state !== "postponed" && (
            <button
              className={secondary}
              onClick={() =>
                review({
                  command: { ...base, status: "postponed" },
                  title: "Postpone this workshop?",
                  detail:
                    "Pauses signups and notifies all existing guests. Set a new date to resume.",
                  action: "Postpone workshop",
                })
              }
            >
              Postpone
            </button>
          )}
          <button
            className={danger}
            onClick={() =>
              review({
                command: { ...base, status: "cancelled" },
                title: "Cancel this entire workshop?",
                detail: `All ${session.guests.length} guests will be notified. A cancelled workshop cannot be reopened.`,
                action: "Cancel workshop",
                destructive: true,
              })
            }
          >
            Cancel workshop
          </button>
        </div>
      )}
    </div>
  );
}

export function DeliveryFailures({
  jobs,
  review,
}: {
  jobs: WorkshopData["failed"];
  review: Operator["review"];
}) {
  if (!jobs.length) return <p>No failed deliveries for this date.</p>;
  return (
    <ul className="divide-y divide-(--ed-border)">
      {jobs.map((job) => (
        <li
          className="flex flex-wrap items-center justify-between gap-3 py-3"
          key={job.jobId}
        >
          <div>
            <p className="font-medium capitalize">
              {job.kind.replaceAll("-", " ")}
            </p>
            <p className={small}>
              Due {when(job.dueAt)} · {job.attempts} attempts
            </p>
          </div>
          <button
            className={secondary}
            onClick={() =>
              review({
                title: "Retry this delivery?",
                detail: `Queues another attempt for the ${job.kind} job due ${when(job.dueAt)}. This may send an email.`,
                action: "Retry delivery",
                command: { kind: "retry", jobId: job.jobId },
              })
            }
          >
            Retry delivery
          </button>
        </li>
      ))}
    </ul>
  );
}
