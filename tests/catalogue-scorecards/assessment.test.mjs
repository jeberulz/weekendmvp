// @vitest-environment node
import { expect, test } from "vitest";
import {
  assessIdea,
  collectSources,
  sha,
  validateCandidate,
  archiveSources,
  researchLinks,
} from "../../lib/catalogue-scorecards/assessment.mjs";

const idea = {
  slug: "proof",
  title: "Print proof signoff",
  description: "Confirm a print job before using the press.",
};
const body =
  "## Sources\n\n[Shop](https://shop.test/policies) and [Press](https://print.test/signoff)";
const excerpts = [
  "We repeat the plate check with every new print proof.",
  "The new press cannot start without written proof signoff.",
];
const sources = [
  "https://shop.test/policies",
  "https://print.test/signoff",
].map((url, i) => ({
  url,
  id: "s" + (i + 1),
  text: excerpts[i],
  status: "fetched",
}));
const candidate = {
  status: "rated",
  ratings: ["opportunity", "pain", "timing", "builder_confidence"].map(
    (dimension, i) => ({
      dimension,
      rationale:
        "The plant follows a documented approval process before operating the press.",
      confidence: "low",
      score: 5,
      citations: [{ id: sources[i % 2].id, excerpt: excerpts[i % 2] }],
    }),
  ),
};
test("validates exact excerpts, dimensions and separate sources", () => {
  expect(validateCandidate(candidate, sources).evidence).toHaveLength(2);
  expect(() =>
    validateCandidate(candidate, [
      { ...sources[0], text: "unrelated" },
      sources[1],
    ]),
  ).toThrow(/quotation/);
  expect(() =>
    validateCandidate(
      { ...candidate, ratings: [...candidate.ratings].reverse() },
      sources,
    ),
  ).toThrow(/dimensions/);
  expect(() =>
    validateCandidate(candidate, [
      sources[0],
      { ...sources[1], url: sources[0].url },
    ]),
  ).toThrow(/independently/);
});
test("published legacy numbers and product links cannot become independent evidence", () => {
  expect(
    researchLinks(
      "9/10 [page](https://www.weekendmvp.app/ideas/proof) [original](https://print.test/a?token=xyz)",
    ),
  ).toEqual([]);
  const record = {
    contractVersion: 2,
    mode: "live",
    brief: { slug: "proof" },
    evidence: {
      accepted: [
        {
          sourceUrl: sources[0].url,
          excerpt: "bad",
          excerptSha256: sha("correct"),
        },
      ],
    },
  };
  expect(archiveSources(record, "proof")).toEqual([]);
});
test("requires an independent positive check before returning grades; defers operational failures", async () => {
  const fetcher = async (url) => sources.find((s) => s.url === url);
  const discover = async () => [];
  const run = (passes) =>
    assessIdea({
      idea,
      body,
      model: async (phase) =>
        JSON.stringify(
          phase === "assess"
            ? candidate
            : {
                passes,
                reason:
                  "The exact passages support this print shop assessment.",
              },
        ),
      fetcher,
      discover,
    });
  expect(await run(true)).toMatchObject({
    status: "rated",
    assessment: { scores: { timing: 5 } },
  });
  expect(await run(false)).toMatchObject({ status: "deferred" });
  expect(
    await assessIdea({ idea, body, model: null, fetcher, discover }),
  ).toMatchObject({ status: "deferred" });
  expect(
    await assessIdea({
      idea,
      body,
      fetcher: async () => ({ status: "unavailable" }),
      discover,
    }),
  ).toMatchObject({ status: "deferred" });
  expect(
    await assessIdea({ idea, body: "No external receipts.", discover }),
  ).toMatchObject({ status: "withheld" });
});
test("finds and fetches additional evidence for older articles without research links", async () => {
  const result = await collectSources(
    idea,
    "No previous sources",
    null,
    async (url) => sources.find((s) => s.url === url),
    async () => sources.map((s) => s.url),
  );
  expect(result.sources).toHaveLength(2);
});

test("public readback inspects the scorecard in the actual article", async () => {
  const { verifyScorecardPage } =
    await import("../../lib/catalogue-scorecards/verify-page.mjs");
  const reason = "This buyer needs a documented timing trigger.";
  const html =
    '<section aria-label="Idea research scorecard"><details>' +
    reason +
    "</details></section>";
  await verifyScorecardPage(
    "proof",
    { scores: null, withheldReason: reason },
    async () => new Response(html),
  );
});

test("only correctly archived and dated source receipts support scoring", () => {
  const sourceUrl = sources[0].url,
    retrievedAt = "2025-01-01T00:00:00Z";
  const item = {
    sourceUrl,
    excerpt: excerpts[0],
    retrievedAt,
    excerptSha256: sha(excerpts[0]),
  };
  const receipt = {
    url: sourceUrl,
    status: "read",
    retrievedAt,
    textSha256: sha("whole page"),
  };
  const record = {
    contractVersion: 2,
    mode: "live",
    brief: { slug: "proof" },
    evidence: { accepted: [item], sources: [receipt] },
  };
  expect(archiveSources(record, "proof")).toHaveLength(1);
  expect(
    archiveSources(
      {
        ...record,
        evidence: {
          ...record.evidence,
          sources: [{ ...receipt, status: "unavailable" }],
        },
      },
      "proof",
    ),
  ).toEqual([]);
});
test("permanently gone sources and temporary HTTP failures have different outcomes", async () => {
  const discover = async () => [];
  const run = (status) =>
    assessIdea({
      idea,
      body,
      discover,
      fetcher: async () => ({
        status: "unavailable",
        reason: "HTTP " + status,
      }),
    });
  expect(await run(404)).toMatchObject({ status: "withheld" });
  expect(await run(429)).toMatchObject({ status: "deferred" });
});

test("retries malformed critic output once and preserves the evidence packet", async () => {
  const prompts = [];
  const result = await assessIdea({
    idea,
    body,
    discover: async () => [],
    fetcher: async (url) => sources.find((s) => s.url === url),
    model: async (phase, prompt) => {
      if (phase === "assess") return JSON.stringify(candidate);
      prompts.push(JSON.parse(prompt));
      return prompts.length === 1
        ? "invalid"
        : JSON.stringify({
            passes: false,
            reason: "No independent timing evidence.",
          });
    },
  });
  expect(prompts).toHaveLength(2);
  expect(prompts[1]).toEqual({
    ...prompts[0],
    previousFormatError: "invalid JSON",
  });
  expect(result.status).toBe("deferred");
});
