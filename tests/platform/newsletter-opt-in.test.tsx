// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import NewsletterOptInPage from "@/app/dashboard/newsletter-opt-in/page";
import { trackEvent } from "@/lib/track";

const mocks = vi.hoisted(() => ({
  record: vi.fn(),
  router: { replace: vi.fn() },
  intent: "intent-1" as string | null,
  returnTo: "/dashboard" as string | null,
}));

vi.mock("convex/react", () => ({
  useConvexAuth: () => ({ isAuthenticated: true }),
  useMutation: () => mocks.record,
}));
vi.mock("next/navigation", () => ({
  // Stable identity: a fresh router object per render would re-trigger the
  // page effect (router is a dependency) and double-invoke the mutation.
  useRouter: () => mocks.router,
  useSearchParams: () => ({
    get: (key: string) => (key === "intent" ? mocks.intent : key === "returnTo" ? mocks.returnTo : null),
  }),
}));
vi.mock("@/components/platform/client-gates", () => ({
  WhenConvexReady: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("@/lib/track", () => ({ trackEvent: vi.fn() }));

const trackEventMock = vi.mocked(trackEvent);

beforeEach(() => {
  window.localStorage.clear();
  vi.clearAllMocks();
  mocks.record.mockResolvedValue(null);
  mocks.intent = "intent-1";
  mocks.returnTo = "/dashboard";
  window.localStorage.setItem("weekend-mvp-newsletter-intent", "intent-1");
});

afterEach(() => {
  cleanup();
});

describe("newsletter opt-in event", () => {
  test("fires newsletter_opt_in when the stored intent matches and the mutation succeeds", async () => {
    render(<NewsletterOptInPage />);
    await waitFor(() => expect(trackEventMock).toHaveBeenCalledWith("newsletter_opt_in"));
    expect(trackEventMock).toHaveBeenCalledTimes(1);
    expect(mocks.record).toHaveBeenCalledWith({});
    expect(mocks.router.replace).toHaveBeenCalledWith("/dashboard");
  });

  test("does not fire when the mutation fails", async () => {
    mocks.record.mockRejectedValueOnce(new Error("boom"));
    render(<NewsletterOptInPage />);
    await screen.findByText(/couldn.t save your newsletter choice/i);
    expect(trackEventMock).not.toHaveBeenCalled();
    expect(mocks.router.replace).not.toHaveBeenCalled();
  });

  test("does not fire while the choice screen is showing; fires after Yes", async () => {
    mocks.intent = "someone-elses-intent";
    render(<NewsletterOptInPage />);
    await screen.findByText(/Would you like to receive the Weekend MVP newsletter/i);
    expect(trackEventMock).not.toHaveBeenCalled();
    expect(mocks.record).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Yes, subscribe me" }));
    await waitFor(() => expect(trackEventMock).toHaveBeenCalledWith("newsletter_opt_in"));
    expect(mocks.record).toHaveBeenCalledWith({});
  });

  test("Skip does not record or fire", async () => {
    mocks.intent = "someone-elses-intent";
    render(<NewsletterOptInPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Skip" }));
    expect(mocks.record).not.toHaveBeenCalled();
    expect(trackEventMock).not.toHaveBeenCalled();
    expect(mocks.router.replace).toHaveBeenCalledWith("/dashboard");
  });
});
