import { MDX_BODY_HASHES } from "../lib/ideas/body-hashes.generated";
import type { Doc } from "./_generated/dataModel";

export type ScoreInput = Pick<Doc<"ideas">, "scores"> &
  Partial<Pick<Doc<"ideas">, "slug" | "ratingContext" | "bodyMode">>;

/** A Git-deployed MDX edit becomes visible before its next research run. */
export function withCurrentRatings<T extends ScoreInput>(row: T): T {
  if (
    !row.slug ||
    row.bodyMode !== "mdx" ||
    row.ratingContext?.method !== "catalogue" ||
    row.ratingContext.sourceBodyHash === MDX_BODY_HASHES[row.slug]
  )
    return row;
  return {
    ...row,
    scores: undefined,
    ratingContext: {
      method: "catalogue",
      withheldReason: "The article changed since its last evidence assessment.",
    },
  };
}

export function publicIdea(idea: Doc<"ideas">) {
  const { body: _body, provenance: _provenance, ...preview } = withCurrentRatings(idea);
  void _body;
  void _provenance;
  return preview;
}
