import { v, type Infer } from "convex/values";
import { RATING_DIMENSIONS, type RatingContext } from "../lib/ideas/rating-context";
import { MDX_BODY_HASHES } from "../lib/ideas/body-hashes.generated";
import { IDEA_SLUG_SET } from "../lib/idea-slugs.generated";
import { publicHttpUrlSchema } from "../lib/editorial/contracts/primitives";
import { hashCanonical, sha256Hex } from "../lib/editorial/domain/hash";
import { internalQuery, internalMutation, type QueryCtx, type MutationCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { publicIdea } from "./currentRatings";
import { toIdeaCard } from "./platform/ideaCards";
import { internal } from "./_generated/api";
import { syncIdeaFacets } from "./ideaFacets";
import { inMemberCatalogue } from "./platform/catalogPolicy";
import { ratingContextValidator, ratingScoresValidator } from "./ratingContext";

const rating = v.object({
  dimension: v.union(
    v.literal("opportunity"),
    v.literal("pain"),
    v.literal("timing"),
    v.literal("builder_confidence"),
  ),
  rationale: v.string(),
  sources: v.array(v.string()),
  confidence: v.union(v.literal("low"), v.literal("moderate"), v.literal("high")),
});
const itemValidator = v.object({
  slug: v.string(),
  inputHash: v.string(),
  stateHash: v.string(),
  assessment: v.object({
    scores: v.union(ratingScoresValidator, v.null()),
    checkedAt: v.number(),
    ratings: v.array(rating),
    withheldReason: v.optional(v.string()),
  }),
  evidence: v.array(v.object({ url: v.string(), excerpt: v.string() })),
});
type Item = Infer<typeof itemValidator>;
type Idea = Doc<"ideas">;
type Db = Pick<QueryCtx, "db">;

function bodyDigest(row: Idea) {
  return row.bodyMode === "mdx"
    ? (MDX_BODY_HASHES[row.slug] ?? null)
    : typeof row.body === "string"
      ? sha256Hex(row.body)
      : null;
}
async function fingerprint(row: Idea, bodyHash: string | null, releaseId: string | null) {
  return hashCanonical({
    id: row._id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    summary: row.summary,
    source: row.source,
    researchLevel: row.researchLevel,
    provenance: row.provenance,
    category: row.category,
    tools: row.tools,
    buildTime: row.buildTime,
    audiences: row.audiences,
    revenueGoal: row.revenueGoal,
    applicationCategory: row.applicationCategory,
    publishedAt: row.publishedAt,
    bodyMode: row.bodyMode,
    bodyHash,
    releaseId,
  });
}
function valuesHash(row: Pick<Idea, "scores" | "ratingContext">) {
  return hashCanonical({ scores: row.scores ?? null, context: row.ratingContext ?? null });
}
/** Retain a migrated assessment across metadata-only writes. A changed article
 * is due for reassessment and cannot recover scores from an old seed file. */
export async function carryCatalogueScores(ctx: Db, row: Idea, next: Idea, releaseId: string | null) {
  const head = await currentHead(ctx, row.slug);
  if (row.ratingContext?.method !== "catalogue")
    return head && !row.ratingContext ? { scores: undefined } : {};
  const hash = await fingerprint(next, await bodyDigest(next), releaseId);
  if (head?.inputHash === hash) return { scores: row.scores, ratingContext: row.ratingContext };
  return releaseId ? {} : { scores: undefined, ratingContext: undefined };
}

async function describe(ctx: Db, row: Idea) {
  if (!inMemberCatalogue(row.slug, row.editorialVisibility)) return null;
  const pointer = await ctx.db
    .query("editorial_public_pointers")
    .withIndex("by_slug", (q) => q.eq("slug", row.slug))
    .unique();
  if (pointer || row.editorialVisibility === "live") {
    if (pointer?.state !== "released" || !pointer.releaseId || row.editorialVisibility !== "live")
      return null;
  } else if (!IDEA_SLUG_SET.has(row.slug)) return null;
  const bodyHash = await bodyDigest(row);
  const inputHash = await fingerprint(row, bodyHash, pointer?.releaseId ?? null);
  const head = await currentHead(ctx, row.slug);
  const member = toIdeaCard(row, false);
  const preview = publicIdea(row);
  return {
    readerCheck: {
      member: {
        scores: member.scores,
        ratingContext: member.ratingContext ?? null,
        score: member.score,
        hasArt: member.hasArt,
      },
      public: { scores: preview.scores ?? null, ratingContext: preview.ratingContext ?? null },
    },
    slug: row.slug,
    title: row.title,
    description: row.description,
    source: row.source ?? null,
    bodyMode: row.bodyMode,
    body: row.body ?? null,
    bodyHash,
    inputHash,
    stateHash: await valuesHash(row),
    scores: row.scores ?? null,
    ratingContext: row.ratingContext ?? null,
    preserve: row.ratingContext?.method === "editorial",
    stale: row.ratingContext?.method === "catalogue" && head?.inputHash !== inputHash,
  };
}
function currentHead(ctx: Db, slug: string) {
  return ctx.db
    .query("catalogue_scorecard_heads")
    .withIndex("by_slug", (q) => q.eq("slug", slug))
    .unique();
}
function ledger(ctx: Db, runId: string, slug: string) {
  return ctx.db
    .query("catalogue_scorecard_runs")
    .withIndex("by_run_slug", (q) => q.eq("runId", runId).eq("slug", slug))
    .unique();
}
function idea(ctx: Db, slug: string) {
  return ctx.db
    .query("ideas")
    .withIndex("by_slug", (q) => q.eq("slug", slug))
    .unique();
}
export const inventory = internalQuery({
  args: { cursor: v.union(v.string(), v.null()), limit: v.number() },
  returns: v.object({
    items: v.array(
      v.object({
        slug: v.string(),
        title: v.string(),
        description: v.string(),
        source: v.union(v.string(), v.null()),
        bodyMode: v.union(v.literal("mdx"), v.literal("convex")),
        body: v.union(v.string(), v.null()),
        bodyHash: v.union(v.string(), v.null()),
        inputHash: v.string(),
        stateHash: v.string(),
        scores: v.union(ratingScoresValidator, v.null()),
        ratingContext: v.union(ratingContextValidator, v.null()),
        preserve: v.boolean(),
        stale: v.boolean(),
        readerCheck: v.object({
          member: v.object({
            scores: v.union(ratingScoresValidator, v.null()),
            ratingContext: v.union(ratingContextValidator, v.null()),
            score: v.union(v.number(), v.null()),
            hasArt: v.boolean(),
          }),
          public: v.object({
            scores: v.union(ratingScoresValidator, v.null()),
            ratingContext: v.union(ratingContextValidator, v.null()),
          }),
        }),
      }),
    ),
    cursor: v.union(v.string(), v.null()),
    done: v.boolean(),
  }),
  handler: async (ctx, { cursor, limit }) => {
    if (!Number.isInteger(limit) || limit < 1 || limit > 25) throw Error("Expected page size 1–25.");
    const page = await ctx.db
      .query("ideas")
      .paginate({ cursor, numItems: limit, maximumBytesRead: 2_000_000 });
    const rows = await Promise.all(page.page.map((row) => describe(ctx, row)));
    return {
      items: rows.filter((row) => row !== null),
      cursor: page.isDone ? null : page.continueCursor,
      done: page.isDone,
    };
  },
});
export const modelEligible = internalQuery({
  args: { slug: v.string(), inputHash: v.string() },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const row = await idea(ctx, args.slug);
    const current = row && (await describe(ctx, row));
    return !!current && !current.preserve && current.inputHash === args.inputHash;
  },
});

function validText(text: string, max: number) {
  return !!text.trim() && text.length <= max && !/[\u0000-\u0008]/.test(text);
}
function checked(item: Item, now: number): RatingContext {
  const a = item.assessment;
  if (!Number.isSafeInteger(a.checkedAt) || a.checkedAt < Date.UTC(2020, 0, 1) || a.checkedAt > now + 60_000)
    throw Error("Invalid assessment date.");
  const context = { method: "catalogue", rubricVersion: "catalogue-v1", assessedAt: a.checkedAt } as const;
  if (item.evidence.length > 32) throw Error("Too many evidence receipts.");
  const urls = new Set<string>();
  for (const evidence of item.evidence) {
    const u = new URL(evidence.url);
    if (
      !publicHttpUrlSchema.safeParse(evidence.url).success ||
      u.protocol !== "https:" ||
      u.port ||
      [...u.searchParams.keys()].some((k) => /token|key|secret|signature|password/i.test(k)) ||
      !validText(evidence.excerpt, 2000)
    )
      throw Error("Invalid evidence receipt.");
    urls.add(evidence.url);
  }
  if (a.scores === null) {
    if (a.ratings.length || !a.withheldReason || !validText(a.withheldReason, 560))
      throw Error("Missing withholding reason.");
    return { ...context, withheldReason: a.withheldReason };
  }
  if (
    a.withheldReason !== undefined ||
    Object.values(a.scores).some((n) => !Number.isInteger(n) || n < 0 || n > 10) ||
    a.ratings.length !== 4 ||
    new Set(a.ratings.map((r) => r.dimension)).size !== 4
  )
    throw Error("Incomplete four-axis assessment.");
  for (const r of a.ratings) {
    if (
      !validText(r.rationale, 560) ||
      r.sources.length < 1 ||
      r.sources.length > 4 ||
      new Set(r.sources).size !== r.sources.length ||
      !r.sources.every((url) => urls.has(url))
    )
      throw Error("Missing rating evidence.");
  }
  const citedHosts = new Set(
    a.ratings.flatMap((r) => r.sources.map((url) => new URL(url).hostname.replace(/^www\./, ""))),
  );
  if (citedHosts.size < 2) throw Error("A numeric assessment requires independent sources.");
  return {
    ...context,
    ratings: Object.keys(RATING_DIMENSIONS).map((dim) => a.ratings.find((r) => r.dimension === dim)!),
  };
}
function checkBatch(runId: string, slugs: string[]) {
  if (
    !/^[a-zA-Z0-9:_./-]{1,128}$/.test(runId) ||
    slugs.length < 1 ||
    slugs.length > 10 ||
    new Set(slugs).size !== slugs.length
  )
    throw Error("Invalid scorecard batch.");
}
async function refresh(ctx: MutationCtx, slugs: string[]) {
  if (slugs.length)
    await ctx.scheduler.runAfter(0, internal.revalidate.run, {
      tags: ["ideas", ...slugs.map((slug) => "idea:" + slug)],
    });
}
const resultValidator = v.object({
  items: v.array(
    v.object({
      slug: v.string(),
      status: v.union(
        v.literal("preserved"),
        v.literal("stale"),
        v.literal("duplicate"),
        v.literal("rolled_back"),
        v.literal("applied"),
        v.literal("skipped"),
      ),
    }),
  ),
});

export const apply = internalMutation({
  args: { runId: v.string(), items: v.array(itemValidator) },
  returns: resultValidator,
  handler: async (ctx, { runId, items }) => {
    checkBatch(
      runId,
      items.map((i) => i.slug),
    );
    const results: Infer<typeof resultValidator>["items"] = [];
    const changed: string[] = [];
    for (const item of items) {
      const slug = item.slug;
      const ratingContext = checked(item, Date.now());
      const row = await idea(ctx, slug);
      const current = row && (await describe(ctx, row));
      if (!row || !current || current.preserve) {
        results.push({ slug, status: current?.preserve ? "preserved" : "skipped" });
        continue;
      }
      const previous = await ledger(ctx, runId, slug);
      const requestHash = await hashCanonical(item);
      const head = await currentHead(ctx, slug);
      if (previous) {
        if (previous.requestHash !== requestHash) throw Error("Run ID reused for a different assessment.");
        const same =
          head?.runId === runId &&
          current.inputHash === item.inputHash &&
          current.stateHash === previous.appliedStateHash;
        results.push({ slug, status: previous.rolledBack ? "rolled_back" : same ? "duplicate" : "stale" });
        continue;
      }
      if (current.inputHash !== item.inputHash || current.stateHash !== item.stateHash) {
        results.push({ slug, status: "stale" });
        continue;
      }
      if (row.bodyMode === "mdx" && current.bodyHash) ratingContext.sourceBodyHash = current.bodyHash;
      const scores = item.assessment.scores ?? undefined;
      const patch = { scores, ratingContext };
      await ctx.db.insert("catalogue_scorecard_runs", {
        runId,
        slug,
        ideaId: row._id,
        inputHash: current.inputHash,
        requestHash,
        appliedStateHash: await valuesHash(patch),
        priorScores: current.stale ? null : current.scores,
        priorContext: current.stale ? null : current.ratingContext,
        priorRun:
          row.ratingContext?.method === "catalogue" && head?.inputHash === current.inputHash
            ? head.runId
            : null,
        evidence: item.evidence,
        rolledBack: false,
      });
      const pointer = { slug, runId, inputHash: current.inputHash };
      if (head) await ctx.db.replace("catalogue_scorecard_heads", head._id, pointer);
      else await ctx.db.insert("catalogue_scorecard_heads", pointer);
      await ctx.db.patch("ideas", row._id, patch);
      await syncIdeaFacets(ctx, { ...row, scores });
      changed.push(slug);
      results.push({ slug, status: "applied" });
    }
    await refresh(ctx, changed);
    return { items: results };
  },
});
export const rollback = internalMutation({
  args: { runId: v.string(), slugs: v.array(v.string()) },
  returns: resultValidator,
  handler: async (ctx, { runId, slugs }) => {
    checkBatch(runId, slugs);
    const results: Infer<typeof resultValidator>["items"] = [];
    const changed: string[] = [];
    for (const slug of slugs) {
      const record = await ledger(ctx, runId, slug);
      if (!record || record.rolledBack) {
        results.push({ slug, status: record ? "rolled_back" : "skipped" });
        continue;
      }
      const head = await currentHead(ctx, slug);
      const row = await ctx.db.get("ideas", record.ideaId);
      const current = row && (await describe(ctx, row));
      if (
        !row ||
        !current ||
        head?.runId !== runId ||
        current.inputHash !== record.inputHash ||
        current.stateHash !== record.appliedStateHash
      ) {
        results.push({ slug, status: "stale" });
        continue;
      }
      const scores = record.priorScores ?? undefined;
      await ctx.db.patch("ideas", row._id, { scores, ratingContext: record.priorContext ?? undefined });
      await ctx.db.patch("catalogue_scorecard_runs", record._id, { rolledBack: true });
      if (record.priorRun) {
        const prior = await ledger(ctx, record.priorRun, slug);
        if (!prior) throw Error("Missing previous scorecard run.");
        await ctx.db.patch("catalogue_scorecard_heads", head._id, {
          runId: prior.runId,
          inputHash: prior.inputHash,
        });
      } else await ctx.db.delete("catalogue_scorecard_heads", head._id);
      await syncIdeaFacets(ctx, { ...row, scores });
      results.push({ slug, status: "rolled_back" });
      changed.push(slug);
    }
    await refresh(ctx, changed);
    return { items: results };
  },
});
