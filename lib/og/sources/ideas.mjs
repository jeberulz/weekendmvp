import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const DEFAULT_MANIFEST = join(process.cwd(), 'ideas/manifest.json');
const DEFAULT_ACCENT = 'lime';

export async function listIdeas({ manifestPath = DEFAULT_MANIFEST } = {}) {
  const raw = await readFile(manifestPath, 'utf8');
  const manifest = JSON.parse(raw);
  if (!Array.isArray(manifest.ideas)) {
    throw new Error(`manifest at ${manifestPath} has no "ideas" array`);
  }
  return manifest.ideas.map((idea) => {
    const og = idea.og ?? {};
    const subject = og.subject ?? idea.description ?? idea.title;
    const accent = og.accent ?? DEFAULT_ACCENT;
    return {
      slug: idea.slug,
      title: idea.title,
      subject,
      accent,
      surface: 'idea',
      outputPath: `image/og/idea/${idea.slug}.png`,
      status: og.status
    };
  });
}

/**
 * Build a generator item for an editorial (Convex) idea (WP114).
 *
 * Editorial ideas are NOT in ideas/manifest.json, so the generator cannot
 * discover them. The operator passes the idea's og inputs (read from the
 * Convex publication metadata) via --editorial-file. The output path
 * matches the legacy layout, so the listing and detail page pick the PNG
 * up via hasEditorialOgArt. The manifest status write is a no-op for an
 * editorial slug (it is not in the manifest).
 */
export function editorialItem({ slug, title, subject, accent }) {
  if (typeof slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new Error('Invalid editorial thumbnail slug.');
  }
  return {
    slug,
    title,
    subject: subject ?? title,
    accent: accent ?? DEFAULT_ACCENT,
    surface: 'idea',
    outputPath: `image/og/idea/${slug}.png`,
    status: undefined
  };
}

/** Read editorial items from a JSON file: an array of {slug, title, subject, accent}. */
export async function listEditorialItems({ filePath }) {
  const raw = await readFile(filePath, 'utf8');
  const parsed = JSON.parse(raw);
  const list = Array.isArray(parsed) ? parsed : parsed.ideas;
  if (!Array.isArray(list)) {
    throw new Error(`editorial file at ${filePath} must be a JSON array of {slug, title, subject, accent}`);
  }
  return list.map((entry) => editorialItem(entry));
}
