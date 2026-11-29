// @vitest-environment jsdom
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { SignupTracker } from "@/components/platform/SignupTracker";
import { SIGNUP_METHOD_KEY } from "@/lib/track";

type MockUser = {
  id: string;
  email?: string;
  name?: string;
  image?: string;
  verifiedAt?: number;
};

const mocks = vi.hoisted(() => ({
  ready: true,
  user: null as MockUser | null,
}));

vi.mock("convex/react", () => ({ useQuery: () => mocks.user }));
vi.mock("@/components/workspace/feedback/useAnalyticsReady", () => ({
  useAnalyticsReady: () => mocks.ready,
}));

const gtagMock = vi.fn();

beforeEach(() => {
  window.localStorage.clear();
  gtagMock.mockClear();
  (window as unknown as { gtag: unknown }).gtag = gtagMock;
  mocks.ready = true;
  mocks.user = null;
});

afterEach(() => {
  cleanup();
  delete (window as unknown as { gtag?: unknown }).gtag;
});

function freshUser(overrides: Partial<MockUser> = {}): MockUser {
  return {
    id: "user_fresh",
    email: "fresh@example.test",
    verifiedAt: Date.now() - 5 * 60 * 1000,
    ...overrides,
  };
}

describe("SignupTracker", () => {
  test("fires sign_up once for a freshly verified account, with the method", async () => {
    mocks.user = freshUser();
    window.localStorage.setItem(SIGNUP_METHOD_KEY, "google");
    render(<SignupTracker />);
    await waitFor(() =>
      expect(gtagMock).toHaveBeenCalledWith("event", "sign_up", { method: "google" }),
    );
    expect(gtagMock).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem(SIGNUP_METHOD_KEY)).toBeNull();
  });

  test("fires without a method when none was recorded (cross-device magic link)", async () => {
    mocks.user = freshUser();
    render(<SignupTracker />);
    await waitFor(() =>
      expect(gtagMock).toHaveBeenCalledWith("event", "sign_up", {}),
    );
  });

  test("does not fire for an account verified over an hour ago", async () => {
    mocks.user = freshUser({ verifiedAt: Date.now() - 2 * 60 * 60 * 1000 });
    render(<SignupTracker />);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(gtagMock).not.toHaveBeenCalled();
  });

  test("does not fire when the verification time is unknown", async () => {
    mocks.user = freshUser({ verifiedAt: undefined });
    render(<SignupTracker />);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(gtagMock).not.toHaveBeenCalled();
  });

  test("does not fire before analytics consent, and does not burn the shot", async () => {
    mocks.ready = false;
    mocks.user = freshUser();
    window.localStorage.setItem(SIGNUP_METHOD_KEY, "email");
    const { unmount } = render(<SignupTracker />);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(gtagMock).not.toHaveBeenCalled();
    expect(window.localStorage.getItem("wmvp:t1:sign_up:user_fresh")).toBeNull();
    expect(window.localStorage.getItem(SIGNUP_METHOD_KEY)).toBe("email");
    unmount();
  });

  test("fires only once across remounts for the same account", async () => {
    mocks.user = freshUser();
    const first = render(<SignupTracker />);
    await waitFor(() => expect(gtagMock).toHaveBeenCalledTimes(1));
    first.unmount();
    render(<SignupTracker />);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(gtagMock).toHaveBeenCalledTimes(1);
  });
});
