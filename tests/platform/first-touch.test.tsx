// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ConsentProvider } from "@/components/consent/ConsentProvider";
import { FIRST_TOUCH_KEY, FirstTouchCapture } from "@/components/consent/FirstTouchCapture";
import { sanitizeFirstTouch } from "@/lib/signup-attribution";

vi.mock("next/navigation", () => ({ usePathname: () => location.pathname }));
function choose(value: boolean) {
  localStorage.setItem("analytics_consent", JSON.stringify({ value, timestamp: Date.now(), memberActivity: value }));
  window.dispatchEvent(new StorageEvent("storage", { key: "analytics_consent" }));
}
beforeEach(() => { localStorage.clear(); window.history.replaceState({}, "", "/"); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const capture = <ConsentProvider><FirstTouchCapture /></ConsentProvider>;
test("late consent captures current location, retains only campaign fields and locks the first visit", () => {
  vi.spyOn(document, "referrer", "get").mockReturnValue("https://www.google.co.uk/search?q=secret#fragment");
  window.history.replaceState({}, "", "/earlier?utm_source=earlier");
  render(capture);
  expect(localStorage.getItem(FIRST_TOUCH_KEY)).toBeNull();
  act(() => choose(false));
  expect(localStorage.getItem(FIRST_TOUCH_KEY)).toBeNull();
  window.history.replaceState({}, "", "/guide?utm_source=News&utm_medium=email&utm_campaign=launch&utm_content=header&utm_term=ai+tools&userId=private&utm_email=secret#later");
  act(() => choose(true));
  const saved = JSON.parse(localStorage.getItem(FIRST_TOUCH_KEY)!);
  expect(saved).toEqual({
    firstLandingPath: "/guide", firstReferrer: "https://www.google.co.uk", firstSearchSource: "google",
    utmSource: "News", utmMedium: "email", utmCampaign: "launch", utmContent: "header", utmTerm: "ai tools",
    firstSeenAt: expect.any(Number),
  });
  cleanup();
  window.history.replaceState({}, "", "/second?utm_source=second");
  render(capture);
  expect(JSON.parse(localStorage.getItem(FIRST_TOUCH_KEY)!)).toEqual(saved);
  act(() => choose(false));
  expect(localStorage.getItem(FIRST_TOUCH_KEY)).toBeNull();
});

test("same-origin referrers and campaign values containing emails are dropped", () => {
  vi.spyOn(document, "referrer", "get").mockReturnValue(location.origin + "/internal");
  window.history.replaceState({}, "", "/preview/" + "a".repeat(64) + "?utm_term=jane%40example.com");
  choose(true);
  render(capture);
  expect(JSON.parse(localStorage.getItem(FIRST_TOUCH_KEY)!)).toEqual({ firstLandingPath: "/preview", firstSeenAt: expect.any(Number) });
});

test("captures the referrer origin and trims private dashboard paths", () => {
  vi.spyOn(document, "referrer", "get").mockReturnValue("https://example.com/reset-password/TOKEN?email=private#fragment");
  window.history.replaceState({}, "", "/dashboard/b/private-id/landing-preview");
  choose(true);
  render(capture);
  expect(JSON.parse(localStorage.getItem(FIRST_TOUCH_KEY)!)).toEqual({
    firstLandingPath: "/dashboard/b", firstReferrer: "https://example.com", firstSeenAt: expect.any(Number),
  });
});

test.each([
  ["google.com", "google"], ["www.google.co.uk", "google"], ["google.de", "google"],
  ["mail.google.com", undefined], ["docs.google.com", undefined], ["calendar.google.com", undefined],
  ["google.com.example", undefined], ["example.google.co.uk", undefined],
  ["search.yahoo.com", "yahoo"], ["search.yahoo.co.jp", "yahoo"], ["www.yahoo.com", "yahoo"], ["yahoo.com", "yahoo"],
  ["mail.yahoo.com", undefined], ["finance.yahoo.com", undefined],
  ["bing.com", "bing"], ["www.bing.com", "bing"], ["images.bing.com", undefined],
  ["duckduckgo.com", "duckduckgo"], ["www.ecosia.org", "ecosia"], ["www.baidu.com", "baidu"], ["yandex.ru", "yandex"],
  ["spreadprivacy.duckduckgo.com", undefined], ["blog.ecosia.org", undefined],
  ["map.baidu.com", undefined], ["mail.yandex.ru", undefined],
])("derives the source from the hostname of %s", (host, source) => {
  expect(sanitizeFirstTouch({ firstReferrer: "https://" + host + "/search" }, Date.now()).firstSearchSource).toBe(source);
});

test.each([
  "/admin/editorial", "/api/private", "/email-signin", "/email-signin/private", "/auth/callback", "/invite/private",
])("excludes %s from first-touch capture", path => {
  window.history.replaceState({}, "", path + "?utm_source=private");
  choose(true);
  render(capture);
  expect(localStorage.getItem(FIRST_TOUCH_KEY)).toBeNull();
});
