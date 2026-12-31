// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { measureWorkshop, workshopVisit } from "@/lib/live/workshop-visit";
import { captureWorkshopAttribution } from "@/lib/live/workshop-attrib";

afterEach(() => {
  captureWorkshopAttribution(false, () => false);
  document.cookie = "analytics_consent=;Max-Age=0;path=/";
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
test("a consented email entry survives calendar navigation and forgets linkage on withdrawal", () => {
  vi.useFakeTimers();
  const fetch = vi.fn().mockResolvedValue({});
  vi.stubGlobal("fetch", fetch);
  history.replaceState(
    {},
    "",
    "/live?utm_medium=email&utm_source=beehiiv&utm_campaign=launch&gclid=private",
  );
  measureWorkshop(true, false);
  document.cookie = "analytics_consent=true;path=/";
  measureWorkshop(false, false);
  expect(fetch).not.toHaveBeenCalled();
  measureWorkshop(true, false);
  history.replaceState({}, "", "/live/2027-01-16-claude-projects");
  measureWorkshop(true, true);
  const [first, second] = fetch.mock.calls.map(([, init]) =>
    JSON.parse(init.body),
  );
  expect(first.visit).toMatchObject({
    campaign: "launch",
    source: "beehiiv",
    landing: "/live",
    emailLink: true,
  });
  expect(second).toEqual({ ...first, started: true });
  expect(JSON.stringify(first)).not.toContain("private");
  history.replaceState(
    {},
    "",
    "/live/2027-01-16-claude-projects?utm_source=luma",
  );
  expect(workshopVisit(true)).toMatchObject({
    visitor: first.visit.visitor,
    source: "luma",
    emailLink: false,
    landing: location.pathname,
  });
  vi.advanceTimersByTime(15 * 86_400_000);
  const next = workshopVisit(true);
  expect(next?.visitor).not.toEqual(first.visit.visitor);
  captureWorkshopAttribution(false, () => false);
  expect(localStorage.getItem("wmvp:workshop-visitor")).toBeNull();
  expect(sessionStorage.getItem("wmvp:workshop-landing")).toBeNull();
});
