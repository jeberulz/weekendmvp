import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import schema from "./schema";

const articleFields = schema.tables.articles.validator.fields;

/** Full `articles` document validator (table fields + system fields). */
const articleDoc = v.object({
  ...articleFields,
  _id: v.id("articles"),
  _creationTime: v.number(),
});

function findBySlug(ctx: QueryCtx, slug: string) {
  return ctx.db
    .query("articles")
    .withIndex("by_slug", (q) => q.eq("slug", slug))
    .unique();
}

/** Look up a single article by slug. Returns null when not found. */
export const bySlug = query({
  args: { slug: v.string() },
  returns: v.union(articleDoc, v.null()),
  handler: (ctx, { slug }) => findBySlug(ctx, slug),
});

/** All articles, newest first by publishedAt (optionally capped). */
export const list = query({
  args: { limit: v.optional(v.number()) },
  returns: v.array(articleDoc),
  handler: async (ctx, { limit }) => {
    const q = ctx.db.query("articles").withIndex("by_publishedAt").order("desc");
    return limit !== undefined ? await q.take(limit) : await q.collect();
  },
});

/** Minimal projection for sitemap.xml generation. */
export const allForSitemap = query({
  args: {},
  returns: v.array(
    v.object({ slug: v.string(), publishedAt: v.optional(v.number()) }),
  ),
  handler: async (ctx) => {
    const all = await ctx.db
      .query("articles")
      .withIndex("by_publishedAt")
      .order("desc")
      .collect();
    return all.map(({ slug, publishedAt }) => ({ slug, publishedAt }));
  },
});

function revalidateArticle(ctx: MutationCtx, slug: string) {
  return ctx.scheduler.runAfter(0, internal.revalidate.run, {
    tags: [`article:${slug}`, "articles"],
  });
}

/** Check the slug and insert in one transaction so a release never patches a competing write. */
export const insertBySlug = internalMutation({
  args: articleFields,
  returns: v.id("articles"),
  handler: async (ctx, args) => {
    if (await findBySlug(ctx, args.slug)) {
      throw new Error(`Article slug already exists: ${args.slug}`);
    }
    const id = await ctx.db.insert("articles", args);
    await revalidateArticle(ctx, args.slug);
    return id;
  },
});

/**
 * Insert-or-patch an article by slug (seed pipeline + future editor).
 * Schedules a Next.js cache revalidation for `article:<slug>` + `articles`.
 */
export const upsertBySlug = internalMutation({
  args: articleFields,
  returns: v.id("articles"),
  handler: async (ctx, args) => {
    const existing = await findBySlug(ctx, args.slug);
    let id;
    if (existing) {
      await ctx.db.patch(existing._id, args);
      id = existing._id;
    } else {
      id = await ctx.db.insert("articles", args);
    }
    await revalidateArticle(ctx, args.slug);
    return id;
  },
});
