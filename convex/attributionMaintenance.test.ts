/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import { internal } from "./_generated/api";
import { previewTrimReferrers, trimReferrers } from "./attributionMaintenance";
import schema from "./schema";

const modules = import.meta.glob("/convex/**/*.ts");
const { previewTrimReferrers: preview, trimReferrers: trim } = internal.attributionMaintenance;
const legacyReferrer = "https://example.com/reset-password/TOKEN";
const unsafeReferrers = [
  "not a URL",
  "ftp://example.com/private",
  "https://private@example.com/path",
  "https://:private@example.com/path",
  "",
  `https://${"a".repeat(63)}.${"b".repeat(63)}.${"c".repeat(63)}.example.com/path`,
];

async function setup() {
  const t = convexTest(schema, modules);
  await t.run(async ({ db }) => {
    await db.insert("users", {
      firstReferrer: legacyReferrer,
      firstSearchSource: "legacy-source",
      signupSrc: "live-buildalong",
      email: "private@example.test",
    });
    await db.insert("users", { firstReferrer: "https://example.org" });
    for (const firstReferrer of unsafeReferrers) {
      await db.insert("users", { firstReferrer });
    }
    await db.insert("users", {});
  });
  return { t, rows: () => t.run(({ db }) => db.query("users").collect()) };
}

test("maintenance functions are internal", () => {
  expect(previewTrimReferrers.isInternal).toBe(true);
  expect(trimReferrers.isInternal).toBe(true);
});

test("query preview and both mutation dry-run modes report the same counts and preserve rows", async () => {
  const { t, rows } = await setup();
  const before = await rows();
  const result = await t.query(preview, { cursor: null });
  expect(result).toEqual({
    dryRun: true,
    scanned: before.length,
    alreadyOrigin: 1,
    needsTrim: 1,
    trimmed: 0,
    unparseable: unsafeReferrers.length,
    isDone: true,
    continueCursor: expect.any(String),
    sampleHosts: ["example.com"],
  });
  expect(await t.mutation(trim, { cursor: null })).toEqual(result);
  expect(await t.mutation(trim, { cursor: null, dryRun: true })).toEqual(result);
  expect(await t.mutation(trim, { dryRun: true })).toEqual(result);
  expect(await rows()).toEqual(before);
  const serialized = JSON.stringify(result);
  expect(serialized).not.toContain("/reset-password");
  expect(serialized).not.toContain("TOKEN");
  expect(serialized).not.toContain("private@example.test");
  expect(serialized).not.toContain(before[0]._id);
});

test("write mode changes only legacy referrers and a second pass has zero trims", async () => {
  const { t, rows } = await setup();
  const [legacy, ...remaining] = await rows();
  const first = await t.mutation(trim, { cursor: null, dryRun: false });
  expect(first).toMatchObject({
    dryRun: false, alreadyOrigin: 1, needsTrim: 1, trimmed: 1, unparseable: unsafeReferrers.length,
  });
  const after = [{ ...legacy, firstReferrer: "https://example.com" }, ...remaining];
  expect(await rows()).toEqual(after);
  const second = await t.mutation(trim, { cursor: null, dryRun: false });
  expect(second).toMatchObject({
    dryRun: false, alreadyOrigin: 2, needsTrim: 0, trimmed: 0, unparseable: unsafeReferrers.length,
    sampleHosts: [],
  });
  expect(await rows()).toEqual(after);
});

test("preview and write mode resume by cursor and limit samples to ten unique hostnames", async () => {
  const t = convexTest(schema, modules);
  await t.run(async ({ db }) => {
    for (let index = 0; index < 113; index += 1) {
      await db.insert("users", {
        firstReferrer: `HTTP://EXAMPLE${Math.floor(index / 2)}.COM:80/reset-password/TOKEN?private=1#private`,
      });
    }
  });

  const firstPreview = await t.query(preview, { cursor: null });
  expect(firstPreview).toMatchObject({ scanned: 100, needsTrim: 100, trimmed: 0, isDone: false });
  expect(firstPreview.sampleHosts).toEqual(Array.from({ length: 10 }, (_, index) => `example${index}.com`));
  expect(firstPreview.sampleHosts.every(host => !host.includes("/") && !host.includes("TOKEN"))).toBe(true);
  expect(await t.query(preview, { cursor: firstPreview.continueCursor }))
    .toMatchObject({ scanned: 13, needsTrim: 13, trimmed: 0, isDone: true });

  const firstWrite = await t.mutation(trim, { cursor: null, dryRun: false });
  expect(firstWrite).toMatchObject({ scanned: 100, needsTrim: 100, trimmed: 100, isDone: false });
  const lastWrite = await t.mutation(trim, { cursor: firstWrite.continueCursor, dryRun: false });
  expect(lastWrite).toMatchObject({ scanned: 13, needsTrim: 13, trimmed: 13, isDone: true });

  const rows = await t.run(({ db }) => db.query("users").collect());
  expect(rows.map(row => row.firstReferrer))
    .toEqual(Array.from({ length: 113 }, (_, index) => `http://example${Math.floor(index / 2)}.com`));
});
