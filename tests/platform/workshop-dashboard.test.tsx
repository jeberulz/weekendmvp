// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { test, afterEach, expect, vi } from "vitest";
import { WorkshopDashboard } from "@/components/admin/workshops/WorkshopDashboard";
import type {
  AdminGuest,
  AdminWorkshop,
  WorkshopData,
} from "@/lib/live/workshop-admin";

const reload = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: reload }) }));
afterEach(() => {
  cleanup();
  reload.mockClear();
});

const now = Date.parse("2027-01-17T00:00:00Z");
function guest(name: string, marketing: boolean): AdminGuest {
  return {
    registrationId: (name + "-registration") as AdminGuest["registrationId"],
    firstName: name,
    email: name.toLowerCase() + "@example.com",
    marketing,
    confirmedAt: now - 3 * 86_400_000,
    ...(marketing && {
      source: "partner-post",
      beehiivCheckedAt: now,
      beehiivStatus: "active" as const,
    }),
  };
}
function workshop(day: number): AdminWorkshop {
  const startsAt = Date.UTC(2027, 0, day, 15);
  return {
    startsAt,
    endsAt: startsAt + 3_600_000,
    registrationClosesAt: startsAt,
    status: "open",
    capacity: 50,
    sessionId: `workshop-${day}`,
    theme: "builder-choice",
    title: `Build on January ${day}`,
    revision: 3,
    hasReplay: false,
    guests: [guest("Dana", true), guest("Jill", false)],
  };
}

function dashboard() {
  const data: WorkshopData = {
    asOf: now,
    beehiivReady: true,
    bookingReady: true,
    sessions: [workshop(16), workshop(23)],
    failed: [],
  };
  const manage = vi.fn().mockResolvedValue({ ok: true });
  const refresh = vi.fn().mockResolvedValue({ ok: true });
  render(<WorkshopDashboard data={data} manage={manage} refresh={refresh} />);
  return { manage, refresh };
}

function button(name: string | RegExp) {
  return screen.getByRole("button", { name });
}
function confirm(label: string) {
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", { name: label }),
  );
}

test("guest search and newsletter status stay local. Cancelling one seat needs explicit approval", async () => {
  const { manage } = dashboard();
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "partner-post" },
  });
  expect(screen.queryByText("jill@example.com")).toBeNull();
  expect(screen.getByText("dana@example.com")).toBeTruthy();
  expect(location.search).toBe("");
  fireEvent.click(button("Reset filters"));
  fireEvent.change(screen.getByLabelText("Beehiiv"), {
    target: { value: "declined" },
  });
  expect(screen.queryByText("dana@example.com")).toBeNull();
  fireEvent.click(button("Cancel seat for jill@example.com"));
  expect(manage).not.toHaveBeenCalled();
  confirm("Go back");
  expect(manage).not.toHaveBeenCalled();
  fireEvent.click(button("Cancel seat for jill@example.com"));
  confirm("Cancel seat");
  await waitFor(() => expect(reload).toHaveBeenCalled());
  expect(manage).toHaveBeenCalledExactlyOnceWith({
    kind: "cancelRegistration",
    registrationId: "Jill-registration",
  });
});

test("changing the workshop resets search and attendance applies only to shown guests on that date", async () => {
  const { manage } = dashboard();
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "Dana" },
  });
  fireEvent.change(screen.getByLabelText("Workshop date"), {
    target: { value: "workshop-16" },
  });
  expect(screen.getByText("jill@example.com")).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Cancel seat/ })).toBeNull();
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "Jill" },
  });
  fireEvent.click(screen.getByLabelText(/Select shown/));
  fireEvent.click(button("Mark attended"));
  expect(manage).not.toHaveBeenCalled();
  confirm("Save attendance");
  await waitFor(() =>
    expect(manage).toHaveBeenCalledExactlyOnceWith({
      kind: "attendance",
      sessionId: "workshop-16",
      entries: [{ registrationId: "Jill-registration", attended: true }],
    }),
  );
});

test("a session cancellation has a separate confirmation and sends the expected revision", async () => {
  const { manage } = dashboard();
  fireEvent.click(button("Settings"));
  fireEvent.click(button("Cancel workshop"));
  expect(screen.getByRole("dialog").textContent).toContain(
    "cannot be reopened",
  );
  expect(manage).not.toHaveBeenCalled();
  confirm("Cancel workshop");
  await waitFor(() =>
    expect(manage).toHaveBeenCalledExactlyOnceWith({
      kind: "configure",
      sessionId: "workshop-23",
      status: "cancelled",
      expectedRevision: 3,
    }),
  );
});

test("Beehiiv refresh is separate from saving changes or reloading the dashboard", async () => {
  const { manage, refresh } = dashboard();
  fireEvent.click(button("Check Beehiiv"));
  await waitFor(() => expect(reload).toHaveBeenCalled());
  expect(refresh).toHaveBeenCalledExactlyOnceWith("workshop-23");
  fireEvent.click(button("Refresh data"));
  await waitFor(() => expect(reload).toHaveBeenCalledTimes(2));
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(manage).not.toHaveBeenCalled();
});

test("editing the date preserves the chosen cutoff interval, keeps links private and reviews the new time", async () => {
  const { manage } = dashboard();
  fireEvent.click(button("Settings"));
  const room = screen.getByLabelText(/Private room link/);
  fireEvent.change(room, { target: { value: "http://example.com/room" } });
  fireEvent.click(button("Review settings"));
  expect(screen.getByRole("alert").textContent).toContain("HTTPS");
  fireEvent.change(room, { target: { value: "https://example.com/meeting" } });
  fireEvent.change(screen.getByLabelText("Registration closes (UTC)"), {
    target: { value: "2027-01-23T14:30" },
  });
  fireEvent.change(screen.getByLabelText("Start time (UTC)"), {
    target: { value: "2027-01-30T15:00" },
  });
  fireEvent.click(button("Review settings"));
  expect(screen.getByRole("dialog").textContent).not.toContain("example.com");
  expect(manage).not.toHaveBeenCalled();
  confirm("Save and open");
  await waitFor(() =>
    expect(manage).toHaveBeenCalledExactlyOnceWith({
      kind: "configure",
      sessionId: "workshop-23",
      expectedRevision: 3,
      startsAt: Date.parse("2027-01-30T15:00:00Z"),
      registrationClosesAt: Date.parse("2027-01-30T14:30:00Z"),
      room: "https://example.com/meeting",
      capacity: 50,
      status: "open",
    }),
  );
});
