import { ConvexError, v, type Infer } from "convex/values";
import type { EditorialMetadata } from "../../lib/editorial/contracts/metadata";
import type { QueryCtx } from "../_generated/server";

const confidence = v.optional(v.union(v.literal("low"), v.literal("moderate"), v.literal("high")));
export const ratingAnnotationValidator = v.object({
  artifactHash: v.string(),
  confidenceByDimension: v.object({
    opportunity: confidence,
    pain: confidence,
    timing: confidence,
    builder_confidence: confidence,
  }),
});
export type RatingAnnotation = Infer<typeof ratingAnnotationValidator>;

export function validateRatingAnnotation(
  annotation: RatingAnnotation, artifactHash: string, scores: EditorialMetadata["scores"],
) {
  const dimensions = Object.keys(annotation.confidenceByDimension) as Array<keyof RatingAnnotation["confidenceByDimension"]>;
  if (annotation.artifactHash !== artifactHash || !dimensions.length ||
      !dimensions.every(dimension => typeof scores?.[dimension] === "number")) {
    throw new ConvexError({ code: "INVALID_INPUT", message: "The rating annotation must identify scored dimensions of the exact reviewed artifact." });
  }
}

/** Only the exact reviewed revision may project an operator's archived annotation. */
export async function ratingAnnotationForRevision(ctx: Pick<QueryCtx, "db">, revisionId: string, artifactHash: string) {
  const record = await ctx.db.query("editorial_supplied_research")
    .withIndex("by_revisionId", q => q.eq("revisionId", revisionId)).unique();
  return record?.artifactHash === artifactHash && record.ratingAnnotation?.artifactHash === artifactHash
    ? record.ratingAnnotation : null;
}
