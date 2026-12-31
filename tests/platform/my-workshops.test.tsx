// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { MyWorkshops } from "@/app/(workshops)/live/my-workshops/MyWorkshops";
import { Q1_SESSIONS } from "@/lib/live/q1";
import type { GuestDate } from "@/lib/live/guest";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
function setup() {
  const dates: GuestDate[] = Q1_SESSIONS.slice(0, 5).map((item, i) => ({
    sessionId: item.id,
    startsAt: Date.parse(item.startsAt),
    endsAt: Date.parse(item.endsAt),
    revision: 1,
    version: 0,
    state: i === 3 ? "available" : "booked",
    replay: i === 0,
    attended: i === 0 || undefined,
  }));
  const now = dates[1].startsAt - 8 * 60_000;
  const send = vi.fn(async (_url: string, init: RequestInit) => {
    const { kind, sessionId } = JSON.parse(String(init.body));
    if (kind === "book" || kind === "cancel")
      dates.find((d) => d.sessionId === sessionId)!.state =
        kind === "book" ? "booked" : "available";
    return Response.json({
      view: "demo",
      preview: true,
      schedule: { email: "sam@example.com", firstName: "Sam", now, dates },
    });
  });
  vi.stubGlobal("fetch", send);
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
    };
  }
  render(<MyWorkshops />);
  return send;
}
const click = (name: RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const modalClick = (name: RegExp) =>
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name }));
test("keeps prep notes in the current session, offers safe calendar exports and separates past dates", async () => {
  const send = setup();
  await screen.findByText("Starts in 8 min");
  click(/Prep & worksheet/);
  const first = screen.getAllByRole("textbox")[0];
  fireEvent.change(first, { target: { value: "private worksheet" } });
  expect(screen.getByText("Save notes").getAttribute("href")).toContain("private%20worksheet");
  modalClick(/Close/);
  click(/Add to calendar/);
  expect(screen.getByText(/Apple Calendar/).getAttribute("href")).toMatch(/^data:text\/calendar/);
  modalClick(/Close/);
  click(/Past/);
  expect(screen.getByText("Watch replay")).toBeTruthy();
  expect(screen.queryByText("Join workshop")).toBeNull();
  click(/Upcoming/);
  click(/Prep & worksheet/);
  expect(screen.getByDisplayValue("private worksheet")).toBeTruthy();
  expect(JSON.stringify(send.mock.calls)).not.toContain("private worksheet");
});
test("confirms one cancellation, promotes the next date and books it again without sending an identity", async () => {
  const send = setup();
  await screen.findByText("Starts in 8 min");
  click(/Manage booking/);
  modalClick(/Cancel this booking/);
  modalClick(/Keep my seat/);
  expect(send).toHaveBeenCalledTimes(1);
  click(/Manage booking/);
  modalClick(/Cancel this booking/);
  modalClick(/Cancel booking/);
  await screen.findByText(/23 January cancelled/);
  expect(screen.queryByText("Join workshop")).toBeNull();
  expect(screen.getByText(/booked for 2 Saturdays/)).toBeTruthy();
  click(/Browse workshops/);
  modalClick(/Claude Projects vs Claude Code/);
  modalClick(/Book free seat/);
  await screen.findByText(/23 January booked/);
  expect(screen.getByText("Starts in 8 min")).toBeTruthy();
  expect(JSON.parse(String(send.mock.calls.at(-1)?.[1].body))).toEqual({
    kind: "book",
    sessionId: Q1_SESSIONS[1].id,
    revision: 1,
    version: 0,
    view: "demo",
  });
});
