/**
 * Server-side mapping from Convex idea rows to the public list shape (WP56).
 *
 * Art and the N° library number come from `ideas/manifest.json`, the same
 * source the homepage index uses, so a number on a hub matches the number on
 * the homepage. Ideas missing from the manifest (engine publications) simply
 * render without art or a number.
 */
import { cardRatingContext } from "@/lib/ideas/rating-context";
import type { IdeaDoc } from "@/components/hubs/hub-data";
import { categoryName, normalizeCategorySlug, toolName } from "@/components/ideas/idea-meta";
import type { PublicIdea } from "@/components/public/types";
import { hasOgArt, liveIdeas, ogArtPath, publishOrder } from "@/lib/home/library";
import { hasEditorialOgArt } from "@/lib/og/editorial-art";
import { manifestIdeas } from "./library";

type ManifestEntry = { no: number; art: boolean };

let lookup: Map<string, ManifestEntry> | null = null;

function manifestLookup(): Map<string, ManifestEntry> {
  if (lookup) return lookup;
  lookup = new Map(
    publishOrder(liveIdeas(manifestIdeas())).map((idea, i) => [idea.slug, { no: i + 1, art: hasOgArt(idea) }]),
  );
  return lookup;
}

export { publicLibraryTotal } from "./library";

export function toPublicIdea(idea: IdeaDoc): PublicIdea {
  const entry = manifestLookup().get(idea.slug);
  const category = normalizeCategorySlug(idea.category);
  const s = idea.scores;
  const score = s
    ? Math.round(((s.opportunity + s.pain + s.timing + s.builder_confidence) / 4) * 10) / 10
    : null;
  // Editorial ideas have no manifest entry, so no checked-in art. A live
  // editorial idea with a Recraft-composed OG PNG checked into
  // `public/image/og/idea/<slug>.png` uses it (WP114); one without a PNG
  // gets the dynamic branded OG card (WP112-S2) instead of the placeholder
  // band; legacy ideas without art keep art: null.
  const isLiveEditorial = idea.bodyMode === "convex" && idea.editorialVisibility === "live";
  const editorialArt = isLiveEditorial && hasEditorialOgArt(idea.slug) ? ogArtPath(idea.slug) : null;
  return {
    slug: idea.slug,
    title: idea.title,
    description: idea.description,
    category,
    categoryName: category ? categoryName(category) : "",
    buildTime: Number(idea.buildTime) || 0,
    revenueGoal: idea.revenueGoal ?? "",
    tools: (idea.tools ?? []).slice(0, 3).map(toolName),
    scores: s
      ? { opportunity: s.opportunity, pain: s.pain, timing: s.timing, builder_confidence: s.builder_confidence }
      : null,
    score,
    ratingContext: idea.editorialVisibility === "removed" ? undefined : cardRatingContext(idea),
    libraryNo: entry?.no ?? null,
    art: isLiveEditorial
      ? editorialArt ?? `/ideas/${idea.slug}/opengraph-image`
      : entry?.art ? ogArtPath(idea.slug) : null,
  };
}

export function toPublicIdeas(ideas: readonly IdeaDoc[]): PublicIdea[] {
  return ideas.map(toPublicIdea);
}
