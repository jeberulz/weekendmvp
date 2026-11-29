/**
 * Tests for lib/public/ideas.ts toPublicIdea (WP112-S2, WP114).
 *
 * A live editorial idea has no manifest entry, so it used to get art: null
 * (the pink placeholder band). WP112 gave it the dynamic branded OG card URL.
 * WP114: when a Recraft-composed OG PNG is checked into
 * `public/image/og/idea/<slug>.png`, the listing uses that PNG instead; the
 * dynamic card remains only as the fallback for editorial ideas with no PNG.
 * Legacy ideas without manifest art keep art: null.
 */
import { describe, expect, test } from "vitest";

import type { IdeaDoc } from "../../components/hubs/hub-data";
import { toPublicIdea } from "../../lib/public/ideas";
import { hasEditorialOgArt } from "../../lib/og/editorial-art";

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

describe("toPublicIdea — editorial OG art (WP112-S2, WP114)", () => {
  test("returns the Recraft PNG as art for a live editorial idea with a checked-in card", () => {
    const idea = toPublicIdea(ideaDoc({}));
    expect(idea.art).toBe("/image/og/idea/product-show-alternatives-place.png");
  });

  test("returns the Recraft PNG even when the idea carries scores", () => {
    const idea = toPublicIdea(
      ideaDoc({ scores: { opportunity: 8, pain: 3, timing: 3, builder_confidence: 4 } }),
    );
    expect(idea.art).toBe("/image/og/idea/product-show-alternatives-place.png");
    expect(idea.scores).toEqual({ opportunity: 8, pain: 3, timing: 3, builder_confidence: 4 });
  });

  test("falls back to the dynamic OG card URL for a live editorial idea with no PNG", () => {
    const idea = toPublicIdea(
      ideaDoc({ slug: "some-editorial-idea-without-a-card", title: "No Card Yet" }),
    );
    expect(idea.art).toBe("/ideas/some-editorial-idea-without-a-card/opengraph-image");
  });

  test("a released catalogue revision uses current editorial art", () => {
    expect(toPublicIdea(ideaDoc({ slug: "phone-neck-score-app" })).art)
      .toBe("/ideas/phone-neck-score-app/opengraph-image");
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

describe("hasEditorialOgArt (WP114)", () => {
  test("returns true for a slug with a checked-in Recraft PNG", () => {
    expect(hasEditorialOgArt("product-show-alternatives-place")).toBe(true);
  });

  test("returns false for a slug with no PNG", () => {
    expect(hasEditorialOgArt("some-editorial-idea-without-a-card")).toBe(false);
  });

  test("uses the injected existence check instead of the filesystem", () => {
    expect(hasEditorialOgArt("anything", () => true)).toBe(true);
    expect(hasEditorialOgArt("anything", () => false)).toBe(false);
  });
});
