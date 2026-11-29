export const RATING_DIMENSIONS = {
  opportunity: "Opportunity",
  pain: "Pain",
  timing: "Timing",
  builder_confidence: "Builder confidence",
} as const;
export type RatingDimension = keyof typeof RATING_DIMENSIONS;
export type RatingConfidence = "low" | "moderate" | "high";
export type RatingScores = Record<RatingDimension, number>;

export type RatingBasis = {
  dimension: RatingDimension;
  rationale: string;
  sources: string[];
  confidence?: RatingConfidence;
};

export type RatingContext = {
  method: "catalogue" | "editorial" | "discovery" | "research-engine" | "ideabrowser" | "unrecorded";
  sourceBodyHash?: string;
  assessedAt?: number;
  rubricVersion?: "catalogue-v1";
  publishedAt?: number;
  releasedAt?: number;
  ratings?: RatingBasis[];
  withheldReason?: string;
};

/** Only the recorded origin and date travel to the client for historical scores. */
export function cardRatingContext(idea: {
  scores?: object | null;
  ratingContext?: RatingContext;
  publishedAt?: number;
  source?: string;
}): RatingContext | undefined {
  if (idea.ratingContext) return idea.ratingContext;
  if (!idea.scores) return undefined;
  const source = idea.source?.split(":")[0];
  const method = source === "engine" ? "research-engine"
    : source === "pain-engine" ? "discovery"
    : source === "ideabrowser" || source === "ideabrowser-public" ? "ideabrowser"
    : "unrecorded";
  return { method, ...(Number.isFinite(idea.publishedAt) && { publishedAt: idea.publishedAt }) };
}
