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
import { registrationReport, reportDays } from "@/lib/live/workshop-analytics";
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

test("free Luma links, CSV replacement and removal stay separate from booking and newsletter actions", async () => {
  const luma = vi.fn().mockResolvedValue({ ok: true });
  const manage = vi.fn();
  const refresh = vi.fn();
  const data: WorkshopData = {
    asOf: now, bookingReady: true, beehiivReady: true, failed: [], sessions: [workshop(16)],
    luma: {
      canMatch: true, updatedAt: now,
      people: 4, overlap: 1, combined: 5,
      events: [{
        slug: "workshop", title: "Workshop on Luma", startsAt: now, updatedAt: now,
        approved: 4, overlap: 1, pending: 6, waitlist: 2, checkedIn: 1, joined: 3,
      }],
    },
  };
  render(<WorkshopDashboard data={data} manage={manage} refresh={refresh} luma={luma} />);
  const region = within(screen.getByRole("region", { name: "Luma acquisition" }));
  expect(region.getByText("Combined reach").nextSibling?.textContent).toBe("5");
  expect(region.getByText("Luma only").nextSibling?.textContent).toBe("3");
  expect(region.getByText("Both channels").nextSibling?.textContent).toBe("1");
  fireEvent.click(region.getByText("Event breakdown (1)"));
  expect(region.getByText("Join clicks").nextSibling?.textContent).toBe("3");
  expect(region.getByText("Check-ins").nextSibling?.textContent).toBe("1");
  const destination = region.getByLabelText("Link destination");
  fireEvent.change(destination, { target: { value: "builder-choice" } });
  expect((region.getByLabelText("Website link for Luma") as HTMLInputElement).value)
    .toContain("/live?theme=builder-choice&utm_source=luma&utm_medium=referral");
  fireEvent.click(button("Update guest list for Workshop on Luma"));
  expect((region.getByLabelText("Event name") as HTMLInputElement).value).toBe("Workshop on Luma");
  expect((region.getByLabelText("Event date") as HTMLInputElement).value).toBe("2027-01-17");
  expect((region.getByLabelText("Luma event link") as HTMLInputElement).value).toBe("https://luma.com/workshop");
  expect(luma).not.toHaveBeenCalled();
  fireEvent.click(button("Remove import for Workshop on Luma"));
  expect(luma).not.toHaveBeenCalled();
  fireEvent.click(button("Remove import"));
  await waitFor(() => expect(reload).toHaveBeenCalled());
  expect(luma).toHaveBeenCalledExactlyOnceWith({ kind: "remove", slug: "workshop" });
  expect(manage).not.toHaveBeenCalled();
  expect(refresh).not.toHaveBeenCalled();
});

test("booking setup identifies the missing systems and only shows a warning when action is needed", () => {
  const data: WorkshopData = {
    asOf: now, bookingReady: false, beehiivReady: true, failed: [],
    sessions: [{ ...workshop(23), status: "unconfigured" }],
    bookingSetup: { signingKey: false, deliveryKey: false, sender: false, enabled: false },
    websiteConnection: "missing",
  };
  const props = { manage: vi.fn(), refresh: vi.fn() };
  const ui = render(<WorkshopDashboard data={data} {...props} />);
  const region = screen.getByRole("region", { name: "Website booking setup" });
  expect(region.textContent).toContain("3 setup steps remaining");
  expect(region.textContent).toContain("Vercel and Convex");
  expect(region.textContent).toContain("LIVE_RESEND_API_KEY");
  expect(region.textContent).toContain("LIVE_RESEND_FROM");
  expect(region.textContent).toContain("LIVE_REGISTRATION_ENABLED");
  expect(screen.queryByText(/Online registration is unavailable/)).toBeNull();
  const configured: WorkshopData = {
    ...data, websiteConnection: "unverified",
    bookingSetup: { signingKey: true, deliveryKey: true, sender: true, enabled: true },
  };
  ui.rerender(<WorkshopDashboard data={configured} {...props} />);
  expect(region.textContent).toContain("1 setup step remaining");
  expect(region.textContent).toContain("couldn’t verify the connection");
  expect(region.textContent).not.toContain("LIVE_RESEND_API_KEY");
  ui.rerender(<WorkshopDashboard data={{ ...configured, bookingReady: true, websiteConnection: "connected" }} {...props} />);
  expect(screen.getByText("Website booking is set up")).toBeTruthy();
  ui.rerender(<WorkshopDashboard data={{ ...configured, bookingReady: true, websiteConnection: "connected", sessions: [workshop(23)] }} {...props} />);
  expect(screen.queryByText("Website booking is set up")).toBeNull();
});

test("first room setup defaults to an announcement without opening the date", async () => {
  const session = { ...workshop(23), status: "unconfigured" as const, guests: [], revision: 0, capacity: 0 };
  const data = { asOf: now, bookingReady: false, beehiivReady: true, sessions: [session], failed: [] };
  const manage = vi.fn().mockResolvedValue({ ok: true });
  render(<WorkshopDashboard data={data} manage={manage} refresh={vi.fn()} />);
  const status = screen.getByLabelText("Registration") as HTMLSelectElement;
  expect(status.value).toBe("announced");
  expect(status.querySelector('option[value="open"]')?.hasAttribute("disabled")).toBe(true);
  const room = "https://example.test/guest";
  fireEvent.change(screen.getByLabelText(/Private room link/), { target: { value: room } });
  fireEvent.change(screen.getByLabelText(/Seat limit/), { target: { value: "32" } });
  fireEvent.click(button("Review settings"));
  expect(screen.getByRole("dialog").textContent).not.toContain(room);
  confirm("Save announcement");
  await waitFor(() => expect(manage).toHaveBeenCalledWith(expect.objectContaining({
    status: "announced", room, capacity: 32, expectedRevision: 0,
  })));
});

test("analytics separates browsers, people and seats, filters links and keeps all dates in capacity", () => {
  const sessions = [16, 23, 30, 37, 44].map(workshop);
  const [first, second] = sessions;
  first.guests[0].attended = true;
  first.guests[0].beehiivCreated = true;
  second.guests[0].registrationId = "extra" as AdminGuest["registrationId"];
  for (const session of sessions.slice(2)) session.guests = [];
  second.guests.pop();
  const visit = {
    day: "2027-01-14",
    browser: "one",
    source: "beehiiv",
    campaign: "launch",
    emailLink: true,
    started: true,
    landing: "/live",
  };
  const analytics = registrationReport(sessions, now, [
    { ...visit, seats: ["Dana-registration", "extra"] },
    {
      ...visit,
      browser: "two",
      started: false,
      landing: "/live/" + second.sessionId,
    },
    { ...visit, day: "2027-01-05" },
  ]);
  expect(analytics[0].totals).toEqual({
    visitors: 2,
    starts: 1,
    booked: 1,
    tracked: 1,
    people: 2,
    seats: 3,
    subscribers: 1,
  });
  expect(analytics[2].totals).toMatchObject({
    visitors: 1,
    booked: 0,
    people: 0,
  });
  expect(reportDays(Date.parse("2027-03-28T23:30:00Z")).slice(-2)).toEqual([
    "2027-03-28",
    "2027-03-29",
  ]);
  const data = {
    asOf: now,
    bookingReady: true,
    beehiivReady: true,
    sessions,
    analytics,
    failed: [],
  };
  const action = vi.fn();
  render(<WorkshopDashboard data={data} manage={action} refresh={action} />);
  fireEvent.click(button("Analytics"));
  fireEvent.click(button(/Conversion/));
  expect(screen.getByText("Daily conversion")).toBeTruthy();
  expect(button(/Conversion/).textContent).toContain("50.0%");
  fireEvent.click(button("How it’s counted"));
  expect(button("How it’s counted").getAttribute("aria-expanded")).toBe("true");
  fireEvent.click(button("Sources"));
  fireEvent.click(button("beehiiv"));
  fireEvent.click(button("launch"));
  expect(screen.getByText("Landing pages")).toBeTruthy();
  const links = within(
    screen.getByRole("table", { name: "Landing page results" }),
  );
  expect(links.getByText("Workshop calendar")).toBeTruthy();
  expect(links.getByText(/23 Jan · Build/)).toBeTruthy();
  fireEvent.click(button("Clear filter"));
  fireEvent.change(screen.getByLabelText("Registration period"), {
    target: { value: "2" },
  });
  expect(button(/Seats booked/).textContent).toContain("0");
  const capacity = within(
    screen.getByRole("table", { name: "Workshop capacity" }),
  );
  expect(capacity.getAllByRole("row")).toHaveLength(5);
  fireEvent.click(button(/Show all 5/));
  expect(capacity.getAllByRole("row")).toHaveLength(6);
  fireEvent.change(screen.getByLabelText("Sort workshops"), {
    target: { value: "left" },
  });
  expect(capacity.getAllByRole("row")[1].textContent).toContain("49");
  expect(screen.getByText("100% attended")).toBeTruthy();
  fireEvent.click(button("Manage"));
  expect(screen.getByRole("searchbox")).toBeTruthy();
  expect(action).not.toHaveBeenCalled();
});
