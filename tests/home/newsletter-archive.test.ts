// @vitest-environment node

import { cacheLife } from "next/cache";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { recentNewsletterIssues } from "@/lib/newsletter-archive";

vi.mock("next/cache", () => ({ cacheLife: vi.fn() }));

const now = 1_800_000_000;
const post = (slug: string, publish_date = now) => ({
  status: "confirmed",
  platform: "both",
  audience: "free",
  hidden_from_feed: false,
  enforce_gated_content: false,
  web_targets: [{ action: "include", receiver_type: "Publication" }],
  publish_date,
  title: `Issue ${slug}`,
  subtitle: " ",
  slug,
  web_url: `https://weekendmvp.beehiiv.com/p/${slug}`,
  preview_url: "private preview",
  subject_line: "email only",
});

const request = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.stubEnv("BEEHIIV_API_KEY", "test-key");
  vi.stubEnv("BEEHIIV_PUBLICATION_ID", "pub_test");
  vi.stubGlobal("fetch", request);
  vi.spyOn(Date, "now").mockReturnValue(now * 1000);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

test("one hourly metadata query yields six unique public issues in publication order", async () => {
  const data = [
    ...Array.from({ length: 8 }, (_, i) => post(String(i), now - 8 + i)),
    { ...post("newest"), platform: "web", subtitle: " Latest " },
    post("newest"),
  ];
  request.mockResolvedValueOnce(Response.json({ data }));
  const issues = await recentNewsletterIssues();
  expect(cacheLife).toHaveBeenCalledWith("hours");
  expect(request).toHaveBeenCalledOnce();
  const [input, init] = request.mock.calls[0];
  const url = new URL(String(input));
  expect(url.origin + url.pathname).toBe("https://api.beehiiv.com/v2/publications/pub_test/posts");
  expect(Object.fromEntries(url.searchParams)).toEqual({
    status: "confirmed", audience: "free", hidden_from_feed: "false",
    order_by: "publish_date", direction: "desc", limit: "25",
  });
  expect(init?.headers).toEqual({ Authorization: "Bearer test-key" });
  expect(init?.signal).toBeInstanceOf(AbortSignal);
  expect(issues.map((issue) => issue.title)).toEqual([
    "Issue newest", "Issue 7", "Issue 6", "Issue 5", "Issue 4", "Issue 3",
  ]);
  expect(issues[0]).toEqual({
    title: "Issue newest", description: "Latest",
    url: post("newest").web_url, publishedAt: now * 1000,
  });
  expect(issues[1].description).toBeUndefined();
});

test("never lists scheduled, hidden, restricted, malformed or off-site posts", async () => {
  const invalid = [
    { status: "draft" }, { status: "archived" },
    { publish_date: now + 1, displayed_date: now - 1 }, { publish_date: null },
    { hidden_from_feed: true }, { hidden_from_feed: undefined },
    { platform: "email" }, { audience: "premium" }, { enforce_gated_content: true },
    { web_targets: [{ action: "include", receiver_type: "Segment" }] },
    { title: " " }, { web_url: "https://weekendmvp.beehiiv.com.example.org/p/bad" },
    { web_url: "javascript:alert(1)" }, post("../admin"),
  ].map((change, i) => ({ ...post(`bad-${i}`), ...change }));
  request.mockResolvedValueOnce(Response.json({ data: [null, ...invalid, post("ok")] }));
  expect((await recentNewsletterIssues()).map((issue) => issue.title)).toEqual(["Issue ok"]);
});

test("missing credentials skip Beehiiv completely", async () => {
  vi.stubEnv("BEEHIIV_API_KEY", "");
  expect(await recentNewsletterIssues()).toEqual([]);
  expect(request).not.toHaveBeenCalled();
});

test("outages, non-JSON bodies and unexpected results degrade to the archive link", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  request.mockRejectedValueOnce(new Error("timeout"))
    .mockResolvedValueOnce(new Response("Busy", { status: 429 }))
    .mockResolvedValueOnce(new Response("<html>"))
    .mockResolvedValueOnce(Response.json({ data: {} }));
  for (let i = 0; i < 4; i++) expect(await recentNewsletterIssues()).toEqual([]);
  expect(request).toHaveBeenCalledTimes(4);
});
