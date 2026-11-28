import { readFile } from "node:fs/promises";
import { beforeEach, expect, test, vi } from "vitest";
import { POST } from "@/app/api/admin/page-ai/catalog/route";
import { configuredEditorMode, editorAccessAllowed } from "@/lib/landing/editor-server";
import { editorStore } from "@/lib/landing-ai/editor-store";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/landing/editor-server", () => ({
  configuredEditorMode: vi.fn(),
  editorAccessAllowed: vi.fn(),
}));
vi.mock("@/lib/landing-ai/editor-store", () => ({ editorStore: vi.fn() }));

const origin = "https://editor.example";
const branch = "content/home-refresh";

function catalogRequest(from = origin) {
  return new Request(origin + "/api/admin/page-ai/catalog", {
    method: "POST",
    headers: { origin: from, "content-type": "application/json" },
    body: JSON.stringify({ page: "home", branch }),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(configuredEditorMode).mockReturnValue("github");
  vi.mocked(editorAccessAllowed).mockResolvedValue(true);
});

test("returns only section choices from the selected branch without opening a write", async () => {
  const document = JSON.parse(await readFile("tests/admin-landing-ai/fixtures/home-proposal.json", "utf8"));
  document.additionalSections = [{ discriminant: "checklist", value: { title: "Before Saturday", items: ["Pick an idea."] } }];
  const read = vi.fn().mockResolvedValue({ document, revision: "fixture" });
  const save = vi.fn();
  vi.mocked(editorStore).mockResolvedValue({ read, save, transaction: vi.fn() });

  const response = await POST(catalogRequest());
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toContain("no-store");
  const { blocks } = await response.json();
  expect(blocks).toContainEqual({
    id: "additionalSections:checklist:1", label: "Checklist", kind: "edit", characters: 28, fieldCount: 2,
  });
  expect(JSON.stringify(blocks)).not.toContain("Before Saturday");
  expect(editorStore).toHaveBeenCalledWith("github", branch);
  expect(read).toHaveBeenCalledWith("home");
  expect(save).not.toHaveBeenCalled();
});

test("refuses anonymous and cross-origin catalog requests before opening storage", async () => {
  vi.mocked(editorAccessAllowed).mockResolvedValueOnce(false);
  expect((await POST(catalogRequest())).status).toBe(404);
  expect((await POST(catalogRequest("https://other.example"))).status).toBe(403);
  expect(editorStore).not.toHaveBeenCalled();
});
