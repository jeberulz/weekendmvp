// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { EnhancePanel } from "@/app/admin/pages/enhance/panel";
import type { PanelCatalog } from "@/lib/landing-ai/catalog-server";

const pages: PanelCatalog = [
  { id: "home", label: "Homepage", blocks: [
    { id: "hero", label: "Opening", kind: "edit", characters: 50, fieldCount: 2 },
    { id: "add:checklist", label: "New checklist", kind: "add", characters: 0, fieldCount: 2 },
  ] },
];

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

test("the panel shows a clear unavailable state and makes no request", () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  render(<EnhancePanel pages={pages} generationAvailable={false} />);
  const button = screen.getByRole<HTMLButtonElement>("button", { name: "Generate preview" });
  expect(button.disabled).toBe(true);
  expect(screen.getByText(/provider is configured/)).toBeDefined();
  fireEvent.click(button);
  expect(fetcher).not.toHaveBeenCalled();
});

test("selecting a new section previews a fixture and discards it without writing", async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json({
    before: {}, after: { title: "Before Saturday", items: ["Choose a single idea."] },
    costEstimate: { inputTokens: 22, outputTokens: 15 },
  }));
  vi.stubGlobal("fetch", fetcher);
  render(<EnhancePanel pages={pages} generationAvailable />);
  fireEvent.change(screen.getByRole("combobox", { name: "Section" }), { target: { value: "add:checklist" } });
  fireEvent.click(screen.getByRole("button", { name: "Generate preview" }));
  expect(await screen.findByText("Choose a single idea.")).toBeDefined();
  const [path, options] = fetcher.mock.calls[0];
  expect(path).toBe("/api/admin/page-ai/generate");
  expect(JSON.parse(options.body)).toMatchObject({ page: "home", blockId: "add:checklist", action: "add" });
  fireEvent.click(screen.getByRole("button", { name: "Discard" }));
  expect(screen.queryByText("Choose a single idea.")).toBeNull();
  expect(fetcher).toHaveBeenCalledOnce();
});

test("the panel reads the selected branch and refreshes its sections after approval", async () => {
  const after = { "hero.title": "Make a practical start" };
  const draftOnly = { id: "additionalSections:editorialNote:1", label: "Editorial note", kind: "edit", characters: 40, fieldCount: 2 };
  const savedChecklist = { id: "additionalSections:checklist:1", label: "Checklist", kind: "edit", characters: 61, fieldCount: 2 };
  const fetcher = vi.fn()
    .mockResolvedValueOnce(Response.json({ blocks: [...pages[0].blocks, draftOnly] }))
    .mockResolvedValueOnce(Response.json({
      before: { "hero.title": "Make a start" }, after, approval: "signed-preview",
      costEstimate: { inputTokens: 23, outputTokens: 12 },
    }))
    .mockResolvedValueOnce(Response.json({
      saved: true, href: "/admin/pages/branch/content%2Fhome/singleton/home", branch: "content/home",
    }))
    .mockResolvedValueOnce(Response.json({ blocks: [...pages[0].blocks, draftOnly, savedChecklist] }));
  vi.stubGlobal("fetch", fetcher);
  render(<EnhancePanel pages={pages} generationAvailable github />);
  expect(screen.queryByRole("button", { name: "Approve and save draft" })).toBeNull();
  fireEvent.change(screen.getByRole("textbox", { name: "Draft branch" }), { target: { value: "content/home" } });
  const generate = screen.getByRole<HTMLButtonElement>("button", { name: "Generate preview" });
  expect(generate.disabled).toBe(true);
  await screen.findByRole("option", { name: "Editorial note" });
  expect(fetcher.mock.calls[0][0]).toBe("/api/admin/page-ai/catalog");
  expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({ page: "home", branch: "content/home" });
  fireEvent.click(generate);
  const approve = await screen.findByRole("button", { name: "Approve and save draft" });
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(JSON.parse(fetcher.mock.calls[1][1].body)).toMatchObject({ branch: "content/home" });
  fireEvent.click(approve);
  const savedLink = await screen.findByRole("link", { name: "Open in the page editor" });
  expect(savedLink.getAttribute("href"))
    .toBe("/admin/pages/branch/content%2Fhome/singleton/home");
  expect(fetcher.mock.calls[2][0]).toBe("/api/admin/page-ai/approve");
  expect(JSON.parse(fetcher.mock.calls[2][1].body)).toEqual({
    page: "home", blockId: "hero", action: "rewrite", branch: "content/home", after, approval: "signed-preview",
  });
  await screen.findByRole("option", { name: "Checklist" });
  fireEvent.change(screen.getByRole("combobox", { name: "Section" }), { target: { value: savedChecklist.id } });
  expect(screen.getByRole<HTMLSelectElement>("combobox", { name: "Action" }).value).toBe("rewrite");
  expect(fetcher.mock.calls[3][0]).toBe("/api/admin/page-ai/catalog");
});
