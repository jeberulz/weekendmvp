// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { afterEach, expect, test, vi } from "vitest";
import ToolHubPage from "@/app/build-with/[tool]/page";
import {
  BUILD_ALONG,
  FREE_WEBINAR,
  freeWebinarTitlePlain,
} from "@/lib/live/config";

vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/components/hubs/hub-data", () => ({
  fetchIdeasByTool: async () => [],
  fetchIdeasBySlugs: async () => [],
  fetchToolReference: async () => null,
}));
vi.mock("@/components/public/PublicShell", () => ({
  PublicShell: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

async function renderTool(tool: string) {
  const hub: ReactElement<{ slug: string }, (props: { slug: string }) => Promise<ReactNode>> =
    await ToolHubPage({ params: Promise.resolve({ tool }) });
  render(await hub.type(hub.props));
}

test("Claude's end line links to the Starter after the free webinar starts", async () => {
  vi.spyOn(Date, "now").mockReturnValue(FREE_WEBINAR.startAt + 60_000);
  await renderTool("claude");

  const endLine = screen.getByText(/^Not sure which Claude project to start\?/);
  const link = within(endLine).getByRole("link", { name: "Get the 5-to-9 Starter" });
  expect(endLine.textContent).not.toMatch(/31 Oct|Build-Along/i);
  expect(endLine.textContent).not.toContain(freeWebinarTitlePlain());
  expect(link.getAttribute("href")).toBe(
    "/5-to-9-starter?utm_source=bw-claude&utm_medium=site&utm_campaign=5-to-9-starter&utm_content=end",
  );
});

test.each([
  { event: "free webinar", startAt: FREE_WEBINAR.startAt },
  { event: "Build-Along", startAt: BUILD_ALONG.startAt },
])("Claude's hero links to the Starter after the $event starts", async ({ startAt }) => {
  vi.spyOn(Date, "now").mockReturnValue(startAt + 60_000);
  await renderTool("claude");

  const banner = screen.getByRole("region", { name: "5-to-9 Starter" });
  const link = within(banner).getByRole("link", { name: "Get the 5-to-9 Starter" });
  expect(banner.textContent).toContain("Picked a Claude project? Size it for one weekend first.");
  expect(banner.textContent).toContain("one short email and one 10-minute action each evening for five days");
  expect(banner.textContent).not.toMatch(/31 Oct|14 Nov|Build-Along|Live · Free/i);
  expect(banner.textContent).not.toContain(freeWebinarTitlePlain());
  expect(banner.querySelector("time")).toBeNull();
  expect(link.getAttribute("href")).toBe(
    "/5-to-9-starter?utm_source=bw-claude&utm_medium=site&utm_campaign=5-to-9-starter&utm_content=hero",
  );
});

test("Claude's Starter hero has its own seven-day dismissal", async () => {
  const now = BUILD_ALONG.startAt + 60_000;
  vi.spyOn(Date, "now").mockReturnValue(now);
  const liveDismissedUntil = String(now + 60_000);
  localStorage.setItem("wmvp-live-banner-dismissed", liveDismissedUntil);
  await renderTool("claude");

  fireEvent.click(screen.getByRole("button", { name: "Dismiss Starter banner for 7 days" }));
  expect(screen.queryByRole("region", { name: "5-to-9 Starter" })).toBeNull();
  expect(localStorage.getItem("wmvp-live-banner-dismissed")).toBe(liveDismissedUntil);
  expect(localStorage.getItem("wmvp-starter-banner-dismissed")).toBe(
    String(now + 7 * 24 * 60 * 60 * 1000),
  );
  cleanup();

  await renderTool("claude");
  expect(screen.queryByRole("region", { name: "5-to-9 Starter" })).toBeNull();
});

test.each(["cursor", "lovable", "bolt"])("%s always links to the free workshop calendar", async (slug) => {
  await renderTool(slug);
  const links = screen.getAllByRole("link", { name: "See the next free workshop" });
  expect(links.map(link => link.getAttribute("href"))).toEqual(["hero", "end"].map(placement =>
    `/live?utm_source=bw-${slug}&utm_medium=site&utm_campaign=q1-2027-workshops-site&utm_content=${placement}`,
  ));
  expect(document.body.textContent).not.toMatch(/31 Oct|14 Nov|Build-Along/i);
});

test.each([
  ["claude", "claude-projects", "claude-projects-workshop"],
  ["no-code", "builder-choice", "no-code-clinic-tool-choice"],
])("%s has a distinct workshop link for %s", async (slug, theme, tag) => {
  await renderTool(slug);
  const link = document.querySelector(`a[href*="utm_content=${tag}"]`);
  expect(link?.getAttribute("href")).toBe(
    `/live?theme=${theme}&utm_source=bw-${slug}&utm_medium=site&utm_campaign=q1-2027-workshops-site&utm_content=${tag}`,
  );
});
