import { compile } from "@mdx-js/mdx";
import { describe, expect, it } from "vitest";

import { clusterFindings } from "../../lib/pain-engine/cluster";
import { writeDraft } from "../../lib/pain-engine/writer";
import type { PainFinding } from "../../lib/pain-engine/types";

const CANONICAL_HEADINGS = [
  "## The Problem",
  "## The Solution",
  "## Market Research",
  "## Competitive Landscape",
  "## Business Model",
  "## Recommended Tech Stack",
  "## AI Prompts to Build This",
  "## Sources",
];

function findings(): PainFinding[] {
  return [
    {
      source: "reddit",
      url: "https://www.reddit.com/r/smallbusiness/comments/fixture1/",
      title: "I spend 3 hours every Friday doing invoices by hand and I hate it",
      text: "I spend 3 hours every Friday doing invoices by hand and I hate it. I copy amounts from emails into a spreadsheet, then into my invoicing tool, and every time I make a typo I have to chase the client. I wish there was a tool that just did it.",
      context: "r/smallbusiness · u/fixture-founder",
      date: "2026-11-01",
      agreementCount: 214,
      quote: "I spend 3 hours every Friday doing invoices by hand and I hate it.",
    },
    {
      source: "hacker-news",
      url: "https://news.ycombinator.com/item?id=40000001",
      title: "Invoicing is the worst part of freelancing",
      text: "Invoicing is the worst part of freelancing. Every month I waste a whole afternoon copying line items from emails into invoices. I would pay for a tool that turns an email thread into an invoice.",
      context: "Hacker News · fixture-user",
      date: "2026-10-28",
      agreementCount: 96,
      quote: "I would pay for a tool that turns an email thread into an invoice.",
    },
    {
      source: "github-issues",
      url: "https://github.com/example/billing/issues/42",
      title: "Feature request: generate invoice from email thread",
      text: "Feature request: generate invoice from email thread. Our team manually copies amounts from client emails into invoices every week. It is tedious and error-prone. I would pay for an add-on that did this automatically.",
      context: "GitHub issue · @fixture-dev",
      date: "2026-10-20",
      agreementCount: 58,
      quote: "It is tedious and error-prone.",
    },
  ];
}

describe("writeDraft — house MDX format", () => {
  const [cluster] = clusterFindings(findings());
  const draft = writeDraft(cluster);

  it("uses the exact eight headings in canonical order", () => {
    const positions = CANONICAL_HEADINGS.map((h) => draft.mdx.indexOf(h));
    for (const pos of positions) expect(pos).toBeGreaterThanOrEqual(0);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it("has slug + title frontmatter and deliberately no engine:true marker", () => {
    expect(draft.mdx.startsWith(`---\nslug: "${draft.slug}"\ntitle: "`)).toBe(true);
    expect(draft.mdx).not.toContain("engine: true");
  });

  it("includes the How it works list under The Solution", () => {
    expect(draft.mdx).toContain("**How it works:**");
  });

  it("quotes only real evidence, with links to the sources", () => {
    expect(draft.mdx).toContain("I spend 3 hours every Friday doing invoices by hand and I hate it.");
    expect(draft.mdx).toContain("https://www.reddit.com/r/smallbusiness/comments/fixture1/");
    expect(draft.mdx).toContain("https://news.ycombinator.com/item?id=40000001");
  });

  it("invents no market stats and no competitor pricing (WP112-S4: no 'we found nothing' framing in the published copy)", () => {
    expect(draft.mdx).not.toMatch(/\$\d+(\.\d+)?\s*(billion|million)/i);
    expect(draft.mdx).not.toContain("TAM");
    // The absence is recorded in the review record (draft.gaps), not
    // narrated to the reader as an empty section.
    expect(draft.mdx).not.toContain("No market sizing was found");
    expect(draft.mdx).not.toContain("No competitor pricing was verified");
    expect(draft.mdx).not.toContain("deliberate omission");
    expect(draft.mdx).not.toContain("Before publish");
    expect(draft.gaps.join(" ")).toContain("market sizing");
    expect(draft.gaps.join(" ")).toContain("competitor pricing");
  });

  it("labels proposed pricing as a proposal to test, without reviewer meta-commentary (WP112-S4)", () => {
    expect(draft.mdx).toContain("Proposed");
    expect(draft.mdx).toContain("pricing to test with early buyers");
    expect(draft.mdx).not.toContain("an assumption, not observed market data");
    expect(draft.mdx).not.toContain("For the reviewer");
    expect(draft.mdx).not.toContain("hypothesis to test");
  });

  it("reports word count as an editorial measurement", () => {
    const words = draft.mdx.split(/\s+/).filter(Boolean).length;
    expect(draft.manifestRow.provenance).toMatchObject({
      wordCount: words,
      researchMode: "pain-engine",
      auditPassed: false,
    });
    expect(draft.manifestRow.researchLevel).toBe("standard");
  });

  it("distinguishes one unendorsed report from corroborated demand, regardless of length", () => {
    const evidence = {
      ...findings()[0], title: "A broken button", text: "My button broke. ".repeat(800),
      quote: "My button broke.", agreementCount: 0,
    };
    const [cluster] = clusterFindings([evidence]);
    const single = writeDraft(cluster);
    expect(single.mdx).toContain("1 report from 1 platform");
    expect(single.mdx).toContain("Recorded interactions: 0");
    expect(single.mdx).not.toMatch(/different people|recurring:|repeated complaints|reports agree|coping with spreadsheets|pain is live/i);
    expect(single.manifestRow.researchLevel).toBe("standard");
  });

  it("counts multiple reports on one platform without asserting independence", () => {
    const second = { ...findings()[0], url: "https://example.org/another-report" };
    const [cluster] = clusterFindings([findings()[0], second]);
    const samePlatform = writeDraft(cluster);
    expect(samePlatform.mdx).toContain("2 reports from 1 platform");
    expect(samePlatform.mdx).toContain(second.url);
    expect(samePlatform.mdx).not.toMatch(/different people|different source|unconnected|independently|repeated complaints/i);
  });

  it("builds a manifest row in the exact manifest shape", () => {
    expect(draft.manifestRow.source).toBe(`pain-engine:${draft.slug}`);
    expect(draft.manifestRow.category).toBe("fintech");
    expect(draft.manifestRow.tools).toEqual(["claude", "cursor", "v0"]);
    expect(Array.isArray(draft.manifestRow.audiences)).toBe(true);
    expect((draft.manifestRow.audiences as string[]).length).toBeGreaterThanOrEqual(2);
    const scores = draft.manifestRow.scores as Record<string, number>;
    for (const key of ["opportunity", "pain", "timing", "builder_confidence"]) {
      expect(scores[key]).toBeGreaterThanOrEqual(1);
      expect(scores[key]).toBeLessThanOrEqual(10);
    }
    expect((draft.manifestRow.og as { status: string }).status).toBe("draft");
    expect(draft.manifestRow.publishedAt).toBeUndefined();
  });

  it("flags gaps instead of inventing missing evidence", () => {
    expect(draft.gaps.length).toBeGreaterThanOrEqual(2);
    expect(draft.gaps.join(" ")).toContain("market sizing");
    expect(draft.costUsd).toBe(0);
  });

  it("keeps the real quote in highlights within the 190-char limit", () => {
    const highlights = draft.manifestRow.highlights as { problemQuote: string };
    expect(highlights.problemQuote.length).toBeLessThanOrEqual(190);
  });
});

describe("writeDraft — source text is escaped for MDX", () => {
  it("compiles MDX from a finding with braces, HTML and link-breaking text", async () => {
    const tricky: PainFinding = {
      source: "github-issues",
      url: "https://github.com/example/billing/issues/42",
      title: "Invoicing breaks on { unfinished JSON",
      text: "Invoicing breaks on { unfinished JSON and <div> markup. I spend hours fixing invoices by hand and I hate it. I would pay for a tool that did it.",
      context: "GitHub issue · @fixture-dev [team]",
      date: "2026-10-20",
      agreementCount: 58,
      quote: "Invoicing breaks on { unfinished JSON — see <div> example ] here.",
    };
    const [cluster] = clusterFindings([...findings(), tricky]);
    const draft = writeDraft(cluster);
    // The raw evidence stays verbatim in the review record…
    expect(draft.evidence.some((f) => f.text.includes("{ unfinished JSON"))).toBe(true);
    expect(draft.evidence.some((f) => f.text.includes("<div>"))).toBe(true);
    // …while the MDX renders it as text and still compiles.
    expect(draft.mdx).toContain("\\{ unfinished JSON");
    expect(draft.mdx).toContain("\\<div>");
    await expect(compile(draft.mdx)).resolves.toBeDefined();
  });
});

describe("writeDraft — category best-match + no reviewer language (WP112-S3/S4)", () => {
  // Reproduces the Alternatives cluster's word pattern: a software-tool
  // idea whose evidence includes one App Store review mentioning the
  // "My Fitness Pal app" (the single "fitness" keyword that used to claim
  // the whole cluster for health).
  function alternativesFindings(): PainFinding[] {
    return [
      {
        source: "hacker-news",
        url: "https://news.ycombinator.com/item?id=40000002",
        title: "Alternatives to Google products",
        text: "I want alternatives to Google products. Every Google app feels bloated and I cannot find a simple tool that does one job well. The product should be a focused software tool, not a platform.",
        context: "Hacker News · fixture-user",
        date: "2026-11-01",
        agreementCount: 1673,
        quote: "I want alternatives to Google products.",
      },
      {
        source: "app-store",
        url: "https://itunes.apple.com/us/review?id=341232718&type=Purple%20Software",
        title: "My Fitness Pal app is disappointing",
        text: "I logged in and this is what you give me now. So disappointing. I have used the My Fitness Pal app for over 10 years and the new version is worse.",
        context: "App Store review · MollieDogMom · 1 star",
        date: "2026-10-15",
        agreementCount: 1273,
        quote: "I have used the My Fitness Pal app for over 10 years.",
      },
    ];
  }

  it("categorises a software-tool idea as saas, not health, when one incidental word matches health (WP112-S3)", () => {
    const [cluster] = clusterFindings(alternativesFindings());
    const draft = writeDraft(cluster);
    expect(draft.manifestRow.category).toBe("saas");
  });

  it("still categorises a genuinely health cluster as health (WP112-S3)", () => {
    const healthFindings: PainFinding[] = [
      {
        source: "reddit",
        url: "https://www.reddit.com/r/fitness/comments/fixture2/",
        title: "My sleep and posture are wrecked by my desk setup",
        text: "My sleep is terrible and my posture is wrecked. I need a health app that tracks sleep and posture and reminds me to move. My clinic said the same.",
        context: "r/fitness · u/fixture-patient",
        date: "2026-11-01",
        agreementCount: 300,
        quote: "My sleep is terrible and my posture is wrecked.",
      },
      {
        source: "hacker-news",
        url: "https://news.ycombinator.com/item?id=40000003",
        title: "Sleep tracking is still broken",
        text: "Sleep tracking is still broken. Every health app I try gets sleep wrong and the fitness data is noisy. I want a simple health tool for sleep and recovery.",
        context: "Hacker News · fixture-user",
        date: "2026-10-28",
        agreementCount: 120,
        quote: "Sleep tracking is still broken.",
      },
    ];
    const [cluster] = clusterFindings(healthFindings);
    const draft = writeDraft(cluster);
    expect(draft.manifestRow.category).toBe("health");
  });

  it("emits no reviewer meta-commentary and no empty sections (WP112-S4)", () => {
    const [cluster] = clusterFindings(alternativesFindings());
    const draft = writeDraft(cluster);
    const leaked = [
      "What is NOT proven",
      "For the reviewer",
      "hypothesis to test",
      "dates as supplied by the sources",
      "No market sizing was found",
      "No competitor pricing was verified",
      "No real prices were found",
      "deliberate omission",
      "Before publish",
      "an assumption, not observed market data",
    ];
    for (const phrase of leaked) expect(draft.mdx).not.toContain(phrase);
    // No prices in the evidence → the Value ladder section is omitted
    // entirely rather than published as a "no ladder to show" note.
    expect(draft.mdx).not.toContain("### Value ladder");
    // The gaps stay in the review record for the reviewer, not the page.
    expect(draft.gaps.length).toBeGreaterThanOrEqual(1);
    expect(draft.notProven.length).toBeGreaterThanOrEqual(1);
    // The canonical sections are still all present.
    for (const heading of CANONICAL_HEADINGS) expect(draft.mdx).toContain(heading);
  });
});
