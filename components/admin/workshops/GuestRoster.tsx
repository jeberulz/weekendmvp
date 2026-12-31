import { useState } from "react";
import { RefreshCw } from "lucide-react";
import {
  workshopState,
  type AdminGuest,
  type WorkshopData,
} from "@/lib/live/workshop-admin";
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

function failed(guest: AdminGuest) {
  return (guest.beehiivFailedAt ?? 0) > (guest.beehiivCheckedAt ?? 0);
}

function subscription(guest: AdminGuest) {
  if (!guest.marketing) return "No request";
  switch (guest.beehiivStatus) {
    case "active":
      return guest.beehiivCreated ? "Active · new" : "Active";
    case "inactive":
      return "Inactive";
    case "pending":
      return "Pending";
    case "missing":
      return "Not found";
    default:
      return "Not checked";
  }
}

function matches(guest: AdminGuest, filter: string) {
  switch (filter) {
    case "all":
      return true;
    case "opted":
      return guest.marketing;
    case "declined":
      return !guest.marketing;
    case "new":
      return (
        guest.marketing &&
        guest.beehiivCreated &&
        guest.beehiivStatus === "active"
      );
    case "failed":
      return guest.marketing && failed(guest);
    case "unchecked":
      return guest.marketing && !guest.beehiivStatus;
    default:
      return guest.marketing && guest.beehiivStatus === filter;
  }
}

type Props = Operator &
  Pick<WorkshopData, "asOf" | "beehiivReady"> & { check: () => void };

export function GuestRoster({
  session,
  review,
  asOf,
  beehiivReady,
  check,
}: Props) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [attendance, setAttendance] = useState("all");
  const [checked, setChecked] = useState(new Set<string>());
  const state = workshopState(session, asOf);
  const finished = state === "ended";
  const mayCancel = session.endsAt > asOf && state !== "cancelled";
  const term = search.trim().toLowerCase();
  const guests = session.guests
    .filter((guest) => {
      if (!matches(guest, filter)) return false;
      if (
        finished &&
        attendance !== "all" &&
        (guest.attended === undefined
          ? "unknown"
          : guest.attended
            ? "yes"
            : "no") !== attendance
      )
        return false;
      return (
        !term ||
        [
          guest.firstName,
          guest.email,
          guest.source,
          guest.campaign,
          guest.placement,
          guest.emailTouch,
        ].some((value) => value?.toLowerCase().includes(term))
      );
    })
    .sort((a, b) => b.confirmedAt - a.confirmedAt);
  const selected = guests.filter((guest) => checked.has(guest.registrationId));
  const optedIn = session.guests.filter((guest) => guest.marketing).length;

  function updateFilter(setter: (value: string) => void, value: string) {
    setChecked(new Set());
    setter(value);
  }

  function mark(attended: boolean) {
    const entries = selected
      .filter((guest) => guest.attended !== attended)
      .map(({ registrationId }) => ({ registrationId, attended }));
    review({
      title: `Mark ${entries.length} ${entries.length === 1 ? "person" : "people"} as ${attended ? "attended" : "absent"}?`,
      detail:
        "Only selected guests with a changed status are updated. This can trigger follow-up for people who requested it.",
      action: "Save attendance",
      command: { kind: "attendance", sessionId: session.sessionId, entries },
    });
  }

  if (!session.guests.length)
    return (
      <p className="py-4 text-sm text-(--ed-text-2)">
        No registrations for this date yet.
      </p>
    );
  return (
    <section aria-label="Guest list" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">
            {optedIn} newsletter {optedIn === 1 ? "request" : "requests"}
          </p>
          <p className={small}>
            Check existing subscriptions for this date. No enrollments or
            emails.
          </p>
        </div>
        <button
          className={secondary}
          disabled={!beehiivReady || !optedIn}
          onClick={check}
        >
          <RefreshCw size={15} aria-hidden />
          Check Beehiiv
        </button>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className={label + " flex-1 basis-52"}>
          Find a guest
          <input
            className={input}
            type="search"
            autoComplete="off"
            placeholder="Name, email or source"
            value={search}
            onChange={(event) => updateFilter(setSearch, event.target.value)}
          />
        </label>
        <label className={label + " grow"}>
          Beehiiv
          <select
            className={input}
            value={filter}
            onChange={(event) => updateFilter(setFilter, event.target.value)}
          >
            <option value="all">All guests</option>
            <option value="opted">Requested newsletter</option>
            <option value="declined">No request</option>
            <option value="active">Active</option>
            <option value="new">New and active</option>
            <option value="pending">Pending</option>
            <option value="inactive">Inactive</option>
            <option value="missing">Not found</option>
            <option value="unchecked">Not checked</option>
            <option value="failed">Check failed</option>
          </select>
        </label>
        {finished && (
          <label className={label + " grow"}>
            Attendance
            <select
              className={input}
              value={attendance}
              onChange={(event) =>
                updateFilter(setAttendance, event.target.value)
              }
            >
              <option value="all">All statuses</option>
              <option value="unknown">Unmarked</option>
              <option value="yes">Attended</option>
              <option value="no">Absent</option>
            </select>
          </label>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p aria-live="polite" className={small}>
          Showing {guests.length} of {session.guests.length} guests
        </p>
        {(search || attendance !== "all" || filter !== "all") && (
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setFilter("all");
              setAttendance("all");
              setChecked(new Set());
            }}
            className="min-h-10 text-sm font-medium underline underline-offset-4"
          >
            Reset filters
          </button>
        )}
      </div>
      {finished && guests.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-md bg-(--ed-sunk) p-3">
          <label className="mr-auto flex min-h-10 items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              className="size-4"
              checked={selected.length === guests.length}
              onChange={(event) =>
                setChecked(
                  new Set(
                    event.target.checked
                      ? guests.map((row) => row.registrationId)
                      : [],
                  ),
                )
              }
            />
            Select shown ({selected.length})
          </label>
          <button
            className={secondary}
            disabled={!selected.some((row) => row.attended !== false)}
            onClick={() => mark(false)}
          >
            Mark absent
          </button>
          <button
            className={primary}
            disabled={!selected.some((row) => row.attended !== true)}
            onClick={() => mark(true)}
          >
            Mark attended
          </button>
        </div>
      )}
      {!guests.length && <p>No guests match these filters.</p>}
      <ul className="divide-y divide-(--ed-border) border-t border-(--ed-border)">
        {guests.map((guest) => (
          <li
            key={guest.registrationId}
            className="flex items-start gap-3 py-4 text-sm"
          >
            {finished && (
              <input
                type="checkbox"
                className="mt-1 size-4 shrink-0"
                aria-label={`Select ${guest.email}`}
                checked={checked.has(guest.registrationId)}
                onChange={(event) => {
                  const next = new Set(checked);
                  if (event.target.checked) next.add(guest.registrationId);
                  else next.delete(guest.registrationId);
                  setChecked(next);
                }}
              />
            )}
            <div className="grid min-w-0 flex-1 gap-3 [overflow-wrap:anywhere] sm:grid-cols-[1.45fr_1fr_auto]">
              <div>
                {guest.firstName && <strong>{guest.firstName}</strong>}
                <p className="font-medium">{guest.email}</p>
                <p className={small}>Booked {when(guest.confirmedAt)}</p>
                <details className={small}>
                  <summary className="cursor-pointer">
                    Source · {guest.source || "Unattributed"}
                  </summary>
                  <p>Campaign · {guest.campaign || "—"}</p>
                  <p>Placement · {guest.placement || "—"}</p>
                  <p>Email · {guest.emailTouch || "—"}</p>
                </details>
              </div>
              <div>
                <p className="font-medium">{subscription(guest)}</p>
                {guest.marketing && (
                  <p className={small}>
                    Requested newsletter
                    {guest.beehiivCheckedAt && (
                      <>
                        <br />
                        Checked {when(guest.beehiivCheckedAt)}
                      </>
                    )}
                  </p>
                )}
                {guest.marketing && failed(guest) && (
                  <p className="text-xs text-(--ed-danger)">
                    Check failed {when(guest.beehiivFailedAt!)}
                  </p>
                )}
              </div>
              <div>
                {finished && (
                  <p className="text-sm font-medium">
                    {guest.attended === undefined
                      ? "Unmarked"
                      : guest.attended
                        ? "Attended"
                        : "Absent"}
                  </p>
                )}
                {mayCancel && (
                  <button
                    className={danger}
                    aria-label={`Cancel seat for ${guest.email}`}
                    onClick={() =>
                      review({
                        command: {
                          kind: "cancelRegistration",
                          registrationId: guest.registrationId,
                        },
                        title: "Cancel this seat?",
                        detail: `Remove ${guest.email} from this workshop only. ${state === "postponed" ? "This date is postponed." : "The guest will receive a cancellation email."}`,
                        action: "Cancel seat",
                        destructive: true,
                      })
                    }
                  >
                    Cancel seat
                  </button>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
