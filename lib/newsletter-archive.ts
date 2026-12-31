import "server-only";

import { cacheLife } from "next/cache";
import { z } from "zod";

const PUBLICATION = "https://weekendmvp.beehiiv.com";
export const NEWSLETTER_ARCHIVE = `${PUBLICATION}/archive`;

// "confirmed" can include scheduled and email-only sends. Only accept
// ungated posts available to the whole publication on the public website.
const publicPost = z.object({
  status: z.literal("confirmed"),
  platform: z.enum(["web", "both"]),
  audience: z.literal("free"),
  hidden_from_feed: z.literal(false),
  enforce_gated_content: z.literal(false),
  web_targets: z.tuple([
    z.object({ action: z.literal("include"), receiver_type: z.literal("Publication") }),
  ]),
  publish_date: z.number().int().positive(),
  title: z.string().trim().min(1),
  subtitle: z.string().trim().nullish(),
  slug: z.string().regex(/^[a-zA-Z0-9_-]+$/),
  web_url: z.string(),
});

export type NewsletterIssue = {
  title: string;
  description?: string;
  url: string;
  publishedAt: number;
};

function publicIssues(rows: unknown[], now: number): NewsletterIssue[] {
  const issues = new Map<string, NewsletterIssue>();
  for (const row of rows) {
    const result = publicPost.safeParse(row);
    if (!result.success) continue;
    const post = result.data;
    const publishedAt = post.publish_date * 1000;
    const url = `${PUBLICATION}/p/${post.slug}`;
    if (publishedAt > now || post.web_url !== url || issues.has(url)) continue;
    issues.set(url, {
      title: post.title,
      description: post.subtitle || undefined,
      url,
      publishedAt,
    });
  }
  return [...issues.values()].sort((a, b) => b.publishedAt - a.publishedAt).slice(0, 6);
}

/** Cache only the public projection. The full hosted archive is always linked. */
export async function recentNewsletterIssues(): Promise<NewsletterIssue[]> {
  "use cache";
  cacheLife("hours");

  const key = process.env.BEEHIIV_API_KEY?.trim();
  const publication = process.env.BEEHIIV_PUBLICATION_ID?.trim();
  if (!key || !publication) return [];

  // Leave room for scheduled and email-only sends without paginating.
  const query = new URLSearchParams({
    status: "confirmed",
    audience: "free",
    hidden_from_feed: "false",
    order_by: "publish_date",
    direction: "desc",
    limit: "25",
  });
  try {
    const response = await fetch(
      `https://api.beehiiv.com/v2/publications/${encodeURIComponent(publication)}/posts?${query}`,
      {
        headers: { Authorization: `Bearer ${key}` },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(4000),
      },
    );
    if (response.status !== 200) {
      console.warn("[newsletter] Beehiiv posts unavailable", response.status);
      return [];
    }
    const body = JSON.parse(await response.text());
    return Array.isArray(body?.data) ? publicIssues(body.data, Date.now()) : [];
  } catch {
    console.warn("[newsletter] Could not load Beehiiv posts");
    return [];
  }
}
