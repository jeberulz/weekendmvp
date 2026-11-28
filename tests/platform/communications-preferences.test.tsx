// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { getFunctionName, type FunctionReference } from "convex/server";
import type { ReactNode } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { Communications } from "@/components/platform/settings/Communications";

const mocks = vi.hoisted(() => ({ read: vi.fn(), join: vi.fn(), decline: vi.fn() }));
vi.mock("convex/react", () => ({
  useAction: () => mocks.read,
  useMutation: (ref: FunctionReference<"mutation">) => getFunctionName(ref).endsWith(":declinePreference") ? mocks.decline : mocks.join,
}));
vi.mock("@/components/platform/home/module-states", () => ({
  PersonalModule: ({ children }: { children: ReactNode }) => children,
  ModuleSkeleton: () => null,
}));
afterEach(() => { cleanup(); vi.resetAllMocks(); });

test("the checked default enrolls only after the member selects Subscribe", async () => {
  mocks.read.mockResolvedValueOnce("new").mockResolvedValue("active");
  render(<Communications />);
  expect((await screen.findByRole("checkbox") as HTMLInputElement).checked).toBe(true);
  expect(mocks.join).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Subscribe to Weekend MVP updates" }));
  await waitFor(() => expect(mocks.join).toHaveBeenCalledWith({ source: "settings" }));
  await screen.findByText("Subscribed.");
});

test("keeping a fresh account off does not request a publication unsubscribe", async () => {
  mocks.read.mockResolvedValueOnce("new").mockResolvedValue("off");
  render(<Communications />);
  fireEvent.click(await screen.findByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "Keep updates off" }));
  await screen.findByText("Your saved preference is off.");
  expect(mocks.decline).toHaveBeenCalledWith({ unsubscribePublication: false });
  expect(mocks.join).not.toHaveBeenCalled();
});
