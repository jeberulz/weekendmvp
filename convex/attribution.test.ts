/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { SIGNUP_FRESH_WINDOW_MS } from "./attribution";
import schema from "./schema";

const modules = import.meta.glob("/convex/**/*.ts");
const now = Date.UTC(2026, 11, 3, 12);
afterEach(() => { vi.useRealTimers(); });

async function setup(age: number, fields: Partial<Doc<"users">> = {}) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now - age);
  const t = convexTest(schema, modules);
  const id = await t.run(ctx => ctx.db.insert("users", fields));
  vi.setSystemTime(now);
  const session = await t.run(ctx => ctx.db.insert("authSessions", { userId: id, expirationTime: now + 60_000 }));
  const caller = t.withIdentity({ subject: `${id}|${session}` });
  const row = () => t.run(ctx => ctx.db.get("users", id));
  return { t, id, caller, row };
}

test("fresh Google account records sanitized fields once and keeps signupSrc", async () => {
  const { caller, row } = await setup(0, { emailVerificationTime: now, signupSrc: "live-buildalong" });
  const attribution = {
    firstLandingPath: "/build-with/claude?email=private#intro",
    firstReferrer: "https://www.google.co.uk/search?q=private#private",
    firstSearchSource: "caller guess",
    utmSource: "Winter-News", utmMedium: "email", utmCampaign: "x".repeat(350),
    utmContent: "button", utmTerm: "ai tools", firstSeenAt: now - 100,
  };
  await expect(caller.mutation(api.attribution.recordSignup, { attribution })).resolves.toEqual({ firstTime: true });
  const first = await row();
  expect(first).toMatchObject({
    ...attribution, firstLandingPath: "/build-with/claude", firstReferrer: "https://www.google.co.uk",
    firstSearchSource: "google", utmCampaign: "x".repeat(200), firstTouchRecordedAt: now, signupSrc: "live-buildalong",
  });
  await expect(caller.mutation(api.attribution.recordSignup, { attribution: { utmSource: "other" } }))
    .resolves.toEqual({ firstTime: false });
  expect(await row()).toEqual(first);
});

test("stores only a referrer origin and trims private dashboard paths", async () => {
  const { caller, row } = await setup(0);
  await expect(caller.mutation(api.attribution.recordSignup, { attribution: {
    firstLandingPath: "/dashboard/b/private-id/landing-preview",
    firstReferrer: "https://example.com/reset-password/TOKEN?email=private#fragment",
  } })).resolves.toEqual({ firstTime: true });
  expect(await row()).toMatchObject({ firstLandingPath: "/dashboard/b", firstReferrer: "https://example.com" });
});

test.each([
  "/admin/editorial", "/api/private", "/email-signin/private", "/auth/callback", "/invite/private",
])("discards %s when supplied directly to the mutation", async path => {
  const { caller, row } = await setup(0);
  await expect(caller.mutation(api.attribution.recordSignup, { attribution: {
    firstLandingPath: `${path}?utm_source=private`,
  } })).resolves.toEqual({ firstTime: true });
  expect(await row()).not.toHaveProperty("firstLandingPath");
});

test("a fresh account with closure requested cannot claim signup", async () => {
  const { caller, row } = await setup(0, { accountClosureRequestedAt: now });
  const before = await row();
  await expect(caller.mutation(api.attribution.recordSignup, { attribution: { utmSource: "new" } }))
    .resolves.toEqual({ firstTime: false });
  expect(await row()).toEqual(before);
});

test.each([[0, true], [1, false]] as const)("claims at 120 minutes plus %i ms only within the freshness window", async (offset, firstTime) => {
  const { caller, row } = await setup(120 * 60_000 + offset);
  await expect(caller.mutation(api.attribution.recordSignup, {})).resolves.toEqual({ firstTime });
  expect((await row())?.firstTouchRecordedAt).toBe(firstTime ? now : undefined);
});

test("an old account remains ineligible when a returning sign-in refreshes verification", async () => {
  const { t, id, caller, row } = await setup(SIGNUP_FRESH_WINDOW_MS + 60_000, { emailVerificationTime: now - 60_000 });
  await t.run(ctx => ctx.db.patch("users", id, { emailVerificationTime: now }));
  const before = await row();
  await expect(caller.mutation(api.attribution.recordSignup, { attribution: { utmSource: "new" } }))
    .resolves.toEqual({ firstTime: false });
  expect(await row()).toEqual(before);
});

test.each([[50, true], [121, false]] as const)("email placeholder redeemed after %i minutes", async (minutes, firstTime) => {
  const { t, id, caller, row } = await setup(minutes * 60_000);
  await t.run(ctx => ctx.db.patch("users", id, { emailVerificationTime: now }));
  await expect(caller.mutation(api.attribution.recordSignup, {})).resolves.toEqual({ firstTime });
  expect((await row())?.firstTouchRecordedAt).toBe(firstTime ? now : undefined);
  await expect(caller.mutation(api.attribution.recordSignup, {})).resolves.toEqual({ firstTime: false });
  await expect(caller.mutation(api.live.signupSrc.record, { src: "live-buildalong" })).resolves.toEqual({ recorded: true });
  expect((await row())?.signupSrc).toBe("live-buildalong");
});

test("anonymous calls and unknown attribution fields are rejected before writing", async () => {
  const { t, caller, row } = await setup(0);
  await expect(t.mutation(api.attribution.recordSignup, {})).rejects.toThrow("UNAUTHENTICATED");
  for (const key of ["email", "name", "userId"]) {
    await expect(caller.mutation(api.attribution.recordSignup, {
      attribution: { firstLandingPath: "/", [key]: "private" },
    })).rejects.toThrow(new RegExp(key));
  }
  expect((await row())?.firstTouchRecordedAt).toBeUndefined();
});

test("a partially populated row without a marker cannot be overwritten", async () => {
  const { caller, row } = await setup(0, { utmSource: "original" });
  const before = await row();
  await expect(caller.mutation(api.attribution.recordSignup, { attribution: { utmSource: "replacement" } }))
    .resolves.toEqual({ firstTime: false });
  expect(await row()).toEqual(before);
});

test("two sessions racing to claim one fresh account produce one winner", async () => {
  const { t, id, caller, row } = await setup(0);
  const otherSession = await t.run(ctx => ctx.db.insert("authSessions", { userId: id, expirationTime: now + 60_000 }));
  const other = t.withIdentity({ subject: `${id}|${otherSession}` });
  const results = await Promise.all([caller, other].map((session, index) =>
    session.mutation(api.attribution.recordSignup, { attribution: { utmSource: "source" + index } }),
  ));
  expect(results.filter(result => result.firstTime)).toHaveLength(1);
  expect((await row())?.utmSource).toBe("source" + results.findIndex(result => result.firstTime));
});
