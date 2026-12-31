// @vitest-environment node

import { load } from "cheerio";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import NewsletterPage, { metadata } from "@/app/newsletter/page";
import { NEWSLETTER_ARCHIVE, recentNewsletterIssues } from "@/lib/newsletter-archive";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/lib/newsletter-archive", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/newsletter-archive")>(),
  recentNewsletterIssues: vi.fn(),
}));

const issue = {
  url: "https://weekendmvp.beehiiv.com/p/first-build",
  title: "The first build",
  description: "Where to start",
  publishedAt: Date.parse("2026-12-29T13:00:00Z"),
};

test("the public list and structured data link directly to the same Beehiiv issue", async () => {
  vi.mocked(recentNewsletterIssues).mockResolvedValueOnce([issue]);
  const $ = load(renderToStaticMarkup(await NewsletterPage()));
  expect(metadata.alternates?.canonical).toBe("/newsletter");
  expect($("[data-nl-card]").attr("href")).toBe(issue.url);
  expect($("[data-nl-card]").text()).toContain(issue.title);
  expect($("time").text()).toBe("Dec 29, 2026");
  expect($("a[href^='/newsletter/']")).toHaveLength(0);
  expect($(`a[href="${NEWSLETTER_ARCHIVE}"]`)).toHaveLength(1);
  const schema = JSON.parse($("script[type='application/ld+json']").text())["@graph"][0];
  expect(schema.mainEntity.numberOfItems).toBe(1);
  expect(schema.mainEntity.itemListElement[0].item).toMatchObject({
    name: issue.title, url: issue.url, datePublished: $("time").attr("datetime"),
  });
});

test("signup and the full archive remain available without a recent list", async () => {
  vi.mocked(recentNewsletterIssues).mockResolvedValueOnce([]);
  const html = renderToStaticMarkup(await NewsletterPage());
  const $ = load(html);
  expect($("form input[type='email']")).toHaveLength(1);
  expect($("button[type='submit']").text()).toContain("Subscribe");
  expect($("a[href='https://weekendmvp.beehiiv.com/archive']").text()).toContain("full archive");
  expect($("#newsletter-grid")).toHaveLength(0);
  expect(html).not.toMatch(/ItemList|twice-daily|2 emails a day|AM \+ PM daily|\d+ sends/i);
});
