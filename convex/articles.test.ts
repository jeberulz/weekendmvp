/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");
const article = { slug: "launch-guide", title: "Launch guide", description: "Rehearse signups" };

afterEach(() => {
  vi.useRealTimers();
});

test("inserting a new slug schedules both article cache tags", async () => {
  vi.useFakeTimers();
  const t = convexTest(schema, modules);
  const id = await t.mutation(internal.articles.insertBySlug, article);
  expect(await t.query(api.articles.bySlug, { slug: article.slug })).toMatchObject({
    ...article,
    _id: id,
  });
  const job = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").unique());
  expect(job?.args).toEqual([{ tags: ["article:launch-guide", "articles"] }]);
});

test("a concurrent insert after a missing lookup survives the release unchanged", async () => {
  vi.useFakeTimers();
  const t = convexTest(schema, modules);
  const lookup = { slug: article.slug };
  expect(await t.query(api.articles.bySlug, lookup)).toBeNull();
  const competing = { ...article, title: "Another writer", publishedAt: 42 };
  await t.run((ctx) => ctx.db.insert("articles", competing));
  const before = await t.query(api.articles.bySlug, lookup);

  await expect(t.mutation(internal.articles.insertBySlug, article)).rejects.toThrow(
    "Article slug already exists",
  );
  expect(await t.query(api.articles.bySlug, lookup)).toEqual(before);
  expect(await t.run((ctx) => ctx.db.system.query("_scheduled_functions").first())).toBeNull();
});

test("the existing upsert can still update the same record", async () => {
  vi.useFakeTimers();
  const t = convexTest(schema, modules);
  const id = await t.mutation(internal.articles.upsertBySlug, article);
  const revised = { ...article, title: "Revised title" };
  expect(await t.mutation(internal.articles.upsertBySlug, revised)).toBe(id);
  expect(await t.query(api.articles.bySlug, { slug: article.slug })).toMatchObject(revised);
});
