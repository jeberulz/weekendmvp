// @vitest-environment jsdom
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ConsentProvider } from "@/components/consent/ConsentProvider";
import { FIRST_TOUCH_KEY } from "@/components/consent/FirstTouchCapture";
import { SignupTracker } from "@/components/platform/SignupTracker";
import { SIGNUP_METHOD_KEY } from "@/lib/track";

const mocks = vi.hoisted(() => ({
  ready: true, authenticated: true,
  query: vi.fn(() => ({ id: "member" })),
  record: vi.fn<() => Promise<{ firstTime: boolean }>>(),
}));
vi.mock("convex/react", () => ({
  useQuery: mocks.query,
  useMutation: () => mocks.record,
  useConvexAuth: () => ({ isAuthenticated: mocks.authenticated }),
}));
vi.mock("@/components/workspace/feedback/useAnalyticsReady", () => ({ useAnalyticsReady: () => mocks.ready }));

function consent(value: boolean) {
  localStorage.setItem("analytics_consent", JSON.stringify({ value, memberActivity: value, timestamp: Date.now() }));
  window.dispatchEvent(new StorageEvent("storage", { key: "analytics_consent" }));
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "https://test.convex.cloud");
  localStorage.clear();
  mocks.ready = mocks.authenticated = true;
  mocks.query.mockClear();
  mocks.record.mockReset().mockResolvedValue({ firstTime: true });
  window.gtag = vi.fn();
  window.fbq = vi.fn();
});
afterEach(() => { cleanup(); vi.unstubAllEnvs(); delete window.gtag; delete window.fbq; });

const tracker = <StrictMode><ConsentProvider><SignupTracker /></ConsentProvider></StrictMode>;

test.each(["google", "email"])("%s signup sends sanitized GA props once and only method to Meta", async method => {
  consent(true);
  localStorage.setItem(SIGNUP_METHOD_KEY, method);
  localStorage.setItem(FIRST_TOUCH_KEY, JSON.stringify({
    firstLandingPath: "/build-with/claude?private=secret#x", utmSource: "Winter-News", email: "private@test.example",
  }));
  const { rerender } = render(tracker);
  const attribution = { firstLandingPath: "/build-with/claude", utmSource: "Winter-News" };
  await waitFor(() => expect(window.gtag).toHaveBeenCalledWith("event", "sign_up", {
    method, first_landing_path: attribution.firstLandingPath, utm_source: attribution.utmSource,
  }));
  rerender(tracker);
  expect(mocks.record.mock.calls).toEqual([[{ attribution }]]);
  expect(window.gtag).toHaveBeenCalledTimes(1);
  expect(window.fbq).toHaveBeenCalledWith("track", "CompleteRegistration", { method });
  expect(localStorage.getItem(SIGNUP_METHOD_KEY)).toBeNull();
});

test("a returning account on another browser emits nothing", async () => {
  consent(true);
  mocks.record.mockResolvedValue({ firstTime: false });
  render(tracker);
  await waitFor(() => expect(mocks.record).toHaveBeenCalledTimes(1));
  expect(window.gtag).not.toHaveBeenCalled();
  expect(window.fbq).not.toHaveBeenCalled();
});

test("waits for consent even with a loaded gtag, then can count a cross-device signup without storage", async () => {
  render(tracker);
  expect(mocks.record).not.toHaveBeenCalled();
  act(() => consent(false));
  expect(mocks.record).not.toHaveBeenCalled();
  act(() => consent(true));
  await waitFor(() => expect(window.gtag).toHaveBeenCalledWith("event", "sign_up", {}));
  expect(window.fbq).toHaveBeenCalledWith("track", "CompleteRegistration", {});
  expect(mocks.record).toHaveBeenCalledWith({});
});

test("skips anonymous callers and waits for analytics readiness", () => {
  consent(true);
  mocks.authenticated = false;
  const first = render(tracker);
  expect(mocks.query).toHaveBeenLastCalledWith(expect.anything(), "skip");
  expect(mocks.record).not.toHaveBeenCalled();
  first.unmount();
  mocks.authenticated = true;
  mocks.ready = false;
  render(tracker);
  expect(mocks.record).not.toHaveBeenCalled();
});

test("withdrawing consent during the mutation suppresses the event", async () => {
  consent(true);
  const pending = Promise.withResolvers<{ firstTime: boolean }>();
  mocks.record.mockReturnValue(pending.promise);
  render(tracker);
  await waitFor(() => expect(mocks.record).toHaveBeenCalledTimes(1));
  act(() => consent(false));
  await act(async () => { pending.resolve({ firstTime: true }); });
  expect(window.gtag).not.toHaveBeenCalled();
  expect(window.fbq).not.toHaveBeenCalled();
});

test("the winning response can arrive after the newsletter hop unmounts", async () => {
  consent(true);
  const pending = Promise.withResolvers<{ firstTime: boolean }>();
  mocks.record.mockReturnValueOnce(pending.promise).mockResolvedValue({ firstTime: false });
  const first = render(tracker);
  await waitFor(() => expect(mocks.record).toHaveBeenCalledTimes(1));
  first.unmount();
  render(tracker);
  await waitFor(() => expect(mocks.record).toHaveBeenCalledTimes(2));
  await act(async () => { pending.resolve({ firstTime: true }); });
  expect(window.gtag).toHaveBeenCalledExactlyOnceWith("event", "sign_up", {});
});
