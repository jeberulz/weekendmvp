/**
 * Unit tests for the public-row projection in convex/editorial/publication.ts
 * (WP112-S1). The projection is pure, so the scores copy is tested without a
 * full Convex release fixture.
 */
import { describe, expect, test } from "vitest";

import { projectPublicIdeaRow } from "../../convex/editorial/publication";
import { saveDraftPatchSchema } from "../../lib/editorial/contracts/commands";

const base = {
  slug: "product-show-alternatives-place",
  title: "Alternatives to Google Products",
  description: "Alternatives to Google Products — Elsewhere, a weekend-buildable tool.",
  publishedAt: 1795890000000,
  category: "saas",
  buildTime: "10",
  revenueGoal: "5k-month",
  tools: ["claude", "cursor", "v0"],
  audiences: ["solo-founders", "weekend-builders"],
  markdown: "## The Problem\n\nSome problem prose.",
};

describe("projectPublicIdeaRow — scores (WP112-S1)", () => {
  test("copies the four research scores to the public row when the revision carries them", () => {
    const row = projectPublicIdeaRow({
      ...base,
      scores: { opportunity: 8, pain: 3, timing: 3, builder_confidence: 4 },
    });
    expect(row.scores).toEqual({
      opportunity: 8,
      pain: 3,
      timing: 3,
      builder_confidence: 4,
    });
    expect(row.category).toBe("saas");
    expect(row.bodyMode).toBe("convex");
    expect(row.editorialVisibility).toBe("live");
    expect(row.body).toBe(base.markdown);
  });

  test("leaves the row unscored when the revision carries no scores", () => {
    const row = projectPublicIdeaRow(base);
    expect(row).not.toHaveProperty("scores");
    expect(row.category).toBe("saas");
  });
});

describe("panel-saved metadata round-trips to the public row (WP113)", () => {
  // A full valid metadata object: the schema requires highlights/og keys (nullable).
  const metadataBase = {
    description: base.description,
    category: base.category,
    buildTime: base.buildTime,
    revenueGoal: base.revenueGoal,
    tools: base.tools,
    audiences: base.audiences,
    highlights: null,
    og: null,
  };

  test("a saveDraft patch carrying scores parses and the projection copies them", () => {
    // The panel autosave sends exactly this patch shape; the schema must not strip the scores.
    const patch = saveDraftPatchSchema.parse({
      metadata: {
        ...metadataBase,
        scores: { opportunity: 8, pain: 3, timing: 3, builder_confidence: 4 },
      },
    });
    expect(patch.metadata?.scores).toEqual({ opportunity: 8, pain: 3, timing: 3, builder_confidence: 4 });
    const row = projectPublicIdeaRow({ ...base, scores: patch.metadata?.scores });
    expect(row.scores).toEqual({ opportunity: 8, pain: 3, timing: 3, builder_confidence: 4 });
  });

  test("a saveDraft patch without scores leaves the row unscored", () => {
    const patch = saveDraftPatchSchema.parse({ metadata: metadataBase });
    expect(patch.metadata).not.toHaveProperty("scores");
    const row = projectPublicIdeaRow({ ...base, scores: patch.metadata?.scores });
    expect(row).not.toHaveProperty("scores");
  });
});
