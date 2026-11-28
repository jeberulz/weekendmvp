import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

import {
  IDEA_META_MAX,
  IDEA_TITLE_MAX,
  SUMMARY_WORD_MIN,
  buildPublicIdeaPreview,
  ideaDocumentTitle,
  ideaMetaDescription,
  sectionTeasers,
} from "../../lib/ideas/public-preview";

function mdxBody(slug: string): string {
  const raw = readFileSync(`content/ideas/${slug}.mdx`, "utf8");
  return raw.replace(/^---[\s\S]*?---\n/, "");
}

describe("idea public preview", () => {
  test("document titles stay within the SERP budget and prefer description for short stubs", () => {
    const short = ideaDocumentTitle(
      "QuickBooks Escape Ramp",
      "A flat-fee service that migrates small businesses off sunsetting QuickBooks Desktop to Xero, Zoho, or FreshBooks with penny-accurate, guaranteed data fidelity.",
    );
    expect(short.length).toBeLessThanOrEqual(IDEA_TITLE_MAX);
    expect(short.endsWith(" | Weekend MVP")).toBe(true);
    expect(short.startsWith("QuickBooks Escape Ramp")).toBe(false);
    expect(short).toContain("flat-fee");

    const long = ideaDocumentTitle(
      "Plain-English DMARC Monitoring for Agencies and Small Businesses",
      "Find out why client email lands in spam and get the exact DNS fix in plain English.",
    );
    expect(long.length).toBeLessThanOrEqual(IDEA_TITLE_MAX);
    expect(long).toContain("DMARC");
  });

  test("meta descriptions clamp to 160 characters from existing copy", () => {
    const meta = ideaMetaDescription("x".repeat(200));
    expect(meta.length).toBeLessThanOrEqual(IDEA_META_MAX);
  });

  test("quickbooks public preview has summary, research teasers, prompts and no invented filler keys", () => {
    const description =
      "A flat-fee service that migrates small businesses off sunsetting QuickBooks Desktop to Xero, Zoho, or FreshBooks with penny-accurate, guaranteed data fidelity.";
    const preview = buildPublicIdeaPreview({
      title: "QuickBooks Escape Ramp",
      description,
      markdown: mdxBody("quickbooks-escape-ramp"),
      audiences: ["small-business-owners", "accountants"],
      buildTime: "48",
    });

    expect(preview.summaryWordCount).toBeGreaterThanOrEqual(SUMMARY_WORD_MIN);
    expect(preview.thinSummary).toBe(false);
    expect(preview.teasers.map((t) => t.heading)).toEqual([
      "The Problem",
      "The Solution",
      "Market Research",
      "Competitive Landscape",
      "Business Model",
      "Recommended Tech Stack",
    ]);
    for (const teaser of preview.teasers) {
      expect(teaser.teaser.length).toBeGreaterThan(20);
    }
    expect(preview.prompts.length).toBeGreaterThanOrEqual(3);
    expect(preview.prompts[0]?.title).toMatch(/Project Setup/i);
    expect(preview.documentTitle.length).toBeLessThanOrEqual(IDEA_TITLE_MAX);
    expect(preview.metaDescription.length).toBeLessThanOrEqual(IDEA_META_MAX);
    // Summary must reuse source text, not invent a market claim.
    expect(preview.summaryParagraphs.join(" ")).toMatch(/QuickBooks/i);
  });

  test("section teasers degrade to empty when markdown is missing", () => {
    expect(sectionTeasers("")).toEqual([]);
    const preview = buildPublicIdeaPreview({
      title: "Thin Idea",
      description: "Only a short description exists for this idea.",
      markdown: "",
    });
    expect(preview.teasers).toEqual([]);
    expect(preview.prompts).toEqual([]);
    expect(preview.thinSummary).toBe(true);
  });

  test("an editorial publication markdown builds the same public preview as a legacy MDX file (WP112-S5)", () => {
    // Mirrors the live Alternatives publication: the markdown lives in
    // Convex (editorial_public_versions), not in a file on disk. The
    // anonymous branch now feeds it to buildPublicIdeaPreview instead of
    // the empty string loadPublicMarkdown returns for a missing file.
    const editorialMarkdown = [
      "## The Problem",
      "",
      "Every Google app feels bloated and I cannot find a simple tool that does one job well. People keep asking for alternatives to Google products, and the same complaint appears again and again: the tools they are forced to use are heavy, slow, and full of features they never asked for. They want a focused alternative that respects their time and does the one job they actually need, without a dashboard full of distractions or a settings page that takes an afternoon to understand.",
      "",
      "## The Solution",
      "",
      "Elsewhere is a focused tool that lists honest alternatives to Google products, one job at a time, with a clear comparison. Instead of a sprawling directory, it starts from the task the person is trying to finish and shows the two or three tools that genuinely fit, with what each one costs, what it does well, and where it falls short. The result is a shortlist a person can act on in minutes, not a research project that eats a weekend.",
      "",
      "## Market Research",
      "",
      "The evidence shows repeated complaints with agreement behind them — thousands of people asking for the same thing independently.",
      "",
      "## Competitive Landscape",
      "",
      "People solve this today with manual work and a patchwork of tools, so the competition for version one is the status quo.",
      "",
      "## Business Model",
      "",
      "Proposed Elsewhere pricing to test with early buyers: a free starter, a solo plan and a team plan.",
      "",
      "## Recommended Tech Stack",
      "",
      "A suggested stack for Elsewhere: Next.js, Postgres and a small AI layer.",
      "",
      "## AI Prompts to Build This",
      "",
      "### Project Setup",
      "",
      "```",
      "Build a Next.js app that lists alternatives to Google products.",
      "```",
      "",
      "## Sources",
      "",
      "- Hacker News · fixture-user",
    ].join("\n");
    const preview = buildPublicIdeaPreview({
      title: "Alternatives to Google Products",
      description: "Alternatives to Google Products — Elsewhere, a weekend-buildable tool.",
      markdown: editorialMarkdown,
      audiences: ["solo-founders", "weekend-builders"],
      buildTime: "10",
      tools: ["claude", "cursor", "v0"],
    });
    // The public summary is the Problem/Solution, not just the description.
    expect(preview.summaryParagraphs.join(" ")).toMatch(/alternatives to Google products/i);
    expect(preview.summaryParagraphs.join(" ")).toMatch(/Elsewhere/);
    expect(preview.thinSummary).toBe(false);
    expect(preview.teasers.map((t) => t.heading)).toEqual([
      "The Problem",
      "The Solution",
      "Market Research",
      "Competitive Landscape",
      "Business Model",
      "Recommended Tech Stack",
    ]);
    for (const teaser of preview.teasers) {
      expect(teaser.teaser.length).toBeGreaterThan(20);
    }
    // The prompts are part of the public summary (legacy behaviour); the
    // full article body is what stays behind the EmailGate.
    expect(preview.prompts.length).toBeGreaterThanOrEqual(1);
  });
});
