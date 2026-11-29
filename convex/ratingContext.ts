import { v } from "convex/values";
import type { Infer } from "convex/values";
import type { RatingContext } from "../lib/ideas/rating-context";

export const ratingScoresValidator = v.object({
  opportunity: v.number(), pain: v.number(), timing: v.number(), builder_confidence: v.number(),
});

export const ratingContextValidator = v.object({
  method: v.union(v.literal("catalogue"), v.literal("editorial"), v.literal("discovery"), v.literal("research-engine"), v.literal("ideabrowser"), v.literal("unrecorded")),
  sourceBodyHash: v.optional(v.string()),
  assessedAt: v.optional(v.number()),
  rubricVersion: v.optional(v.literal("catalogue-v1")),
  publishedAt: v.optional(v.number()),
  releasedAt: v.optional(v.number()),
  ratings: v.optional(v.array(v.object({
    dimension: v.union(v.literal("opportunity"), v.literal("pain"), v.literal("timing"), v.literal("builder_confidence")),
    rationale: v.string(),
    sources: v.array(v.string()),
    confidence: v.optional(v.union(v.literal("low"), v.literal("moderate"), v.literal("high"))),
  }))),
  withheldReason: v.optional(v.string()),
});

type Assert<T extends true> = T;
export type RatingContextMatches = Assert<
  [RatingContext] extends [Infer<typeof ratingContextValidator>] ?
    [Infer<typeof ratingContextValidator>] extends [RatingContext] ? true : false : false
>;
