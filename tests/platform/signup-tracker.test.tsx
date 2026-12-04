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

function tracker() {
  return <StrictMode><ConsentProvider><SignupTracker /></ConsentProvider></StrictMode>;
}

test.each(["google", "email"])("%s signup sends sanitized GA props once and only method to Meta", async method => {
  consent(true);
  localStorage.setItem(SIGNUP_METHOD_KEY, method);
  localStorage.setItem(FIRST_TOUCH_KEY, JSON.stringify({
    firstLandingPath: "/build-with/claude?private=secret#x", utmSource: "Winter-News", email: "private@test.example",
  }));
  const { rerender } = render(tracker());
  const attribution = { firstLandingPath: "/build-with/claude", utmSource: "Winter-News" };
  await waitFor(() => expect(window.gtag).toHaveBeenCalledWith("event", "sign_up", {
    method, first_landing_path: attribution.firstLandingPath, utm_source: attribution.utmSource,
  }));
  rerender(tracker());
  expect(mocks.record.mock.calls).toEqual([[{ attribution }]]);
  expect(window.gtag).toHaveBeenCalledTimes(1);
  expect(window.fbq).toHaveBeenCalledWith("track", "CompleteRegistration", { method });
  expect(localStorage.getItem(SIGNUP_METHOD_KEY)).toBeNull();
});

test("claims while analytics is unready and sends the winning signup once when ready", async () => {
  consent(true);
  mocks.ready = false;
  localStorage.setItem(SIGNUP_METHOD_KEY, "email");
  const attribution = { firstLandingPath: "/ideas/example", utmSource: "newsletter" };
  localStorage.setItem(FIRST_TOUCH_KEY, JSON.stringify(attribution));
  const { rerender } = render(tracker());

  await waitFor(() => expect(mocks.record).toHaveBeenCalledExactlyOnceWith({ attribution }));
  expect(window.gtag).not.toHaveBeenCalled();
  expect(window.fbq).not.toHaveBeenCalled();
  expect(localStorage.getItem("wmvp:t1:sign_up:member")).toBeNull();

  mocks.ready = true;
  rerender(tracker());
  rerender(tracker());
  expect(mocks.record).toHaveBeenCalledTimes(1);
  expect(window.gtag).toHaveBeenCalledExactlyOnceWith("event", "sign_up", {
    method: "email", first_landing_path: "/ideas/example", utm_source: "newsletter",
  });
  expect(window.fbq).toHaveBeenCalledExactlyOnceWith("track", "CompleteRegistration", { method: "email" });
  expect(localStorage.getItem("wmvp:t1:sign_up:member")).toBe("1");
});

test("a returning account emits nothing even when analytics becomes ready", async () => {
  consent(true);
  mocks.ready = false;
  mocks.record.mockResolvedValue({ firstTime: false });
  const { rerender } = render(tracker());
  await waitFor(() => expect(mocks.record).toHaveBeenCalledTimes(1));
  mocks.ready = true;
  rerender(tracker());
  expect(window.gtag).not.toHaveBeenCalled();
  expect(window.fbq).not.toHaveBeenCalled();
});

test("waits for consent even with a loaded gtag, then can count a cross-device signup without storage", async () => {
  render(tracker());
  async function expectNoSignup() {
    await act(async () => {});
    expect(mocks.query).toHaveBeenLastCalledWith(expect.anything(), "skip");
    expect(mocks.record).not.toHaveBeenCalled();
    expect(window.gtag).not.toHaveBeenCalled();
    expect(window.fbq).not.toHaveBeenCalled();
    expect(Object.keys(localStorage).filter(key => key.startsWith("wmvp:t1:sign_up"))).toEqual([]);
  }
  await expectNoSignup();
  act(() => consent(false));
  await expectNoSignup();
  act(() => consent(true));
  await waitFor(() => expect(window.gtag).toHaveBeenCalledWith("event", "sign_up", {}));
  expect(window.fbq).toHaveBeenCalledWith("track", "CompleteRegistration", {});
  expect(mocks.record).toHaveBeenCalledWith({});
});

test("skips anonymous callers even with consent and analytics ready", async () => {
  consent(true);
  mocks.authenticated = false;
  render(tracker());
  await act(async () => {});
  expect(mocks.query).toHaveBeenLastCalledWith(expect.anything(), "skip");
  expect(mocks.record).not.toHaveBeenCalled();
  expect(window.gtag).not.toHaveBeenCalled();
});

test("withdrawing consent during the mutation suppresses the event", async () => {
  consent(true);
  const pending = Promise.withResolvers<{ firstTime: boolean }>();
  mocks.record.mockReturnValue(pending.promise);
  render(tracker());
  await waitFor(() => expect(mocks.record).toHaveBeenCalledTimes(1));
  act(() => consent(false));
  await act(async () => { pending.resolve({ firstTime: true }); });
  expect(window.gtag).not.toHaveBeenCalled();
  expect(window.fbq).not.toHaveBeenCalled();
});

test("withdrawing consent while the winning event waits for analytics discards it", async () => {
  consent(true);
  mocks.ready = false;
  const { rerender } = render(tracker());
  await waitFor(() => expect(mocks.record).toHaveBeenCalledTimes(1));
  act(() => consent(false));
  mocks.ready = true;
  rerender(tracker());
  act(() => consent(true));
  expect(window.gtag).not.toHaveBeenCalled();
  expect(window.fbq).not.toHaveBeenCalled();
  expect(localStorage.getItem("wmvp:t1:sign_up:member")).toBeNull();
});

test("the winning response can arrive after the newsletter hop unmounts", async () => {
  consent(true);
  const pending = Promise.withResolvers<{ firstTime: boolean }>();
  mocks.record.mockReturnValueOnce(pending.promise).mockResolvedValue({ firstTime: false });
  const first = render(tracker());
  await waitFor(() => expect(mocks.record).toHaveBeenCalledTimes(1));
  first.unmount();
  render(tracker());
  await waitFor(() => expect(mocks.record).toHaveBeenCalledTimes(2));
  await act(async () => { pending.resolve({ firstTime: true }); });
  expect(window.gtag).toHaveBeenCalledExactlyOnceWith("event", "sign_up", {});
});
