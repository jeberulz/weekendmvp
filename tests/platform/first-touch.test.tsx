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
    firstLandingPath: "/guide", firstReferrer: "https://www.google.co.uk/search", firstSearchSource: "google",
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

test.each([
  ["bing.com", "bing"], ["duckduckgo.com", "duckduckgo"], ["search.yahoo.com", "yahoo"],
  ["www.ecosia.org", "ecosia"], ["www.baidu.com", "baidu"], ["yandex.ru", "yandex"], ["google.com.example", undefined],
])("derives the source from the hostname of %s", (host, source) => {
  expect(sanitizeFirstTouch({ firstReferrer: "https://" + host + "/search" }, Date.now()).firstSearchSource).toBe(source);
});

test.each(["/admin/editorial", "/email-signin", "/auth/callback"])("excludes %s from first-touch capture", path => {
  window.history.replaceState({}, "", path + "?utm_source=private");
  choose(true);
  render(capture);
  expect(localStorage.getItem(FIRST_TOUCH_KEY)).toBeNull();
});
