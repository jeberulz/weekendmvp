/**
 * Tests for lib/public/ideas.ts toPublicIdea (WP112-S2).
 *
 * A live editorial idea has no manifest entry, so it used to get art: null
 * (the pink placeholder band). It now gets the dynamic branded OG card URL.
 * Legacy ideas without manifest art keep art: null.
 */
import { describe, expect, test } from "vitest";

import type { IdeaDoc } from "../../components/hubs/hub-data";
import { toPublicIdea } from "../../lib/public/ideas";

function ideaDoc(patch: Partial<IdeaDoc>): IdeaDoc {
  return {
    _id: "test-id" as IdeaDoc["_id"],
    _creationTime: 1795890000000,
    slug: "product-show-alternatives-place",
    title: "Alternatives to Google Products",
    description: "Alternatives to Google Products — Elsewhere, a weekend-buildable tool.",
    publishedAt: 1795890000000,
    category: "saas",
    buildTime: "10",
    revenueGoal: "5k-month",
    applicationCategory: "BusinessApplication",
    tools: ["claude", "cursor", "v0"],
    audiences: ["solo-founders", "weekend-builders"],
    bodyMode: "convex",
    body: "## The Problem\n\nSome problem prose.",
    editorialVisibility: "live",
    ...patch,
  } as IdeaDoc;
}

describe("toPublicIdea — editorial OG art (WP112-S2)", () => {
  test("returns the dynamic OG card URL as art for a live editorial idea with no manifest art", () => {
    const idea = toPublicIdea(ideaDoc({}));
    expect(idea.art).toBe("/ideas/product-show-alternatives-place/opengraph-image");
  });

  test("returns the dynamic OG card URL even when the idea carries scores", () => {
    const idea = toPublicIdea(
      ideaDoc({ scores: { opportunity: 8, pain: 3, timing: 3, builder_confidence: 4 } }),
    );
    expect(idea.art).toBe("/ideas/product-show-alternatives-place/opengraph-image");
    expect(idea.scores).toEqual({ opportunity: 8, pain: 3, timing: 3, builder_confidence: 4 });
  });

  test("keeps art null for a removed editorial idea", () => {
    const idea = toPublicIdea(ideaDoc({ editorialVisibility: "removed" }));
    expect(idea.art).toBeNull();
  });

  test("keeps art null for a legacy MDX idea with no manifest art", () => {
    const idea = toPublicIdea(
      ideaDoc({
        slug: "some-legacy-idea-not-in-manifest",
        bodyMode: "mdx",
        editorialVisibility: undefined,
      }),
    );
    expect(idea.art).toBeNull();
  });
});
