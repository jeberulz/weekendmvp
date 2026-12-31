/// <reference types="vite/client" />
import { createHmac } from "node:crypto";
import { register as registerRateLimiter } from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Q1_SESSIONS } from "../../lib/live/q1";
import { deliverWorkshop } from "./freeDelivery";
import { api, internal } from "../_generated/api";
import schema from "../schema";

vi.mock("./freeDelivery", () => ({ deliverWorkshop: vi.fn() }));
const modules = import.meta.glob("/convex/**/*.ts");
const secret = "test-registration-bridge-1234567890";
const sessionId = Q1_SESSIONS[0].id;
const startsAt = Date.parse(Q1_SESSIONS[0].startsAt);
const hour = 3600_000;
const joinUrl = "https://room.example.test/private-link";
const session = { sessionId, expectedRevision: 0, status: "open" as const, capacity: 1, joinUrl };
const form = {
  sessionId,
  revision: 1,
  email: "sam@example.test",
  rateKey: "test",
  recipientKey: "test-address",
  marketing: false,
};
const { freeBooking: booking, freeOperator: ops, freeJobs: jobs } = internal.live;

async function setup(capacity = 1) {
  vi.useFakeTimers();
  vi.setSystemTime(startsAt - 2 * 24 * hour);
  vi.stubEnv("LIVE_REGISTER_SECRET", secret);
  vi.stubEnv("LIVE_REGISTRATION_ENABLED", "true");
  vi.stubEnv("LIVE_RESEND_API_KEY", "test-only");
  vi.stubEnv("LIVE_RESEND_FROM", "host@example.test");
  const t = convexTest(schema, modules);
  registerRateLimiter(t);
  await t.mutation(ops.configure, { ...session, capacity });
  const queue = () => t.run((ctx) => ctx.db.query("free_delivery_jobs").take(100));
  const guests = () => t.run((ctx) => ctx.db.query("free_registrations").take(100));
  const availability = () => t.query(booking.availability, { now: Date.now() });
  return { t, queue, guests, availability };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

describe("Guest Saturday registration", () => {
  it("publishes only announcement times and rejects seats until opened", async () => {
    const { t, availability, guests, queue } = await setup();
    const read = () => t.query(api.live.freeBooking.announcements, {});
    const second = Q1_SESSIONS[1].id;
    const changed = Date.parse(Q1_SESSIONS[1].startsAt) + hour;
    expect(Object.keys(await read()).sort()).toEqual(Q1_SESSIONS.slice(1).map((s) => s.id));
    await t.mutation(ops.configure, {
      ...session, sessionId: second, status: "announced", startsAt: changed,
    });
    expect((await read())[second]).toEqual({ startsAt: changed, endsAt: changed + hour });
    expect((await availability())[second].status).toBe("announced");
    expect(await t.mutation(booking.reserve, { ...form, sessionId: second })).toEqual({
      ok: false, error: "closed",
    });
    expect(await guests()).toEqual([]);
    expect(await queue()).toEqual([]);
    for (const [index, status] of (["closed", "postponed", "cancelled"] as const).entries()) {
      await t.mutation(ops.configure, { sessionId: second, expectedRevision: index + 1, status });
      expect((await read())[second]).toBeUndefined();
    }
  });

  it("signs the handoff, hides private details, rejects stale or forged writes and closes without a sender", async () => {
    const { t, guests, availability } = await setup();
    const sign = (payload: string) =>
      createHmac("sha256", secret).update(payload).digest("base64url");
    const data = await t.action(api.live.freeBridge.availability, {
      signature: sign("availability"),
    });
    expect(data[sessionId].status).toBe("open");
    expect(JSON.stringify(data)).not.toContain(joinUrl);
    const payload = JSON.stringify({ issuedAt: Date.now(), booking: form });
    const reserve = (signature: string) =>
      t.action(api.live.freeBridge.register, { payload, signature });
    expect((await reserve("forged")).ok).toBe(false);
    vi.setSystemTime(Date.now() + 61_000);
    expect((await reserve(sign(payload))).ok).toBe(false);
    vi.setSystemTime(Date.now() - 61_000);
    vi.stubEnv("LIVE_RESEND_FROM", "");
    expect((await availability())[sessionId].status).toBe("closed");
    expect(await reserve(sign(payload))).toEqual({ ok: false, error: "unavailable" });
    expect(await guests()).toHaveLength(0);
    vi.stubEnv("LIVE_RESEND_FROM", "host@example.test");
    expect(await reserve(sign(payload))).toEqual({ ok: true, created: true });
  });

  it("serializes final-seat races and deduplicates retries without changing consent or source", async () => {
    const { t, queue, guests, availability } = await setup();
    const results = await Promise.all(
      [form.email, "alex@example.test"].map((email) =>
        t.mutation(booking.reserve, {
          ...form,
          email,
          attribution: { placement: { utm_content: "hero" } },
        }),
      ),
    );
    expect(results).toContainEqual({ ok: true, created: true });
    expect(results).toContainEqual({ ok: false, error: "full" });
    const [guest] = await guests();
    expect(
      await t.mutation(booking.reserve, {
        ...form,
        email: "  " + guest.email.toUpperCase() + " ",
        marketing: true,
      }),
    ).toEqual({ ok: true, created: false });
    expect(await guests()).toEqual([
      expect.objectContaining({
        marketing: false,
        attribution: { placement: { utm_content: "hero" } },
      }),
    ]);
    expect((await queue()).map((j) => j.kind)).toEqual(["confirmation", "reminder24", "reminder1"]);
    expect((await availability())[sessionId].status).toBe("full");
    expect(await t.mutation(ops.cancelRegistration, { registrationId: guest._id })).toBe(true);
    expect((await availability())[sessionId].status).toBe("open");
    expect(await t.mutation(jobs.claim, { jobId: (await queue())[0]._id })).toBeNull();
  });

  it("keeps each Saturday distinct and blocks stale forms, late reminders, and exact-cutoff writes", async () => {
    const { t, guests, queue } = await setup(2);
    const second = Q1_SESSIONS[1].id;
    await t.mutation(ops.configure, { ...session, sessionId: second });
    await t.mutation(booking.reserve, { ...form, sessionId: second });
    await t.mutation(ops.configure, {
      sessionId,
      expectedRevision: 1,
      status: "open",
      registrationClosesAt: startsAt,
    });
    vi.setSystemTime(startsAt - 10_000);
    expect(await t.mutation(booking.reserve, form)).toEqual({ ok: false, error: "closed" });
    await t.mutation(booking.reserve, { ...form, revision: 2 });
    expect(await guests()).toHaveLength(2);
    expect((await queue()).map((j) => j.kind)).toEqual([
      "confirmation",
      "reminder24",
      "reminder1",
      "confirmation",
    ]);
    vi.setSystemTime(startsAt);
    expect(
      await t.mutation(booking.reserve, { ...form, revision: 2, email: "late@example.test" }),
    ).toEqual({ ok: false, error: "closed" });
  });

  it("invalidates stale jobs on reschedule and cancellation, retaining private access only in the current message", async () => {
    const { t, queue } = await setup();
    await t.mutation(booking.reserve, { ...form, marketing: true });
    const original = (await queue())[0];
    await t.mutation(ops.configure, {
      sessionId,
      expectedRevision: 1,
      status: "open",
      startsAt: startsAt + hour,
    });
    expect(await t.mutation(jobs.claim, { jobId: original._id })).toBeNull();
    const update = (await queue()).find((j) => j.kind === "update")!;
    expect((await t.mutation(jobs.claim, { jobId: update._id }))?.input).toMatchObject({
      startsAt: new Date(startsAt + hour).toISOString(),
      revision: 2,
      joinUrl,
    });
    await t.mutation(ops.configure, { sessionId, expectedRevision: 2, status: "cancelled" });
    vi.setSystemTime(startsAt);
    const eligible = await Promise.all(
      (await queue()).map((job) => t.mutation(jobs.claim, { jobId: job._id })),
    );
    expect(eligible.filter(Boolean).map((claim) => claim?.input.kind)).toEqual([
      "cancel",
      "cancelled",
    ]);
  });

  it("distinguishes attendance while gating Beehiiv independently of replay access", async () => {
    const { t, queue, guests } = await setup(3);
    await t.mutation(booking.reserve, { ...form, marketing: true });
    await t.mutation(booking.reserve, { ...form, email: "two@example.test", marketing: true });
    await t.mutation(booking.reserve, { ...form, email: "three@example.test" });
    const [a, b, c] = await guests();
    vi.setSystemTime(startsAt + hour);
    const entries = [a, b, c].map((g) => ({ registrationId: g._id, attended: g !== b }));
    await t.mutation(ops.attendance, { sessionId, entries });
    await t.mutation(ops.attendance, { sessionId, entries });
    await t.mutation(ops.shareReplay, { sessionId, replayUrl: "https://room.example.test/replay" });
    const active = [];
    for (const job of await queue()) {
      const claim = await t.mutation(jobs.claim, { jobId: job._id });
      if (claim) active.push(claim.input.kind);
    }
    expect(active.sort()).toEqual(["attended", "no-show", "replay", "replay", "replay"]);
  });

  it("allows a late opt-in to finish after the workshop without retrying stale imports", async () => {
    const { t, queue } = await setup();
    vi.setSystemTime(startsAt - 1000);
    await t.mutation(booking.reserve, { ...form, marketing: true });
    const jobId = (await queue()).find((job) => job.kind === "registered")!._id;
    vi.setSystemTime(startsAt + 2 * hour);
    const synced = await t.mutation(jobs.claim, { jobId });
    expect(synced?.input.kind).toBe("registered");
    await t.mutation(jobs.finish, { jobId, attempt: 1, ok: false });
    vi.setSystemTime(startsAt + 48 * hour);
    expect(await t.mutation(jobs.claim, { jobId })).toBeNull();
  });

  it("recovers delivery failures using the same opaque key and never sends a completed job twice", async () => {
    const { t, queue } = await setup();
    await t.mutation(booking.reserve, form);
    vi.mocked(deliverWorkshop).mockRejectedValueOnce(new Error("outage"));
    const jobId = (await queue())[0]._id;
    await t.action(internal.live.freeBridge.deliver, { jobId });
    expect((await queue())[0].state).toBe("pending");
    await t.action(internal.live.freeBridge.deliver, { jobId });
    await t.action(internal.live.freeBridge.deliver, { jobId });
    expect(vi.mocked(deliverWorkshop).mock.calls.map(([arg]) => arg.idempotencyKey)).toEqual([
      "workshop-" + jobId,
      "workshop-" + jobId,
    ]);
    expect((await queue())[0].state).toBe("sent");
  });

  it("bounds retries, ignores old lease callbacks and checks cancellation again on manual retry", async () => {
    const { t, queue, guests } = await setup();
    await t.mutation(booking.reserve, form);
    const jobId = (await queue())[0]._id;
    for (let attempt = 1; attempt <= 4; attempt++) {
      expect((await t.mutation(jobs.claim, { jobId }))?.attempt).toBe(attempt);
      expect(await t.mutation(jobs.claim, { jobId })).toBeNull();
      await t.mutation(jobs.finish, { jobId, attempt: attempt - 1, ok: true });
      await t.mutation(jobs.finish, { jobId, attempt, ok: false });
    }
    expect((await t.query(jobs.failed, {})).map((job) => job._id)).toEqual([jobId]);
    await t.mutation(ops.cancelRegistration, { registrationId: (await guests())[0]._id });
    expect(await t.mutation(jobs.retry, { jobId })).toBe(true);
    expect(await t.mutation(jobs.retry, { jobId })).toBe(false);
    await t.action(internal.live.freeBridge.deliver, { jobId });
    expect((await queue())[0].state).toBe("skipped");
    expect(deliverWorkshop).not.toHaveBeenCalled();
  });

  const sessions = Q1_SESSIONS.map(({ id }) => ({ sessionId: id, revision: 1 }));
  const batch = {
    sessions,
    marketing: true,
    email: form.email,
    rateKey: form.rateKey,
    recipientKey: form.recipientKey,
    timeZone: "America/Toronto",
  };

  it("registers all eleven in one transaction, with one confirmation and no repeat messages", async () => {
    const { t, guests, queue } = await setup();
    for (const choice of sessions.slice(1)) {
      await t.mutation(ops.configure, { ...session, sessionId: choice.sessionId });
    }
    for (const created of [true, false]) {
      expect(await t.mutation(booking.reserve, batch)).toEqual({
        ok: true,
        results: sessions.map(({ sessionId }) => ({ sessionId, ok: true, created })),
      });
    }
    expect(await guests()).toHaveLength(11);
    expect((await guests()).every((g) => g.timeZone === "America/Toronto")).toBe(true);
    const allJobs = await queue();
    for (const kind of ["registered", "reminder1", "reminder24"]) {
      expect(allJobs.filter((j) => j.kind === kind)).toHaveLength(11);
    }
    const confirmations = allJobs.filter((j) => j.kind === "confirmation");
    expect(confirmations).toHaveLength(1);
    await t.action(internal.live.freeBridge.deliver, { jobId: confirmations[0]._id });
    expect(deliverWorkshop).toHaveBeenCalledTimes(1);
    const mail = vi.mocked(deliverWorkshop).mock.calls[0][0];
    expect(mail).toMatchObject({ sessionId, timeZone: batch.timeZone });
    expect(mail.additionalSessions?.map((s) => s.sessionId)).toEqual(
      sessions.slice(1).map((s) => s.sessionId),
    );
  });

  it("only confirms new seats in a mixed result, reporting each stale or unavailable date", async () => {
    const { t, guests, queue } = await setup();
    const request = { ...batch, sessions: sessions.slice(0, 7) };
    for (const [index, choice] of request.sessions.entries()) {
      if (index === 0 || index === 3) continue;
      const status = index === 4 ? "postponed" : index === 5 ? "cancelled" : "open";
      await t.mutation(ops.configure, { ...session, status, sessionId: choice.sessionId });
    }
    await t.mutation(booking.reserve, form);
    await t.mutation(booking.reserve, {
      ...form,
      email: "guest@example.test",
      recipientKey: "other",
      sessionId: sessions[1].sessionId,
    });
    await t.mutation(ops.configure, {
      sessionId: sessions[2].sessionId,
      expectedRevision: 1,
      status: "open",
      capacity: 5,
    });
    const results = [
      { ok: true, created: false },
      { ok: false, error: "full" },
      { ok: false, error: "changed" },
      { ok: false, error: "closed" },
      { ok: false, error: "postponed" },
      { ok: false, error: "cancelled" },
      { ok: true, created: true },
    ].map((item, i) => ({ sessionId: sessions[i].sessionId, ...item }));
    expect(await t.mutation(booking.reserve, request)).toEqual({ ok: true, results });
    expect(await t.mutation(booking.reserve, { ...batch, sessions: sessions.slice(1, 6) })).toEqual(
      { ok: true, results: results.slice(1, 6) },
    );
    expect(await guests()).toHaveLength(3);
    const confirmations = (await queue()).filter((j) => j.kind === "confirmation");
    expect(confirmations).toHaveLength(3);
    expect(confirmations[2].additionalInvites).toBeUndefined();
    expect((await t.mutation(jobs.claim, { jobId: confirmations[2]._id }))?.input.sessionId).toBe(
      sessions[6].sessionId,
    );
  });

  it("retains other dates if the first seat is cancelled and a second item changes before dispatch", async () => {
    const { t, guests, queue } = await setup();
    for (const { sessionId } of sessions.slice(1, 4))
      await t.mutation(ops.configure, { ...session, sessionId });
    await t.mutation(booking.reserve, { ...batch, sessions: sessions.slice(0, 4) });
    await t.mutation(ops.cancelRegistration, { registrationId: (await guests())[0]._id });
    await t.mutation(ops.configure, {
      sessionId: sessions[2].sessionId,
      expectedRevision: 1,
      status: "open",
      joinUrl: "https://room.example.test/new",
    });
    const jobId = (await queue())[0]._id;
    const mail = (await t.mutation(jobs.claim, { jobId }))?.input;
    expect(mail?.sessionId).toBe(sessions[1].sessionId);
    expect(mail?.additionalSessions?.map((s) => s.sessionId)).toEqual([sessions[3].sessionId]);
    expect(JSON.stringify(mail)).not.toContain("example.test/new");
    await t.mutation(jobs.finish, { jobId, attempt: 1, ok: false });
    for (const item of [sessions[1], sessions[3]]) {
      await t.mutation(ops.configure, {
        sessionId: item.sessionId,
        expectedRevision: 1,
        status: "cancelled",
      });
    }
    expect(await t.mutation(jobs.claim, { jobId })).toBeNull();
  });

  it("charges once per batch and limits repeated requests by address and network", async () => {
    const { t, guests } = await setup();
    for (let i = 0; i < 4; i++) {
      expect((await t.mutation(booking.reserve, { ...batch, rateKey: String(i) })).ok).toBe(true);
    }
    expect(await t.mutation(booking.reserve, batch)).toEqual({ ok: false, error: "limited" });
    for (let i = 0; i < 11; i++) {
      expect(
        await t.mutation(booking.reserve, {
          ...form,
          recipientKey: String(i),
          email: i + "@example.test",
        }),
      ).toEqual({ ok: false, error: "full" });
    }
    expect(await t.mutation(booking.reserve, { ...form, recipientKey: "last" })).toEqual({
      ok: false,
      error: "limited",
    });
    expect(await guests()).toHaveLength(1);
  });

  it("postpones without a permanent cancellation tag and restores invitations on resumption", async () => {
    const { t, queue } = await setup();
    await t.mutation(booking.reserve, { ...form, marketing: true });
    await t.mutation(ops.configure, { sessionId, expectedRevision: 1, status: "postponed" });
    expect(await t.mutation(booking.reserve, form)).toEqual({ ok: false, error: "postponed" });
    const cancel = (await queue()).find((j) => j.kind === "cancel")!;
    expect((await t.mutation(jobs.claim, { jobId: cancel._id }))?.input.postponed).toBe(true);
    expect((await queue()).some((j) => j.kind === "cancelled")).toBe(false);
    await t.mutation(ops.configure, {
      sessionId,
      expectedRevision: 2,
      status: "open",
      startsAt: startsAt + hour,
    });
    const update = (await queue()).find((j) => j.kind === "update")!;
    expect((await t.mutation(jobs.claim, { jobId: update._id }))?.input.revision).toBe(3);
  });

  it("reports seats separately from people and counts the earliest confirmed acquisition only once", async () => {
    const { t, guests } = await setup(3);
    const second = Q1_SESSIONS[1].id;
    await t.mutation(ops.configure, { ...session, sessionId: second });
    await t.mutation(booking.reserve, {
      ...form,
      sessionId: second,
      attribution: { acquisition: { utm_source: "search" } },
    });
    vi.setSystemTime(Date.now() + 1000);
    await t.mutation(booking.reserve, { ...form, marketing: true });
    await t.mutation(booking.reserve, { ...form, email: "two@example.test" });
    await t.mutation(booking.reserve, { ...form, email: "three@example.test" });
    const [, a, b, c] = await guests();
    await t.mutation(ops.cancelRegistration, { registrationId: c._id });
    vi.setSystemTime(startsAt + hour);
    await t.mutation(ops.attendance, {
      sessionId,
      entries: [
        { registrationId: a._id, attended: true },
        { registrationId: b._id, attended: false },
      ],
    });
    const report = await t.action(ops.report, {});
    expect(report).toMatchObject({
      totals: { confirmed: 3, optedIn: 1, attended: 1, noShow: 1, unknown: 1 },
      uniquePeople: 2,
      uniqueAttendees: 1,
    });
    expect(report.firstSource).toContainEqual({ source: "search", people: 1 });
    expect(JSON.stringify(report)).not.toContain("@");
    await t.mutation(ops.configure, {
      sessionId: second,
      expectedRevision: 1,
      status: "cancelled",
    });
    expect((await t.action(ops.report, {})).totals.confirmed).toBe(2);
  });
});

it("accepts only a fresh purpose-signed visit and never creates bookings from it", async () => {
  const { t, guests, queue } = await setup();
  const payload = JSON.stringify({
    issuedAt: Date.now(),
    visit: { browser: "private-key", landing: "/live", emailLink: false },
    started: false,
    rateKey: "test",
  });
  const observe = (prefix: string) =>
    t.action(api.live.freeBridge.visit, {
      payload,
      signature: createHmac("sha256", secret)
        .update(prefix + payload)
        .digest("base64url"),
    });
  const visits = () => t.run((ctx) => ctx.db.query("free_workshop_visits").take(5));
  await observe("");
  vi.setSystemTime(Date.now() + 61_000);
  await observe("visit:");
  expect(await visits()).toHaveLength(0);
  vi.setSystemTime(Date.now() - 61_000);
  await observe("visit:");
  expect(await visits()).toHaveLength(1);
  expect(await guests()).toHaveLength(0);
  expect(await queue()).toHaveLength(0);
});

describe("My workshops", () => {
  const second = Q1_SESSIONS[1].id;
  const first = { sessionId, revision: 1, version: 0 };
  it("limits a signed view to its recipient, rechecks room times, and only reveals published replays", async () => {
    const { t, guests } = await setup(2);
    await t.mutation(ops.configure, { ...session, sessionId: second, capacity: 2 });
    await t.mutation(booking.reserve, form);
    await t.mutation(booking.reserve, { ...form, email: "other@example.test", sessionId: second });
    const anchor = (await guests()).find((g) => g.email === form.email)!._id;
    const payload = JSON.stringify({
      anchor,
      rateKey: "network",
      issuedAt: Date.now(),
      command: { kind: "read" },
    });
    const signature = createHmac("sha256", secret)
      .update("my-workshops:bridge:" + payload)
      .digest("base64url");
    const read = () => t.action(api.live.freeBridge.guest, { payload, signature });
    expect(await t.action(api.live.freeBridge.guest, { payload, signature: "wrong" })).toEqual({
      error: "access",
    });
    const result = await read();
    expect(result).toMatchObject({
      schedule: { email: form.email, dates: [{ state: "booked" }, { state: "available" }] },
    });
    expect(JSON.stringify(result)).not.toMatch(
      /other@|private-link|registrationId|joinUrl|replayUrl/,
    );
    const access = (now: number, kind: "join" | "replay", id = sessionId) =>
      t.query(internal.live.freeGuest.read, {
        anchor,
        now,
        command: { ...first, sessionId: id, kind },
      });
    expect(await access(startsAt - 600001, "join")).toEqual({ error: "changed" });
    expect(await access(startsAt - 600000, "join")).toEqual({ url: joinUrl });
    expect(await access(startsAt + hour, "join")).toEqual({ error: "changed" });
    expect(await access(Date.parse(Q1_SESSIONS[1].startsAt), "join", second)).toEqual({
      error: "changed",
    });
    expect(await access(startsAt + hour, "replay")).toEqual({ error: "changed" });
    vi.setSystemTime(startsAt + hour);
    expect(await read()).toEqual({ error: "access" });
    await t.mutation(ops.shareReplay, { sessionId, replayUrl: "https://example.test/replay" });
    expect(await access(startsAt + hour, "replay")).toEqual({ url: "https://example.test/replay" });
  });
  it("releases only one seat, invalidates stale operations and old jobs, and allows private rebooking exactly once", async () => {
    const { t, guests, queue, availability } = await setup();
    await t.mutation(ops.configure, { ...session, sessionId: second });
    await t.mutation(booking.reserve, {
      ...form,
      sessionId: undefined,
      revision: undefined,
      sessions: [
        { sessionId, revision: 1 },
        { sessionId: second, revision: 1 },
      ],
    });
    const anchor = (await guests()).find((g) => g.sessionId === sessionId)!._id;
    const write = (kind: "book" | "cancel", version = 0, revision = 1) =>
      t.mutation(internal.live.freeGuest.write, {
        anchor,
        rateKey: "guest",
        command: { ...first, kind, version, revision },
      });
    expect(await write("cancel", 0, 2)).toEqual({ error: "changed" });
    expect(await write("cancel")).toMatchObject({
      schedule: { dates: [{ state: "available" }, { state: "booked" }] },
    });
    expect(await write("cancel")).toEqual({ error: "changed" });
    expect((await availability())[sessionId].status).toBe("open");
    expect((await availability())[second].status).toBe("full");
    expect(await t.mutation(booking.reserve, form)).toEqual({ ok: false, error: "closed" });
    const before = await queue();
    expect(await write("book")).toEqual({ error: "changed" });
    expect(await write("book", 1)).toMatchObject({
      schedule: { dates: [{ state: "booked" }, { state: "booked" }] },
    });
    expect(await write("book")).toEqual({ error: "changed" });
    expect(await write("cancel")).toEqual({ error: "changed" });
    expect((await guests()).length).toBe(2);
    const claim = (job: (typeof before)[number]) => t.mutation(jobs.claim, { jobId: job._id });
    expect(await claim(before.find((j) => j.kind === "cancel")!)).toBeNull();
    expect((await claim(before.find((j) => j.kind === "confirmation")!))?.input.sessionId).toBe(
      second,
    );
    const after = await queue();
    expect(
      (await claim(after.filter((j) => j.kind === "confirmation").at(-1)!))?.input.revision,
    ).toBeGreaterThan(2);
    vi.setSystemTime(startsAt - 24 * hour);
    expect(
      await claim(before.find((j) => j.kind === "reminder24" && j.registrationId === anchor)!),
    ).toBeNull();
    expect(
      (
        await claim(
          after.filter((j) => j.kind === "reminder24" && j.registrationId === anchor).at(-1)!,
        )
      )?.input.sessionId,
    ).toBe(sessionId);
  });
  it.each([true, false])("keeps marketing=%s when a guest restores a seat", async (marketing) => {
    const { t, guests, queue } = await setup();
    await t.mutation(booking.reserve, { ...form, marketing });
    const anchor = (await guests())[0]._id;
    const write = (kind: "book" | "cancel", version: number) =>
      t.mutation(internal.live.freeGuest.write, {
        anchor,
        rateKey: "guest",
        command: { ...first, kind, version },
      });
    await write("cancel", 0);
    expect(await write("book", 1)).toMatchObject({ schedule: { dates: [{ state: "booked" }] } });
    expect(await guests()).toMatchObject([{ _id: anchor, marketing }]);
    expect((await queue()).filter((job) => job.kind === "registered")).toHaveLength(
      marketing ? 1 : 0,
    );
  });
  it("blocks operator-cancelled dates and respects competing bookings and postponement", async () => {
    const { t, guests } = await setup();
    await t.mutation(ops.configure, { ...session, sessionId: second });
    await t.mutation(booking.reserve, form);
    const anchor = (await guests())[0]._id;
    const write = (kind: "book" | "cancel", id = second, revision = 1) =>
      t.mutation(internal.live.freeGuest.write, {
        anchor,
        rateKey: "guest",
        command: { ...first, kind, sessionId: id, revision },
      });
    expect(await write("book")).toMatchObject({
      schedule: { dates: [{ state: "booked" }, { state: "booked" }] },
    });
    await t.mutation(ops.cancelRegistration, {
      registrationId: (await guests()).find((g) => g.sessionId === second)!._id,
    });
    expect(await write("book")).toEqual({ error: "changed" });
    await t.mutation(ops.configure, { sessionId, expectedRevision: 1, status: "postponed" });
    expect(await write("cancel", sessionId, 2)).toMatchObject({ schedule: { dates: [] } });
    await t.mutation(ops.configure, { sessionId, expectedRevision: 2, status: "open" });
    await t.mutation(booking.reserve, { ...form, email: "someone@example.test", revision: 3 });
    expect(await write("book", sessionId, 3)).toEqual({ error: "changed" });
  });
});
