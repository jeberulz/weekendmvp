import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { IdeaScorecard } from "../../components/ideas/IdeaScorecard";
import { legacyScoreProse } from "../../lib/ideas/legacy-score-prose";
import { RATING_DIMENSIONS, type RatingBasis, type RatingDimension } from "../../lib/ideas/rating-context";

test("detail displays the four catalogue values with their evidence and assessment date", () => {
  const ratings: RatingBasis[] = (Object.keys(RATING_DIMENSIONS) as RatingDimension[]).map(dimension => ({
    dimension, confidence: "moderate", sources: ["https://example.test/observation"],
    rationale: `The recorded observation informs ${dimension}.`,
  }));
  const html = renderToStaticMarkup(<IdeaScorecard idea={{
    publishedAt: 0,
    scores: { opportunity: 4, pain: 6, timing: 0, builder_confidence: 8 },
    ratingContext: { method: "catalogue", assessedAt: Date.UTC(2026, 10, 29), ratings },
  }} />);
  expect(html).toContain("0<span");
  expect(html).toContain("Evidence assessed");
  expect(html).toContain("2026-11-29");
  expect(html.match(/https:\/\/example.test\/observation/g)).toHaveLength(4);
  for (const rating of ratings) expect(html).toContain(rating.rationale);
});

test("a withheld assessment shows the evidence gap and its own date without manufactured numbers", () => {
  const html = renderToStaticMarkup(<IdeaScorecard idea={{ publishedAt: 0, ratingContext: {
    method: "catalogue", withheldReason: "No dated buyer observations for Timing.", assessedAt: Date.UTC(2026, 9, 11),
  } }} />);
  expect(html).toContain("Insufficient evidence");
  expect(html).toContain("No dated buyer observations for Timing.");
  expect(html).toContain("2026-10-11");
  expect(html).not.toContain("out of 10");
});

test("only the standalone old summary is suppressed; embedded and quoted examples survive", () => {
  const old = "Research via community sources. Opportunity score 9/10, pain score 9/10, timing score 9/10.";
  const prose = "Our source put pain at 6/10 years ago.";
  const example = ["~~~text", old, "~~~"].join("\n");
  const result = legacyScoreProse([old, "", prose, "", example].join("\n"));
  expect(result.markdown).toBe(["", prose, "", example].join("\n"));
  expect(result.hasHistoricalRatings).toBe(true);
  expect(legacyScoreProse(example).hasHistoricalRatings).toBe(false);
});

test("pending legacy cards explain why numbers and a research date are absent", () => {
  const html = renderToStaticMarkup(<IdeaScorecard idea={{ publishedAt: 0 }} />);
  expect(html).toContain("Research assessment pending");
  expect(html).toContain("no completed scorecard or recorded assessment date");
  expect(html).not.toContain("<time");
});

test("recognizes a discovery-generated score block and preserves its surrounding market evidence", () => {
  const discovery = "### Scorecard\n\nVerdict: **PIVOT** — composite 4.5/10. Opportunity 4/10 (Weak), Problem 8/10 (Strong), Feasibility 6/10 (Good), Why Now 3/10 (Poor). Two reports mentioned a workaround.";
  const next = "Reports collected in August.";
  expect(legacyScoreProse(discovery + "\n\n" + next).markdown.trim()).toBe(next);
  const unrelated = "### Scorecard\n\nThe customer rates their own performance.";
  expect(legacyScoreProse(unrelated).markdown).toBe(unrelated);
});
