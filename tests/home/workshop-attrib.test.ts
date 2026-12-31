// @vitest-environment jsdom
import { createElement } from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import { GuideSubscribedModal } from "@/app/(marketing)/5-to-9-starter/GuideSubscribedModal";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  captureWorkshopAttribution,
  readWorkshopAttribution,
  trackWorkshopRegistration,
} from "@/lib/live/workshop-attrib";
import { lumaReferralHref, starterHref, workshopHref } from "@/lib/live/workshop-links";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(location.search),
}));

const acquisition = {
  utm_source: "google",
  utm_medium: "cpc",
  utm_campaign: "q1-2027-free-workshops",
  utm_content: "builder-choice-ad",
  utm_term: "ai app builders",
  gclid: "click_123",
};
const paid =
  "/articles/best-ai-app-builder-non-technical-founders?" +
  new URLSearchParams(acquisition);
const visit = (path: string) => history.replaceState({}, "", path);
let stop: (() => void) | undefined;
beforeEach(() => {
  visit("/live");
  window.gtag = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  stop?.();
  stop = undefined;
  vi.restoreAllMocks();
  captureWorkshopAttribution(false, () => false);
  localStorage.clear();
  sessionStorage.clear();
  delete window.gtag;
});

test("the first paid acquisition survives Starter cleanup, a later ad, internal placements and email", () => {
  visit(paid);
  stop = captureWorkshopAttribution(true, () => true);
  visit(starterHref("builder-comparison", "inline") + "&subscribed=true");
  expect(readWorkshopAttribution().placement?.utm_content).toBe("inline");
  visit("/5-to-9-starter");
  expect(readWorkshopAttribution()).toMatchObject({
    acquisition,
    placement: { utm_content: "inline" },
  });
  visit(workshopHref("starter", "starter-confirmation", "builder-choice"));
  readWorkshopAttribution();
  visit("/live?utm_source=reddit&utm_medium=cpc&rdt_cid=second");
  readWorkshopAttribution();
  visit("/live?utm_source=beehiiv&utm_medium=email&utm_content=starter-day-5");
  readWorkshopAttribution();
  visit("/live?theme=idea-to-mvp");
  expect(readWorkshopAttribution()).toEqual({
    acquisition,
    placement: {
      utm_source: "starter",
      utm_medium: "site",
      utm_campaign: "q1-2027-workshops-site",
      utm_content: "starter-confirmation",
    },
    emailTouch: {
      utm_source: "beehiiv",
      utm_medium: "email",
      utm_content: "starter-day-5",
    },
  });
  expect(window.gtag).not.toHaveBeenCalled();
  trackWorkshopRegistration(
    "2027-01-16-claude-projects",
    "claude-projects",
    Date.parse("2027-04-09T23:30:00Z"),
  );
  expect(window.gtag).toHaveBeenCalledWith(
    "event",
    "workshop_register",
    expect.objectContaining({
      workshop_session_id: "2027-01-16-claude-projects",
      theme: "claude-projects",
      session_date: "2027-04-10",
      utm_source: "google",
      utm_content: "builder-choice-ad",
      placement_source: "starter",
      email_content: "starter-day-5",
    }),
  );
  const payload = vi.mocked(window.gtag!).mock.calls[0][2];
  expect(payload).not.toHaveProperty("gclid");
  expect(payload).not.toHaveProperty("session_id");
});

test("direct and internal visits never invent acquisition, even with legacy session data", () => {
  sessionStorage.setItem(
    "wmvp-live-attrib",
    JSON.stringify({ utm_campaign: "legacy" }),
  );
  stop = captureWorkshopAttribution(true, () => true);
  expect(readWorkshopAttribution()).toEqual({});
  visit(workshopHref("bw-bolt", "hero"));
  expect(readWorkshopAttribution().acquisition).toBeUndefined();
  visit("/live");
  localStorage.setItem(
    "wmvp:first-touch",
    JSON.stringify({
      firstReferrer: "https://www.google.co.uk/search?q=sensitive",
      utmTerm: "name@example.com",
    }),
  );
  expect(readWorkshopAttribution().acquisition).toEqual({
    utm_source: "google",
    utm_medium: "organic",
  });
});

test("storage blocked or read-only still captures permitted URL tags and survives SPA navigation", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("storage blocked");
  });
  visit(paid + "&email=name@example.com");
  stop = captureWorkshopAttribution(true, () => true);
  visit(
    "/live?utm_source=starter&utm_medium=site&utm_content=name%40example.com",
  );
  expect(readWorkshopAttribution()).toEqual({
    acquisition,
    placement: { utm_source: "starter", utm_medium: "site" },
  });
});

test("declined or withdrawn consent skips collection and clicks, and removes the session copy", () => {
  visit(paid);
  stop = captureWorkshopAttribution(false, () => false);
  expect(readWorkshopAttribution()).toEqual({});
  expect(sessionStorage.length).toBe(0);
  const link = document.createElement("a");
  link.href = workshopHref("bw-cursor", "end");
  link.addEventListener("click", (event) => event.preventDefault());
  document.body.append(link);
  link.click();
  expect(window.gtag).not.toHaveBeenCalled();
  let approved = true;
  stop = captureWorkshopAttribution(true, () => approved);
  link.click();
  expect(window.gtag).toHaveBeenCalledWith("event", "workshop_cta_click", {
    placement_source: "bw-cursor",
    placement_content: "end",
  });
  expect(sessionStorage.length).toBe(1);
  approved = false;
  expect(readWorkshopAttribution()).toEqual({});
  link.click();
  trackWorkshopRegistration("2027-01-16-claude-projects", "claude-projects");
  expect(window.gtag).toHaveBeenCalledTimes(1);
  link.remove();
  stop?.();
  stop = captureWorkshopAttribution(false, () => false);
  expect(sessionStorage.length).toBe(0);
});

test("the Starter success dialog captures a same-path redirect before stripping its query", () => {
  vi.useFakeTimers();
  visit("/5-to-9-starter");
  stop = captureWorkshopAttribution(true, () => true);
  visit(
    "/5-to-9-starter?subscribed=true&utm_source=beehiiv&utm_medium=email&utm_content=welcome",
  );
  render(createElement(GuideSubscribedModal));
  act(() => {
    vi.advanceTimersByTime(100);
  });
  expect(location.search).toBe("");
  expect(readWorkshopAttribution().emailTouch?.utm_content).toBe("welcome");
  expect(
    screen
      .getByRole("link", { name: "See the next free workshop" })
      .getAttribute("href"),
  ).toBe(workshopHref("starter", "starter-confirmation"));
});

test("a blocked analytics client cannot turn a confirmed booking into a failure", () => {
  stop = captureWorkshopAttribution(true, () => true);
  window.gtag = () => {
    throw new Error("blocked");
  };
  expect(() =>
    trackWorkshopRegistration("2027-01-16-claude-projects", "claude-projects"),
  ).not.toThrow();
});

test("Luma referrals are external acquisition only with analytics consent", () => {
  const link = new URL(lumaReferralHref("builder-choice"));
  expect(link.origin).toBe("https://www.weekendmvp.app");
  expect(link.searchParams.get("theme")).toBe("builder-choice");
  visit(link.pathname + link.search);
  stop = captureWorkshopAttribution(false, () => false);
  expect(readWorkshopAttribution()).toEqual({});
  stop?.();
  stop = captureWorkshopAttribution(true, () => true);
  expect(readWorkshopAttribution()).toEqual({
    acquisition: {
      utm_source: "luma", utm_medium: "referral",
      utm_campaign: "q1-2027-workshops-luma", utm_content: "builder-choice",
    },
  });
});
