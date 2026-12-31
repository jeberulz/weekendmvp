/// <reference types="vite/client" />
import { register as registerRateLimiter } from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Q1_SESSIONS } from "../../lib/live/q1";
import { api, internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import schema from "../schema";

const modules = import.meta.glob("/convex/**/*.ts");
const { id: sessionId, startsAt } = Q1_SESSIONS[0];
const { refresh } = api.live.freeSubscribers;
const provider = (status: string, extra = {}) =>
  Response.json({ data: { id: "sub_test", status, ...extra } });
const absent = () => new Response(null, { status: 404 });

async function setup() {
  vi.useFakeTimers();
  vi.setSystemTime(Date.parse(startsAt) - 86_400_000);
  vi.stubEnv("BEEHIIV_API_KEY", "test-key");
  vi.stubEnv("BEEHIIV_PUBLICATION_ID", "pub_test");
  const request = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", request);
  const t = convexTest(schema, modules);
  registerRateLimiter(t);
  await t.mutation(internal.live.freeOperator.configure, {
    sessionId,
    status: "open",
    expectedRevision: 0,
    capacity: 150,
    joinUrl: "https://example.test/private",
  });
  const as = async (admin: boolean, expired = false) => {
    const subject = await t.run(async (ctx) => {
      const userId = await ctx.db.insert("users", {
        email: "owner@example.test",
      });
      const session = await ctx.db.insert("authSessions", {
        userId,
        expirationTime: Date.now() + (expired ? 0 : 3_600_000),
      });
      if (admin)
        await ctx.db.insert("super_admins", {
          userId,
          role: "super_admin",
          boundAt: 1,
          boundVia: "deployment_bootstrap",
        });
      return userId + "|" + session;
    });
    return t.withIdentity({ subject, issuer: "https://convex.test" });
  };
  const admin = await as(true);
  const add = (name: string, fields: Partial<Doc<"free_registrations">> = {}) =>
    t.run((ctx) =>
      ctx.db.insert("free_registrations", {
        sessionId,
        email: name + "@example.test",
        marketing: true,
        confirmedAt: Date.now(),
        ...fields,
      }),
    );
  const read = (id: Id<"free_registrations">) =>
    t.run((ctx) => ctx.db.get("free_registrations", id));
  const registration = async () => {
    const id = await add("guest");
    const jobId = await t.run((ctx) =>
      ctx.db.insert("free_delivery_jobs", {
        registrationId: id,
        kind: "registered",
        dueAt: Date.now(),
        inviteRevision: 1,
        attempts: 0,
        state: "pending",
      }),
    );
    return {
      guest: () => read(id),
      deliver: () => t.action(internal.live.freeBridge.deliver, { jobId }),
      job: () => t.run((ctx) => ctx.db.get("free_delivery_jobs", jobId)),
    };
  };
  return { t, as, admin, add, read, registration, request };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("Workshop subscriber reporting", () => {
  it("checks the verified super-admin, including stored session expiry, before any provider work", async () => {
    const { t, as, admin, request } = await setup();
    for (const client of [t, await as(false), await as(true, true)]) {
      await expect(client.mutation(refresh, { sessionId })).rejects.toThrow("FORBIDDEN");
    }
    await expect(admin.mutation(refresh, { sessionId: "unknown" })).rejects.toThrow("NOT_FOUND");
    vi.stubEnv("BEEHIIV_API_KEY", "");
    await expect(admin.mutation(refresh, { sessionId })).rejects.toThrow("BEEHIIV_UNAVAILABLE");
    expect(request).not.toHaveBeenCalled();
  });

  it("staggered reads cover only the active, consenting room and never enroll or send", async () => {
    const { t, admin, add, read, request } = await setup();
    const existing = await add("active");
    const pending = await add("pending");
    const missing = await add("missing");
    const inactive = await add("inactive");
    const revoked = await add("revoked");
    await add("other", { sessionId: Q1_SESSIONS[1].id });
    await add("cancelled", { cancelledAt: Date.now() });
    await add("declined", { marketing: false });
    request.mockImplementation(async (url) => {
      const name = String(url).split("/").at(-1)?.split("%40")[0];
      if (name === "missing") return absent();
      return provider(name === "pending" ? "validating" : String(name));
    });
    expect(await admin.mutation(refresh, { sessionId })).toEqual({
      queued: 5,
      retryAfterMs: 0,
    });
    expect(await admin.mutation(refresh, { sessionId })).toEqual({
      queued: 0,
      retryAfterMs: 300_000,
    });
    const scheduled = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").take(10));
    expect(scheduled.map((job) => job.scheduledTime - Date.now())).toEqual([
      0, 1000, 2000, 3000, 4000,
    ]);
    expect(JSON.stringify(scheduled)).not.toContain("@example.test");
    await t.run((ctx) => ctx.db.patch("free_registrations", revoked, { marketing: false }));
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(request).toHaveBeenCalledTimes(4);
    for (const [url, init] of request.mock.calls) {
      expect(init?.method).toBe("GET");
      expect(String(url)).toContain("/subscriptions/by_email/");
      expect(init?.body).toBeUndefined();
    }
    for (const [id, status] of [
      [existing, "active"],
      [pending, "pending"],
      [inactive, "inactive"],
      [missing, "missing"],
    ] as const) {
      expect(await read(id)).toMatchObject({
        beehiivStatus: status,
        beehiivCheckedAt: expect.any(Number),
      });
      expect((await read(id))?.beehiivCreated).not.toBe(true);
    }
    const audit = await t.run((ctx) => ctx.db.query("audit_events").take(2));
    expect(audit).toMatchObject([
      {
        action: "workshop.refreshSubscribers",
        subjectId: sessionId,
        metadata: '{"queued":5}',
      },
    ]);
    expect(JSON.stringify(audit)).not.toContain("@example.test");
  });

  it("keeps the last verified timestamp when a transient failure exhausts its one retry", async () => {
    const { t, admin, add, read, request } = await setup();
    const checked = Date.now() - 300_000;
    const id = await add("guest", {
      beehiivStatus: "inactive",
      beehiivCheckedAt: checked,
    });
    request.mockImplementation(
      async () => new Response(null, { status: 429, headers: { "Retry-After": "90" } }),
    );
    const now = Date.now();
    await admin.mutation(refresh, { sessionId });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(request).toHaveBeenCalledTimes(2);
    expect(await read(id)).toMatchObject({
      beehiivStatus: "inactive",
      beehiivCheckedAt: checked,
    });
    expect((await read(id))?.beehiivFailedAt).toBeGreaterThanOrEqual(now + 90_000);
  });

  it("a slow read cannot overwrite a more recent provider observation", async () => {
    const { t, add, read } = await setup();
    const registrationId = await add("guest", {
      beehiivStatus: "active",
      beehiivCheckedAt: Date.now(),
      beehiivCreated: true,
    });
    await t.mutation(internal.live.freeSubscribers.complete, {
      registrationId,
      observation: { at: Date.now() - 1, status: "missing" },
    });
    expect(await read(registrationId)).toMatchObject({
      beehiivStatus: "active",
      beehiivCreated: true,
    });
  });

  it("retains actual creation and pending state through retry, activation and failed tagging", async () => {
    const { registration, request } = await setup();
    const { guest, deliver, job } = await registration();
    request.mockResolvedValueOnce(absent()).mockResolvedValueOnce(
      provider("validating", {
        created: Date.now() / 1000,
        utm_campaign: sessionId,
      }),
    );
    await deliver();
    expect(await guest()).toMatchObject({
      beehiivStatus: "pending",
      beehiivCreated: true,
      beehiivCheckedAt: Date.now(),
    });
    expect(await job()).toMatchObject({ state: "pending", attempts: 1 });
    vi.setSystemTime(Date.now() + 60_000);
    request
      .mockResolvedValueOnce(provider("active"))
      .mockResolvedValueOnce(new Response(null, { status: 500 }));
    await deliver();
    expect(await guest()).toMatchObject({
      beehiivStatus: "active",
      beehiivCreated: true,
      beehiivCheckedAt: Date.now(),
    });
    expect(await job()).toMatchObject({ state: "pending", attempts: 2 });
    request.mockResolvedValueOnce(provider("active")).mockResolvedValueOnce(new Response());
    await deliver();
    expect((await job())?.state).toBe("sent");
    expect((await guest())?.beehiivCreated).toBe(true);
  });

  it("does not recreate an address which disappears between registration retries", async () => {
    const { registration, request } = await setup();
    const { guest, deliver } = await registration();
    request.mockResolvedValueOnce(provider("pending")).mockResolvedValueOnce(absent());
    await deliver();
    await deliver();
    expect(await guest()).toMatchObject({
      beehiivStatus: "missing",
      beehiivCreated: false,
    });
    expect(request.mock.calls.map(([, init]) => init?.method)).toEqual(["GET", "GET"]);
  });
});
