// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { getFunctionName, type FunctionReference } from "convex/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { IdeaRequestPanel } from "@/components/idea-requests/IdeaRequestPanel";
import { trackEvent } from "@/lib/track";

const mocks = vi.hoisted(() => ({
  submit: vi.fn(),
  signedIn: true,
}));

vi.mock("convex/react", () => ({
  useQuery: (ref: FunctionReference<"query">) => {
    const name = getFunctionName(ref);
    if (name === "ideaRequests:listTop" || name === "ideaRequests:mine") return [];
    return undefined;
  },
  useMutation: () => mocks.submit,
}));
vi.mock("@/lib/use-session-hint", () => ({ useSessionHint: () => mocks.signedIn }));
vi.mock("@/lib/track", () => ({ trackEvent: vi.fn() }));

const trackEventMock = vi.mocked(trackEvent);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.signedIn = true;
  mocks.submit.mockResolvedValue({ deduped: false });
});

afterEach(() => {
  cleanup();
});

async function submitValidRequest() {
  fireEvent.change(screen.getByLabelText(/What should we research next?/), {
    target: { value: "A CRM for freelance photographers" },
  });
  fireEvent.change(screen.getByLabelText(/Who is it for, and what problem does it solve?/), {
    target: { value: "Freelance photographers lose track of client follow-ups" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Request this idea" }));
}

describe("idea request event", () => {
  test("fires idea_request_submitted on a successful submit", async () => {
    render(<IdeaRequestPanel limit={20} />);
    await submitValidRequest();
    await waitFor(() =>
      expect(trackEventMock).toHaveBeenCalledWith("idea_request_submitted", { deduped: false }),
    );
    expect(mocks.submit).toHaveBeenCalledWith({
      title: "A CRM for freelance photographers",
      problem: "Freelance photographers lose track of client follow-ups",
    });
    await screen.findByText(/Thanks — your idea request is on the list./);
  });

  test("fires with deduped true when the idea is already on the list", async () => {
    mocks.submit.mockResolvedValue({ deduped: true });
    render(<IdeaRequestPanel limit={20} />);
    await submitValidRequest();
    await waitFor(() =>
      expect(trackEventMock).toHaveBeenCalledWith("idea_request_submitted", { deduped: true }),
    );
    await screen.findByText(/already on the list/);
  });

  test("does not fire on a validation error", async () => {
    render(<IdeaRequestPanel limit={20} />);
    fireEvent.click(screen.getByRole("button", { name: "Request this idea" }));
    await screen.findByRole("alert");
    expect(mocks.submit).not.toHaveBeenCalled();
    expect(trackEventMock).not.toHaveBeenCalled();
  });

  test("does not fire when the mutation fails", async () => {
    mocks.submit.mockRejectedValueOnce(new Error("RATE_LIMITED: too many requests"));
    render(<IdeaRequestPanel limit={20} />);
    await submitValidRequest();
    await screen.findByText(/too many requests/);
    expect(trackEventMock).not.toHaveBeenCalled();
  });
});
