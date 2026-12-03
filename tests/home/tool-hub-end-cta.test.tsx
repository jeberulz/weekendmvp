// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { afterEach, expect, test, vi } from "vitest";
import ToolHubPage from "@/app/build-with/[tool]/page";
import { FREE_WEBINAR, freeWebinarTitlePlain, liveFreeHref } from "@/lib/live/config";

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

  const link = screen.getByRole("link", { name: "Get the 5-to-9 Starter" });
  const endLine = link.closest("p")?.textContent;
  expect(endLine).toMatch(/^Not sure which Claude project to start\?/);
  expect(endLine).not.toMatch(/31 Oct|Build-Along/i);
  expect(endLine).not.toContain(freeWebinarTitlePlain());
  expect(link.getAttribute("href")).toBe(
    "/5-to-9-starter?utm_source=bw-claude&utm_medium=site&utm_campaign=5-to-9-starter&utm_content=end",
  );
});

test.each([
  { offset: -60_000, visible: true },
  { offset: 60_000, visible: false },
])("Cursor's end line follows the webinar cutoff ($visible)", async ({ offset, visible }) => {
  vi.spyOn(Date, "now").mockReturnValue(FREE_WEBINAR.startAt + offset);
  await renderTool("cursor");
  const endLink = screen.queryByRole("link", { name: freeWebinarTitlePlain() });
  if (visible) {
    expect(endLink?.getAttribute("href")).toBe(liveFreeHref({ src: "bw-cursor", placement: "end" }));
    expect(endLink?.closest("p")?.querySelector("time")?.dateTime).toBe("2026-10-31T16:00:00Z");
  } else {
    expect(endLink).toBeNull();
  }
});
