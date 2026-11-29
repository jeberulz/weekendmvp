import { RATING_DIMENSIONS, type RatingBasis, type RatingConfidence, type RatingContext, type RatingDimension, type RatingScores } from "../../ideas/rating-context";
import { splitSections } from "./structure";

function parseRating(line: string, scores: RatingScores, dimension: RatingDimension, supplemental?: RatingConfidence): RatingBasis | null {
  const prefix = `- ${RATING_DIMENSIONS[dimension]} ${scores[dimension]}/10. `;
  if (!line.startsWith(prefix)) return null;
  const text = line.slice(prefix.length);
  const citationStart = text.indexOf(" [");
  if (citationStart < 1) return null;
  let rationale = text.slice(0, citationStart);
  const links = text.slice(citationStart + 1);
  const citations = [...links.matchAll(/\[([^\]\s]+)\]\((https?:\/\/[^\s()]+)\)/g)];
  if (!citations.length || citations.length > 4 || citations.map(([link]) => link).join(" ") !== links) return null;
  const sources: string[] = [];
  for (const [, label, href] of citations) {
    try {
      const url = new URL(href);
      if (url.hostname !== label || url.username || url.password) return null;
      sources.push(href);
    } catch {
      return null;
    }
  }
  const confidenceMatch = / Confidence: (low|moderate|high)\.$/.exec(rationale);
  const confidence = confidenceMatch?.[1] as RatingConfidence | undefined;
  if (confidenceMatch) rationale = rationale.slice(0, confidenceMatch.index);
  if (!rationale || rationale.length > 560 || /[<>\[\]`]/.test(rationale)) return null;
  return { dimension, rationale, sources, ...(confidence || supplemental ? { confidence: confidence ?? supplemental } : {}) };
}

/** Extract only the approved score block, once during publication. Free-form
 * articles or disagreements with the metadata keep their numbers and disclose
 * the absence of a matching method. Private receipts and notes never enter a card. */
export function projectRatingContext(input: {
  markdown: string;
  scores?: RatingScores;
  releasedAt?: number;
  confidenceByDimension?: Partial<Record<RatingDimension, RatingConfidence>>;
}): RatingContext | undefined {
  const sections = splitSections(input.markdown).blocks;
  const competition = sections.find((section) => section.key === "competition")?.body;
  const dates = Number.isFinite(input.releasedAt) ? { releasedAt: input.releasedAt } : {};
  const scores = input.scores;
  if (!scores) {
    const reason = competition?.match(/(?:^|\n)\*\*Research ratings withheld\.\*\* ([^\n]{1,560})$/)?.[1];
    return reason ? { method: "editorial", withheldReason: reason, ...dates } : undefined;
  }
  const scoreBlock = competition?.split("\n\n### Research ratings\n\nEditorial estimates on a ten-point scale.\n\n");
  if (scoreBlock?.length === 2) {
    const lines = scoreBlock[1].trim().split("\n");
    const dimensions = Object.keys(RATING_DIMENSIONS) as RatingDimension[];
    const ratings = dimensions.flatMap((dimension, i) => {
      const rating = parseRating(lines[i] ?? "", scores, dimension, input.confidenceByDimension?.[dimension]);
      return rating ? [rating] : [];
    });
    if (lines.length === dimensions.length && ratings.length === dimensions.length) return { method: "editorial", ratings, ...dates };
  }
  const market = sections.find((section) => section.key === "market")?.body;
  // Discovery's writer prints its original four dials in this exact order.
  const dials = market?.match(/^### Scorecard\n\nVerdict: \*\*(?:BUILD|PIVOT|PASS)\*\* — composite [\d.]+\/10\. Opportunity (\d+)\/10 \([^\n)]+\), Problem (\d+)\/10 \([^\n)]+\), Feasibility (\d+)\/10 \([^\n)]+\), Why Now (\d+)\/10 \([^\n)]+\)\./m);
  if (dials && [scores.opportunity, scores.pain, scores.builder_confidence, scores.timing].every((score, i) => Number(dials[i + 1]) === score)) {
    return { method: "discovery", ...dates };
  }
  return { method: "unrecorded", ...dates };
}
