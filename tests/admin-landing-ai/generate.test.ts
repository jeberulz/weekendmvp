import { readFile } from "node:fs/promises";
import { expect, test, vi } from "vitest";
import { beforeCopy, landingBlocks, type LandingPageId } from "@/lib/landing-ai/blocks";
import { handleGenerate } from "@/lib/landing-ai/generate";
import { createPreviewLimiter } from "@/lib/landing-ai/rate-limit";
import type { Model } from "@/lib/landing-ai/proposal";
import homeProposal from "./fixtures/home-proposal.json";

const origin = "http://127.0.0.1:3000";
const input = { page: "home", blockId: "hero", action: "rewrite" };
const usage = { inputTokens: 42, outputTokens: 16 };

function request(body: unknown = input, source = origin) {
  return new Request(origin + "/api/admin/page-ai/generate", {
    method: "POST",
    headers: { origin: source, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function setup() {
  const path = "content/landing-pages/home/index.json";
  const original = await readFile(path, "utf8");
  const document = structuredClone(homeProposal);
  const block = landingBlocks("home", document).find(({ id }) => id === "hero")!;
  const before = beforeCopy(block);
  const after = { ...before, "hero.intro": "Build a small idea with your usual AI tools." };
  const model = vi.fn<Model>().mockResolvedValue({ output: after, usage });
  const dependencies = {
    authorised: vi.fn(async () => true),
    limit: vi.fn(() => 0),
    model: vi.fn<() => Model | null>(() => model),
    read: vi.fn<(id: LandingPageId) => Promise<unknown>>(async () => document),
  };
  return { path, original, before, after, model, dependencies };
}

test("the generate route hides from anyone without the operator check", async () => {
  const { dependencies, model } = await setup();
  dependencies.authorised.mockResolvedValue(false);
  const response = await handleGenerate(request(), dependencies);
  expect(response.status).toBe(404);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(dependencies.model).not.toHaveBeenCalled();
  expect(dependencies.read).not.toHaveBeenCalled();
  expect(model).not.toHaveBeenCalled();
});

test("the generate route fails closed without a configured key and rejects cross-origin requests", async () => {
  const { dependencies, model } = await setup();
  expect((await handleGenerate(request(input, "https://example.com"), dependencies)).status).toBe(403);
  dependencies.model.mockReturnValue(null);
  const response = await handleGenerate(request(), dependencies);
  expect(response.status).toBe(503);
  expect(await response.json()).toMatchObject({ error: expect.stringContaining("Anthropic key") });
  expect(dependencies.limit).not.toHaveBeenCalled();
  expect(dependencies.read).not.toHaveBeenCalled();
  expect(model).not.toHaveBeenCalled();
});

test("a valid preview reports usage and preserves the content file", async () => {
  const { dependencies, path, original, before, after } = await setup();
  const response = await handleGenerate(request(), dependencies);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ before, after, costEstimate: usage });
  expect(await readFile(path, "utf8")).toBe(original);
});

test("the limiter returns a retry time and stops an excess invocation", async () => {
  const { dependencies, model } = await setup();
  const limit = createPreviewLimiter(2, 60_000);
  let clock = 0;
  dependencies.limit.mockImplementation(() => limit(clock));
  expect((await handleGenerate(request(), dependencies)).status).toBe(200);
  expect((await handleGenerate(request(), dependencies)).status).toBe(200);
  const response = await handleGenerate(request(), dependencies);
  expect(response.status).toBe(429);
  expect(response.headers.get("retry-after")).toBe("60");
  expect(model).toHaveBeenCalledTimes(2);
  clock = 60_000;
  expect((await handleGenerate(request(), dependencies)).status).toBe(200);
  expect(model).toHaveBeenCalledTimes(3);
});

test("model output validation returns a safe error without reflecting the output", async () => {
  const { dependencies, model } = await setup();
  model.mockResolvedValue({ output: { unexpected: "UNTRUSTED MODEL STRING" }, usage });
  const response = await handleGenerate(request(), dependencies);
  expect(response.status).toBe(422);
  expect(await response.text()).not.toContain("UNTRUSTED MODEL STRING");
});

test("a preview rejects duplicate Builder Guide role names before approval", async () => {
  const { dependencies, model } = await setup();
  const page = "guide-5-to-9-builder";
  const blockId = "sections:roles:1";
  const path = `content/landing-pages/${page}/index.json`;
  const original = await readFile(path, "utf8");
  const fixture = await readFile(`tests/home/fixtures/wp104-guide/cms/${page}/index.json`, "utf8");
  const document: unknown = JSON.parse(fixture);
  const block = landingBlocks(page, document).find(({ id }) => id === blockId)!;
  const before = beforeCopy(block);
  const names = Object.keys(before).filter((field) => /\.roles\.\d+\.name$/.test(field));
  expect(names.length).toBeGreaterThanOrEqual(2);
  const [first, second] = names;
  expect(before[first]).not.toBe(before[second]);
  dependencies.read.mockResolvedValue(document);
  model.mockResolvedValue({ output: { ...before, [second]: before[first] }, usage });

  const response = await handleGenerate(request({ page, blockId, action: "rewrite" }), dependencies);
  expect(response.status).toBe(422);
  expect(await response.json()).toEqual({ error: "The proposal does not meet the page's editing rules." });
  expect(document).toEqual(JSON.parse(fixture));
  expect(await readFile(path, "utf8")).toBe(original);
});

test("the public Host matches browser origin when Next uses an internal listener address", async () => {
  const { dependencies } = await setup();
  const headers = { host: "editor.example", origin: "https://editor.example", "sec-fetch-site": "same-origin" };
  const body = JSON.stringify({ page: "home", blockId: "hero", action: "rewrite" });
  const accepted = await handleGenerate(new Request("https://localhost/api/admin/page-ai/generate", {
    method: "POST", headers, body,
  }), dependencies);
  expect(accepted.status).toBe(200);
  const crossSite = await handleGenerate(new Request("https://localhost/api/admin/page-ai/generate", {
    method: "POST", headers: { ...headers, "sec-fetch-site": "cross-site" }, body,
  }), dependencies);
  expect(crossSite.status).toBe(403);
});
