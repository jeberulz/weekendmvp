/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import { api, internal } from "./_generated/api";
import { withCurrentRatings } from "./currentRatings";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");
const migrate = internal.catalogueScorecards;
const slug = "ai-zoning-intelligence";
const scores = { opportunity: 3, pain: 5, timing: 2, builder_confidence: 8 };
const source = "https://example.org/report";
const secondSource = "https://example.com/alternative";
const dimensions = ["opportunity", "pain", "timing", "builder_confidence"] as const;
const seed = {
  slug,
  title: "Zoning comparison",
  description: "Inspect local zoning changes.",
  publishedAt: 1100,
  category: "automation",
  buildTime: "6",
  revenueGoal: "1k",
  applicationCategory: "BusinessApplication",
  tools: ["cursor"],
  audiences: ["developers"],
  bodyMode: "mdx" as const,
  scores: { opportunity: 9, pain: 9, timing: 9, builder_confidence: 9 },
};
async function world() {
  const t = convexTest(schema, modules);
  const id = await t.run((ctx) => ctx.db.insert("ideas", seed));
  const inventory = () => t.query(migrate.inventory, { limit: 25, cursor: null });
  const {
    items: [row],
  } = await inventory();
  const item = {
    slug,
    stateHash: row.stateHash,
    inputHash: row.inputHash,
    assessment: {
      scores,
      checkedAt: Date.now(),
      ratings: dimensions.map((dimension) => ({
        dimension,
        sources: [dimension === "timing" ? secondSource : source],
        confidence: "moderate" as const,
        rationale: "Recorded test assessment for " + dimension,
      })),
    },
    evidence: [source, secondSource].map((url) => ({ url, excerpt: "An original test observation." })),
  };
  const read = () => t.query(api.ideas.bySlug, { slug });
  return { t, id, inventory, read, item };
}

test("the batch replays safely, preserves scores on reseed, updates facets and rolls back to exact prior values", async () => {
  const { t, item, read } = await world();
  const args = { runId: "first", items: [item] };
  expect((await t.mutation(migrate.apply, args)).items[0].status).toBe("applied");
  expect((await t.mutation(migrate.apply, args)).items[0].status).toBe("duplicate");
  await t.mutation(internal.seed.seedIdeas, { items: [seed] });
  expect(await read()).toMatchObject({
    scores,
    ratingContext: { method: "catalogue", assessedAt: item.assessment.checkedAt },
  });
  expect(JSON.stringify(await read())).not.toContain(item.evidence[0].excerpt);
  expect(await t.run((ctx) => ctx.db.query("idea_tools").first())).toMatchObject({ builderConfidence: 8 });
  const rollback = () => t.mutation(migrate.rollback, { runId: "first", slugs: [slug] });
  expect((await rollback()).items[0].status).toBe("rolled_back");
  expect((await rollback()).items[0].status).toBe("rolled_back");
  const original = await read();
  expect(original?.scores).toEqual(seed.scores);
  expect(original?.ratingContext).toBeUndefined();
  expect((await t.mutation(migrate.apply, args)).items[0].status).toBe("rolled_back");
});

test("stale inputs cannot overwrite another release, update, or newer assessment", async () => {
  const { t, item, read, inventory } = await world();
  await t.mutation(migrate.apply, { runId: "first", items: [item] });
  expect((await t.mutation(migrate.apply, { runId: "else", items: [item] })).items[0].status).toBe("stale");
  const latest = (await inventory()).items[0];
  const withheld = {
    ...item,
    stateHash: latest.stateHash,
    assessment: {
      checkedAt: Date.now(),
      scores: null,
      ratings: [],
      withheldReason: "The available sources do not measure buyer urgency.",
    },
  };
  await t.mutation(migrate.apply, { runId: "next", items: [withheld] });
  expect((await read())?.scores).toBeUndefined();
  expect((await t.mutation(migrate.rollback, { runId: "first", slugs: [slug] })).items[0].status).toBe(
    "stale",
  );
  const changed = { ...seed, title: "Different scope" };
  await t.mutation(internal.ideas.upsertBySlug, changed);
  await t.mutation(internal.seed.seedIdeas, { items: [changed] });
  expect((await read())?.scores).toBeUndefined();
  expect((await t.mutation(migrate.rollback, { runId: "next", slugs: [slug] })).items[0].status).toBe(
    "stale",
  );
  expect(await t.query(migrate.modelEligible, { slug, inputHash: item.inputHash })).toBe(false);
});

test("preserve editorial assessments, refuse missing receipts and exclude withdrawn or unlisted rows", async () => {
  const { t, id, item, inventory } = await world();
  await expect(
    t.mutation(migrate.apply, { runId: "bad", items: [{ ...item, evidence: [] }] }),
  ).rejects.toThrow(/evidence/);
  await t.run((ctx) => ctx.db.patch(id, { ratingContext: { method: "editorial", ratings: [] } }));
  expect((await t.mutation(migrate.apply, { runId: "skip", items: [item] })).items[0].status).toBe(
    "preserved",
  );
  await t.run((ctx) => ctx.db.patch(id, { editorialVisibility: "removed" }));
  await t.mutation(internal.seed.seedIdeas, { items: [seed] });
  await t.run((ctx) => ctx.db.insert("ideas", { ...seed, slug: "engine-draft-zoning" }));
  expect((await inventory()).items).toHaveLength(0);
  expect((await t.mutation(migrate.apply, { runId: "skip", items: [item] })).items[0].status).toBe("skipped");
  const stale = withCurrentRatings({
    ...seed,
    ratingContext: { method: "catalogue" as const, sourceBodyHash: "old" },
  });
  expect(stale.scores).toBeUndefined();
  expect(stale.ratingContext).toHaveProperty("withheldReason");
});
