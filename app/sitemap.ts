import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { fetchQuery } from "convex/nextjs";
import { api } from "@/convex/_generated/api";

import { STARTER_DATE_MODIFIED } from "@/app/(marketing)/5-to-9-starter/dates";
import { WAITLIST_DATE_MODIFIED } from "@/app/(marketing)/grok-bot-masterclass/dates";
import { BUILDER_DATE_MODIFIED } from "@/app/(marketing)/guides/5-to-9-builder/dates";
import { AUDIENCE_SLUGS } from "@/app/ideas-for/[audience]/page";
import { COLLECTION_SLUGS } from "@/app/ideas/[slug]/collection";
import { PROBLEM_SLUGS } from "@/app/solve/[problem]/page";
import { resourcePath, resources } from "@/content/resources/catalog";
import { resourceCollectionKeys } from "@/content/resources/taxonomy";
import { LEGAL_DOCS } from "@/lib/legal/content";
import { MEMBERSHIP_LEGAL_APPROVED } from "@/lib/legal/status";
import {
  listMdxFrontmatter,
  loadIdeaPublishedAtMap,
} from "@/lib/sitemap-data";
import { readWorkshopAvailability } from "@/lib/live/availability";
import { hubScheduleAt } from "@/lib/live/hub";
import { readLiveClockMs } from "@/lib/live/now";
import { workshopPath } from "@/lib/live/workshop-links";
import { SITE } from "@/lib/seo";

const BUILD_WITH_SLUGS = [
  "bolt",
  "claude",
  "claude-code",
  "cursor",
  "lovable",
  "no-code",
  "replit",
  "v0",
  "windsurf",
];

type Entry = MetadataRoute.Sitemap[number];

function entry(
  pathname: string,
  opts: {
    lastModified?: number | Date;
    changeFrequency?: Entry["changeFrequency"];
    priority?: number;
  } = {},
): Entry {
  // Only emit lastmod when we have a real content date. Request-time "now"
  // for every hub/idea trains Google to ignore the field (WP17).
  const lastModified =
    opts.lastModified instanceof Date
      ? opts.lastModified
      : typeof opts.lastModified === "number"
        ? new Date(opts.lastModified)
        : undefined;

  return {
    url: `${SITE}${pathname}`,
    ...(lastModified ? { lastModified } : {}),
    changeFrequency: opts.changeFrequency ?? "weekly",
    priority: opts.priority,
  };
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const [ideas, articles, newsletters, ideaDates, publications, availability] = await Promise.all([
    listMdxFrontmatter("content/ideas"),
    listMdxFrontmatter("content/articles"),
    listMdxFrontmatter("content/newsletter-pages"),
    loadIdeaPublishedAtMap(),
    // On backend failure, omit idea entries rather than listing removed pages.
    fetchQuery(api.editorial.public.listing, {}).catch(() => null),
    readWorkshopAvailability().catch(() => null),
  ]);

  const schedule = availability && hubScheduleAt(readLiveClockMs(), undefined, undefined, availability);
  const workshops = schedule ? [...schedule.bookable, ...schedule.announced] : [];

  const rootPages: Entry[] = [
    entry("/", { priority: 1.0, changeFrequency: "weekly" }),
    entry("/startup-ideas", { priority: 0.95, changeFrequency: "daily" }),
    entry("/articles", { priority: 0.9, changeFrequency: "weekly" }),
    entry("/resources", { priority: 0.85, changeFrequency: "weekly" }),
    ...resourceCollectionKeys.map((collection) => entry(`/resources/${collection}`)),
    ...resources.filter((resource) => !("canonicalPath" in resource)).map((resource) =>
      entry(resourcePath(resource), { changeFrequency: "monthly" }),
    ),
    entry("/newsletter", { priority: 0.9, changeFrequency: "daily" }),
    entry("/starter-kit", { priority: 0.85, changeFrequency: "monthly" }),
    entry("/5-to-9-starter", {
      priority: 0.85,
      changeFrequency: "monthly",
      lastModified: new Date(STARTER_DATE_MODIFIED),
    }),
    entry("/guides/5-to-9-builder", {
      priority: 0.85,
      changeFrequency: "monthly",
      lastModified: new Date(BUILDER_DATE_MODIFIED),
    }),
    entry("/proof-of-work", { priority: 0.85, changeFrequency: "monthly" }),
    entry("/grok-bot-masterclass", {
      priority: 0.85,
      changeFrequency: "monthly",
      lastModified: new Date(WAITLIST_DATE_MODIFIED),
    }),
    entry("/shipable", { priority: 0.85, changeFrequency: "weekly" }),
    entry("/live", { priority: 0.85, changeFrequency: "weekly" }),
    ...workshops.map(({ id }) => entry(workshopPath(id), { priority: 0.8 })),
    entry("/live/48-hours", { priority: 0.85, changeFrequency: "weekly" }),
    entry("/live/build-along", { priority: 0.85, changeFrequency: "weekly" }),
    entry("/john-iseghohi", { priority: 0.8, changeFrequency: "monthly" }),
    entry("/about", { priority: 0.7, changeFrequency: "monthly" }),
    entry("/privacy-policy", {
      priority: 0.3,
      changeFrequency: "yearly",
    }),
    // WP64-S9: the Terms and refund policy join once approved; drafts 404 in production.
    ...(MEMBERSHIP_LEGAL_APPROVED
      ? LEGAL_DOCS.map((doc) => entry(doc.path, { priority: 0.3, changeFrequency: "yearly" }))
      : []),
  ];

  const editorialBySlug = new Map(publications?.map((row) => [row.slug, row]) ?? []);
  const ideaPages: Entry[] = publications === null ? [] : ideas
    .filter((i) => editorialBySlug.get(i.slug)?.state !== "removed")
    .map((i) =>
      entry(`/ideas/${i.slug}`, {
      // Idea MDX is body-only (slug/title); publish dates live in the manifest.
      lastModified: (Date.parse(editorialBySlug.get(i.slug)?.updatedAt ?? "") || undefined) ?? ideaDates.get(i.slug) ?? i.publishedAt,
      changeFrequency: "monthly",
      priority: 0.8,
      }),
    );
  if (publications) {
    const legacySlugs = new Set(ideas.map((idea) => idea.slug));
    for (const row of publications) {
      if (row.state !== "released" || legacySlugs.has(row.slug)) continue;
      ideaPages.push(entry(`/ideas/${row.slug}`, {
        lastModified: Date.parse(row.updatedAt),
        changeFrequency: "monthly",
        priority: 0.8,
      }));
    }
  }

  const articlePages: Entry[] = articles.map((a) =>
    entry(`/articles/${a.slug}`, {
      lastModified: a.publishedAt,
      changeFrequency: "monthly",
      priority: 0.7,
    }),
  );

  const newsletterPages: Entry[] = newsletters.map((n) =>
    entry(`/newsletter/${n.slug}`, {
      lastModified: n.publishedAt,
      changeFrequency: "monthly",
      priority: 0.6,
    }),
  );

  const audienceHubs: Entry[] = AUDIENCE_SLUGS.map((slug) =>
    entry(`/ideas-for/${slug}`, {
      changeFrequency: "weekly",
      priority: 0.75,
    }),
  );

  const buildWithHubs: Entry[] = BUILD_WITH_SLUGS.map((slug) =>
    entry(`/build-with/${slug}`, {
      changeFrequency: "weekly",
      priority: 0.75,
    }),
  );

  const solveHubs: Entry[] = PROBLEM_SLUGS.map((slug) =>
    entry(`/solve/${slug}`, {
      changeFrequency: "weekly",
      priority: 0.7,
    }),
  );

  const collectionHubs: Entry[] = COLLECTION_SLUGS.map((slug) =>
    entry(`/ideas/${slug}`, {
      changeFrequency: "weekly",
      priority: 0.7,
    }),
  );

  return [
    ...rootPages,
    ...ideaPages,
    ...articlePages,
    ...newsletterPages,
    ...audienceHubs,
    ...buildWithHubs,
    ...solveHubs,
    ...collectionHubs,
  ];
}
