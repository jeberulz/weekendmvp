import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load } from "cheerio";
import { RatingDisclosure, UnscoredRating } from "../../components/ideas/RatingDisclosure";
import { expect, test } from "vitest";
import { projectRatingContext } from "../../lib/editorial/domain/public-ratings";
import { cardRatingContext, RATING_DIMENSIONS } from "../../lib/ideas/rating-context";
import { renderComposition } from "../../lib/pain-engine/composition";
import { compositionFixture } from "../pain-engine/fixtures/supplied-composition";

const { packet, draft } = compositionFixture();
const rationale = "A shop manually checks the proof. The frequency of the check is unknown.";
const reference = packet.findings[0];
function revision(version: 2 | 3) {
  const assessment = { score: 5, rationale, findingIds: [reference.id], ...(version === 3 && { confidence: "moderate" }) };
  return renderComposition(packet, {
    ...draft, version, scorecard: {
      status: "rated", opportunity: assessment, pain: assessment, timing: assessment, builder_confidence: assessment,
    },
  });
}

test("supplied cards preserve reviewed rationales, receipts and the separately recorded level of confidence", () => {
  const { markdown, metadata: { scores } } = revision(2);
  const context = projectRatingContext({ markdown, scores, releasedAt: 42, confidenceByDimension: { timing: "low" } });
  expect(context).toEqual({
    method: "editorial", releasedAt: 42, ratings: Object.keys(RATING_DIMENSIONS).map(dimension => ({
      dimension, rationale, sources: [reference.url], ...(dimension === "timing" && { confidence: "low" }),
    })),
  });
  const latest = revision(3);
  const authored = projectRatingContext({ markdown: latest.markdown, scores: latest.metadata.scores });
  expect(authored?.ratings?.map(rating => rating.confidence)).toEqual(Array(4).fill("moderate"));
});

test("a mismatched or unsafe evidence block never claims to explain the card", () => {
  const { markdown, metadata: { scores } } = revision(2);
  expect(projectRatingContext({ markdown, scores: { ...scores!, timing: 0 } })).toEqual({ method: "unrecorded" });
  expect(projectRatingContext({ markdown: markdown.replaceAll(reference.url, "javascript:alert%281%29"), scores }))
    .toEqual({ method: "unrecorded" });
  expect(projectRatingContext({ markdown })).toBeUndefined();
});

test("withheld scores retain the reviewed reason without placeholder values", () => {
  const reason = "The reports give no evidence about timing.";
  const article = renderComposition(packet, { ...draft, version: 3, scorecard: { status: "unscored", reason } });
  expect(projectRatingContext({ markdown: article.markdown, scores: article.metadata.scores }))
    .toEqual({ method: "editorial", withheldReason: reason });
});

test("historical cards describe the recorded origin and publication date, with no fabricated rationale or confidence", () => {
  const base = { scores: { opportunity: 7, pain: 5, timing: 5, builder_confidence: 8 }, publishedAt: 1234 };
  expect(cardRatingContext({ ...base, source: "engine:fixture" })).toEqual({ method: "research-engine", publishedAt: 1234 });
  expect(cardRatingContext({ ...base, source: "ideabrowser:1234" })).toEqual({ method: "ideabrowser", publishedAt: 1234 });
  expect(cardRatingContext(base)).toEqual({ method: "unrecorded", publishedAt: 1234 });
  expect(cardRatingContext({})).toBeUndefined();
});

test("only matching published discovery dials identify the heuristic method", () => {
  const markdown = "## Market Research\n\n### Scorecard\n\nVerdict: **PIVOT** — composite 5/10. Opportunity 7/10 (High), Problem 5/10 (Mixed), Feasibility 8/10 (High), Why Now 3/10 (Low).";
  const scores = { opportunity: 7, pain: 5, timing: 3, builder_confidence: 8 };
  expect(projectRatingContext({ markdown, scores })).toEqual({ method: "discovery" });
  expect(projectRatingContext({ markdown, scores: { ...scores, timing: 4 } })).toEqual({ method: "unrecorded" });
});

test("the disclosure shows the approved caveat, source link, date and confidence without opening the article", () => {
  const { markdown, metadata: { scores } } = revision(2);
  const context = projectRatingContext({ markdown, scores, releasedAt: Date.UTC(2026, 10, 30), confidenceByDimension: { timing: "low" } });
  const page = load(renderToStaticMarkup(createElement(RatingDisclosure, { context })));
  expect(page("summary").text()).toBe("About these research scores");
  expect(page("details").attr("open")).toBeUndefined();
  expect(page("time").attr("datetime")).toBe("2026-11-30");
  expect(page("time").parent().text()).toContain("Revision published");
  const timing = page("dt").filter((_, el) => page(el).text() === "Timing").next("dd");
  expect(timing.text()).toContain(rationale);
  expect(timing.text()).toContain("Evidence confidence · low");
  expect(timing.find("a").attr("href")).toBe(reference.url);
  const withheld = renderToStaticMarkup(createElement(UnscoredRating, { context: { method: "editorial", withheldReason: "No timing evidence." } }));
  expect(withheld).toContain("No timing evidence.");
});
