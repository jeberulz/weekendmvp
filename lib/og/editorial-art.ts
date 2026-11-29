/**
 * Recraft OG art for editorial (Pain Engine) ideas (WP114).
 *
 * Legacy ideas get their art from `ideas/manifest.json` (`og.status` flipped
 * to "ready" by the generator). Editorial ideas are NOT in the manifest, so
 * there is no manifest status to read. The ground truth for an editorial
 * idea is the checked-in PNG itself: when a Recraft-composed card exists at
 * `public/image/og/idea/<slug>.png`, the listing and the detail page use it;
 * otherwise they fall back to the WP112 dynamic text card.
 *
 * Server-only: this module reads the filesystem. It is imported by the
 * server-side listing mapper (`lib/public/ideas.ts`) and the detail page
 * (`app/ideas/[slug]/page.tsx`), never by client code.
 */
import fs from "node:fs";
import path from "node:path";
import { isKnownIdeaSlug } from "../idea-slugs.generated";

export function editorialOgArtDiskPath(slug: string): string {
  return path.join(process.cwd(), "public", "image", "og", "idea", `${slug}.png`);
}

/** True when a Recraft-composed OG PNG is checked in for this editorial slug. */
export function hasEditorialOgArt(
  slug: string,
  exists: (p: string) => boolean = fs.existsSync,
): boolean {
  return !isKnownIdeaSlug(slug) && exists(editorialOgArtDiskPath(slug));
}
