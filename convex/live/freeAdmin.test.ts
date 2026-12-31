/// <reference types="vite/client" />
import { register as registerRateLimiter } from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Q1_SESSIONS } from "../../lib/live/q1";
import type { AdminCommand } from "../../lib/live/workshop-admin";
import { api, internal } from "../_generated/api";
import schema from "../schema";

const modules = import.meta.glob("/convex/**/*.ts");
const [first, second] = Q1_SESSIONS;
const sessionId = first.id;
const room = "https://room.example.test/private";
const recording = "https://recording.example.test/secret";
const configure = {
  kind: "configure",
  sessionId,
  status: "open",
  expectedRevision: 0,
  room,
  capacity: 4,
} as const;
const { manage, overview } = api.live.freeAdmin;

async function setup() {
  vi.useFakeTimers();
  vi.setSystemTime(Date.parse(first.startsAt) - 3_600_000 * 48);
  vi.stubEnv("LIVE_REGISTER_SECRET", "mock-workshop-registration-secret-12345");
  vi.stubEnv("LIVE_REGISTRATION_ENABLED", "true");
  vi.stubEnv("LIVE_RESEND_API_KEY", "secret-sender");
  vi.stubEnv("LIVE_RESEND_FROM", "host@example.test");
  vi.stubEnv("BEEHIIV_API_KEY", "secret-subscriber");
  vi.stubEnv("BEEHIIV_PUBLICATION_ID", "secret-publication");
  const t = convexTest(schema, modules);
  registerRateLimiter(t);
  const { owner, member, bindingId } = await t.run(async (ctx) => {
    async function account(email: string) {
      const userId = await ctx.db.insert("users", { email, emailVerificationTime: 1 });
      const session = await ctx.db.insert("authSessions", {
        userId,
        expirationTime: 9_999_999_999_999,
      });
      return { userId, session };
    }
    const owner = await account("owner@example.test");
    const member = await account("member@example.test");
    const bindingId = await ctx.db.insert("super_admins", {
      userId: owner.userId,
      role: "super_admin",
      boundAt: 1,
      boundVia: "deployment_bootstrap",
    });
    return { owner, member, bindingId };
  });
  const as = ({ userId, session }: typeof owner) =>
    t.withIdentity({ subject: userId + "|" + session, issuer: "https://convex.test" });
  const admin = as(owner);
  const read = () => admin.action(overview, {});
  const edit = (command: AdminCommand) => admin.mutation(manage, { command });
  const book = async (email: string, id = sessionId, marketing = true) => {
    expect(
      await t.mutation(internal.live.freeBooking.reserve, {
        email,
        sessionId: id,
        revision: 1,
        firstName: "Ari",
        marketing,
        rateKey: "test",
        recipientKey: "test-" + email,
        attribution: {
          acquisition: { utm_source: "google", utm_campaign: "saturday", gclid: "secret-click" },
          placement: { utm_content: "hero" },
          emailTouch: { utm_campaign: "day-5" },
        },
      }),
    ).toEqual({ ok: true, created: true });
    const guest = await t.run((ctx) =>
      ctx.db
        .query("free_registrations")
        .withIndex("by_sessionId_and_email", (q) => q.eq("sessionId", id).eq("email", email))
        .unique(),
    );
    return guest!._id;
  };
  const audit = () => t.run((ctx) => ctx.db.query("audit_events").take(50));
  const jobs = () => t.run((ctx) => ctx.db.query("free_delivery_jobs").take(100));
  return { t, owner, member, bindingId, as, admin, read, edit, book, audit, jobs };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("Workshop administration", () => {
  it("denies signed-out, ordinary, forged, expired and revoked identities for both public entry points", async () => {
    const { t, as, owner, member, bindingId, admin, audit } = await setup();
    async function denied(client: typeof admin) {
      await expect(client.action(overview, {})).rejects.toThrow("FORBIDDEN");
      await expect(client.mutation(manage, { command: configure })).rejects.toThrow("FORBIDDEN");
    }
    await denied(t);
    await denied(as(member));
    await denied(as({ ...owner, session: member.session }));
    await t.run((ctx) =>
      ctx.db.patch("authSessions", owner.session, { expirationTime: Date.now() }),
    );
    await denied(admin);
    await t.run(async (ctx) => {
      await ctx.db.patch("authSessions", owner.session, { expirationTime: 9_999_999_999_999 });
      await ctx.db.patch("super_admins", bindingId, { revokedAt: Date.now() });
    });
    await denied(admin);
    expect(await audit()).toEqual([]);
    expect(await t.run((ctx) => ctx.db.query("free_session_settings").take(1))).toEqual([]);
  });

  it("refuses a client-supplied identity and cannot bypass a disabled booking service", async () => {
    const { owner, admin, edit, read, audit } = await setup();
    const forged = { ...configure, adminId: owner.userId };
    await expect(admin.mutation(manage, { command: forged })).rejects.toThrow();
    vi.stubEnv("LIVE_REGISTRATION_ENABLED", "false");
    expect((await edit(configure)).ok).toBe(false);
    expect((await read()).sessions[0].status).toBe("unconfigured");
    expect(await audit()).toEqual([]);
    expect(await edit({ ...configure, status: "closed" })).toEqual({ ok: true });
    vi.stubEnv("LIVE_REGISTRATION_ENABLED", "true");
    expect(
      await edit({ kind: "configure", status: "open", sessionId, expectedRevision: 1 }),
    ).toEqual({ ok: true });
  });

  it("allows private setup before activation without publishing the room or sending invites", async () => {
    const { read, edit, jobs, audit } = await setup();
    vi.stubEnv("LIVE_REGISTRATION_ENABLED", "false");
    expect(await edit({ ...configure, status: "announced" })).toEqual({ ok: true });
    const saved = await read();
    expect(saved.sessions[0]).toMatchObject({ status: "announced", capacity: 4 });
    expect(JSON.stringify([saved, await audit()])).not.toContain(room);
    expect(await jobs()).toEqual([]);
    const open = { kind: "configure", status: "open", sessionId, expectedRevision: 1 } as const;
    expect((await edit(open)).ok).toBe(false);
    vi.stubEnv("LIVE_REGISTRATION_ENABLED", "true");
    expect(await edit(open)).toEqual({ ok: true });
    expect((await read()).sessions[0].status).toBe("open");
  });

  it("does not relabel a booked workshop as an announcement", async () => {
    const { edit, book, read } = await setup();
    await edit(configure);
    await book("ari@example.test");
    const result = await edit({ ...configure, expectedRevision: 1, status: "announced" });
    expect(result.ok).toBe(false);
    expect((await read()).sessions[0].status).toBe("open");
  });

  it("exposes the live roster and sync observations without room secrets, provider configuration or click IDs", async () => {
    const { t, owner, read, edit, book, audit } = await setup();
    expect(await edit(configure)).toEqual({ ok: true });
    const registrationId = await book("ari@example.test");
    const cancelled = await book("removed@example.test");
    await t.run((ctx) =>
      ctx.db.patch("free_registrations", registrationId, {
        beehiivStatus: "active",
        beehiivCheckedAt: 20,
        beehiivFailedAt: 21,
        beehiivCreated: true,
      }),
    );
    expect(await edit({ kind: "cancelRegistration", registrationId: cancelled })).toEqual({
      ok: true,
    });
    expect((await edit({ kind: "cancelRegistration", registrationId: cancelled })).ok).toBe(false);
    const data = await read();
    expect(data).toMatchObject({
      asOf: Date.now(),
      bookingReady: true,
      beehiivReady: true,
      failed: [],
    });
    expect(data.sessions).toHaveLength(11);
    expect(data.sessions[1]).toMatchObject({
      status: "unconfigured",
      capacity: 0,
      revision: 0,
      guests: [],
    });
    expect(data.sessions[0]).toMatchObject({
      sessionId,
      status: "open",
      revision: 1,
      capacity: 4,
      hasReplay: false,
      guests: [
        {
          registrationId,
          email: "ari@example.test",
          firstName: "Ari",
          confirmedAt: Date.now(),
          marketing: true,
          beehiivStatus: "active",
          beehiivCheckedAt: 20,
          beehiivFailedAt: 21,
          beehiivCreated: true,
          source: "google",
          campaign: "saturday",
          placement: "hero",
          emailTouch: "day-5",
        },
      ],
    });
    const changes = await audit();
    expect(changes.map((row) => row.action)).toEqual([
      "workshop.configure",
      "workshop.cancelRegistration",
    ]);
    expect(changes.every((row) => row.actorUserId === owner.userId)).toBe(true);
    expect(JSON.stringify(changes)).not.toContain("@");
    for (const secret of [room, "removed@example.test", "secret-", "gclid", "joinUrl"]) {
      expect(JSON.stringify({ data, changes })).not.toContain(secret);
    }
    expect((await edit({ ...configure, expectedRevision: 1, status: "postponed" })).ok).toBe(true);
    vi.stubEnv("LIVE_RESEND_API_KEY", "");
    vi.stubEnv("BEEHIIV_API_KEY", "");
    const unavailable = await read();
    expect(unavailable).toMatchObject({
      bookingReady: false, beehiivReady: false,
      bookingSetup: { signingKey: true, deliveryKey: false, sender: true, enabled: true },
    });
    expect(unavailable.sessions[0]).toMatchObject({
      status: "postponed",
      guests: [{ registrationId }],
    });
  });

  it("rejects stale changes, invalid rooms, and cross-room attendance with no partial writes, sends or audit", async () => {
    const { read, edit, book, jobs, audit } = await setup();
    const privateValue = "http://private.example.test/secret";
    const invalid = await edit({ ...configure, room: privateValue });
    expect(invalid.ok).toBe(false);
    expect(JSON.stringify(invalid)).not.toContain(privateValue);
    await edit(configure);
    await edit({ ...configure, sessionId: second.id });
    expect((await edit(configure)).ok).toBe(false);
    const a = await book("a@example.test");
    const b = await book("b@example.test", second.id);
    const entries = [
      { registrationId: a, attended: true },
      { registrationId: b, attended: false },
    ];
    const baseline = await jobs();
    vi.setSystemTime(Date.parse(second.endsAt));
    expect((await edit({ kind: "attendance", sessionId, entries })).ok).toBe(false);
    expect((await read()).sessions[0].guests[0].attended).toBeUndefined();
    expect(await jobs()).toEqual(baseline);
    expect(await audit()).toHaveLength(2);
  });

  it("records bulk attendance and sends replay independently of newsletter opt-in, exactly once", async () => {
    const { edit, read, book, jobs, audit } = await setup();
    await edit(configure);
    const a = await book("a@example.test");
    const b = await book("b@example.test", sessionId, false);
    const replay = { kind: "shareReplay", sessionId, recording } as const;
    expect((await edit(replay)).ok).toBe(false);
    vi.setSystemTime(Date.parse(first.endsAt));
    const entries = [
      { registrationId: a, attended: false },
      { registrationId: b, attended: true },
    ];
    for (let i = 0; i < 2; i++)
      expect(await edit({ kind: "attendance", sessionId, entries })).toEqual({ ok: true });
    expect(await edit(replay)).toEqual({ ok: true });
    expect((await edit(replay)).ok).toBe(false);
    const data = await read();
    expect(data.sessions[0].hasReplay).toBe(true);
    expect(data.sessions[0].guests.map((g) => g.attended)).toEqual([false, true]);
    expect((await jobs()).filter((j) => j.kind === "replay")).toHaveLength(2);
    expect((await jobs()).filter((j) => j.kind === "no-show")).toHaveLength(1);
    expect((await jobs()).filter((j) => j.kind === "attended")).toHaveLength(0);
    const changes = await audit();
    expect(changes.map((c) => c.action)).toEqual([
      "workshop.configure",
      "workshop.attendance",
      "workshop.shareReplay",
    ]);
    expect(JSON.stringify({ data, changes })).not.toContain(recording);
  });

  it("bounds delivery failures and permits a single retry only while failed", async () => {
    const { t, edit, read, book, audit } = await setup();
    await edit(configure);
    const registrationId = await book("a@example.test");
    await t.run(async (ctx) => {
      for (let i = 0; i < 101; i++)
        await ctx.db.insert("free_delivery_jobs", {
          registrationId,
          inviteRevision: 1,
          kind: "registered",
          dueAt: i + 1,
          attempts: 4,
          state: "failed",
        });
    });
    const failure = (await read()).failed;
    expect(failure).toHaveLength(100);
    const jobId = failure[0].jobId;
    expect(failure[0]).toEqual({ jobId, sessionId, kind: "registered", attempts: 4, dueAt: 1 });
    expect(await edit({ kind: "retry", jobId })).toEqual({ ok: true });
    expect((await edit({ kind: "retry", jobId })).ok).toBe(false);
    expect((await read()).failed.some((item) => item.jobId === jobId)).toBe(false);
    expect((await audit()).map((row) => row.action)).toEqual([
      "workshop.configure",
      "workshop.retry",
    ]);
  });
});

describe("Luma reporting", () => {
  afterEach(() => vi.unstubAllGlobals());
  const endpoint = api.live.luma.manage;
  const csv = {
    slug: "intro", title: "Intro", startsAt: Date.parse(first.startsAt),
    guests: [
      { email: "Ari@example.test", status: "approved" as const, checkedIn: false, joined: true },
      { email: "ari@example.test", status: "approved" as const, checkedIn: true, joined: false },
      { email: "other@example.test", status: "approved" as const, checkedIn: false, joined: true },
      { email: "waiting@example.test", status: "waitlist" as const, checkedIn: false, joined: false },
    ],
  };
  it("protects both channels, merges tickets and compares unique people without changing seats or mail", async () => {
    const { t, as, member, admin, read, edit, book, audit, jobs } = await setup();
    const request = vi.fn();
    vi.stubGlobal("fetch", request);
    const upload = (event: typeof csv) => admin.action(endpoint, { command: { kind: "import", event } });
    for (const client of [t, as(member)]) {
      await expect(client.action(endpoint, { command: { kind: "remove", slug: "intro" } })).rejects.toThrow("FORBIDDEN");
      await expect(client.action(endpoint, { command: { kind: "import", event: csv } })).rejects.toThrow("FORBIDDEN");
    }
    await edit(configure);
    await book("ari@example.test");
    await book("site@example.test");
    const before = await jobs();
    expect(await upload(csv)).toEqual({ ok: true });
    expect(await upload({ ...csv, slug: "part-two" })).toEqual({ ok: true });
    const data = await read();
    expect(data.luma).toMatchObject({ people: 2, overlap: 1, combined: 3 });
    expect(data.luma?.events[0]).toMatchObject({ approved: 2, overlap: 1, waitlist: 1, joined: 2, checkedIn: 1 });
    expect(data.sessions[0].guests).toHaveLength(2);
    expect(await jobs()).toEqual(before);
    expect(request).not.toHaveBeenCalled();
    const db = await t.run((ctx) => ctx.db.query("free_luma_reports").take(3));
    expect(JSON.stringify([db, await audit(), data.luma])).not.toContain("@example.test");
    expect(JSON.stringify(data.luma)).not.toContain("matches");
    expect((await upload({ ...csv, guests: [] })).ok).toBe(false);
    expect((await upload({ ...csv, guests: [{ ...csv.guests[0], email: "bad" }] })).ok).toBe(false);
    expect((await read()).luma?.events).toHaveLength(2);
    expect(await upload({ ...csv, guests: [csv.guests[2]] })).toEqual({ ok: true });
    expect(await admin.action(endpoint, { command: { kind: "remove", slug: "part-two" } })).toEqual({ ok: true });
    expect((await read()).luma).toMatchObject({ people: 1, overlap: 0, combined: 3 });
    expect((await edit({ kind: "configure", sessionId, expectedRevision: 1, status: "postponed" })).ok).toBe(true);
    expect((await read()).luma).toMatchObject({ people: 1, overlap: 0, combined: 1 });
    vi.stubEnv("LIVE_REGISTER_SECRET", "replacement-workshop-signing-secret-12345");
    expect((await read()).luma?.error).toContain("matching key changed");
  });
});

it("reports only confirmed conversions, deduplicates browsers and expires measurements independently", async () => {
  const { t, edit, read, book } = await setup();
  await edit(configure);
  await edit({ ...configure, sessionId: second.id });
  const visit = {
    browser: "private-browser",
    landing: "/live",
    source: "beehiiv",
    campaign: "launch",
    emailLink: true,
  };
  for (const started of [true, false, true]) {
    await t.mutation(internal.live.freeAnalytics.observe, { visit, started, rateKey: "rate" });
  }
  const visits = () => t.run((ctx) => ctx.db.query("free_workshop_visits").take(10));
  expect(await visits()).toMatchObject([{ started: true }]);
  await t.mutation(internal.live.freeAnalytics.observe, {
    visit: { ...visit, browser: "other", landing: "/live/" + first.id },
    started: false,
    rateKey: "rate",
  });
  const input = {
    visit,
    email: "guest@example.test",
    marketing: false,
    rateKey: "test",
    recipientKey: "guest",
    sessions: [
      { sessionId, revision: 1 },
      { sessionId: second.id, revision: 1 },
    ],
  };
  for (let i = 0; i < 2; i++) await t.mutation(internal.live.freeBooking.reserve, input);
  await book("untracked@example.test");
  const result = await read();
  const report = result.analytics![0];
  expect(report.totals).toEqual({
    visitors: 2,
    starts: 1,
    booked: 1,
    tracked: 1,
    people: 2,
    seats: 3,
    subscribers: 0,
  });
  expect(report.campaign[0].name).toBe("launch");
  expect(report.campaign[0].children).toHaveLength(2);
  expect(JSON.stringify(report)).not.toMatch(/private-browser|@example|secret-click/);
  expect((await visits()).length).toBe(3);
  for (const session of result.sessions.slice(0, 2)) {
    const guest = session.guests.find((g) => g.email === input.email)!;
    await edit({ kind: "cancelRegistration", registrationId: guest.registrationId });
  }
  expect((await read()).analytics![0].totals).toMatchObject({
    booked: 0,
    visitors: 2,
    people: 1,
    seats: 1,
  });
  vi.setSystemTime(Date.now() + 16 * 86_400_000);
  await t.mutation(internal.live.freeAnalytics.expire, {});
  expect(await visits()).toEqual([]);
  expect((await read()).sessions[0].guests).toHaveLength(1);
});
