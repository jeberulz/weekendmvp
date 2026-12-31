// @vitest-environment node
import { POST as collect } from "@/app/api/live/visit/route";
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/live/register/route";
import { readWorkshopAvailability } from "@/lib/live/availability";
import { Q1_SESSIONS } from "@/lib/live/q1";

const server = vi.hoisted(() => ({ fetch: vi.fn(), announced: vi.fn() }));
vi.mock("convex/nextjs", () => ({ fetchAction: server.fetch, fetchQuery: server.announced }));
const key = "test-registration-signing-key-for-routes";
const body = {
  sessionId: Q1_SESSIONS[0].id,
  revision: 1,
  email: " SAM@Example.TEST ",
  marketing: false,
  attribution: {
    acquisition: {
      utm_source: "google",
      utm_campaign: "free",
      gclid: "click-token",
      unexpected: "no",
    },
    placement: { utm_content: "hero", gclid: "ignore" },
    emailTouch: { utm_medium: "email", utm_content: "sam@example.test" },
  },
};

function post(changes: object = {}, headers: Record<string, string> = {}) {
  return POST(
    new Request("https://www.weekendmvp.app/api/live/register", {
      method: "POST",
      headers: { "Content-Type": "application/json", host: "www.weekendmvp.app", ...headers },
      body: JSON.stringify({ ...body, ...changes }),
    }),
  );
}
beforeEach(() => {
  vi.stubEnv("LIVE_REGISTER_SECRET", key);
  vi.stubEnv("WMVP_LIVE_FIXTURES", "");
  server.fetch.mockResolvedValue({ ok: true, created: true });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

describe("Registration route", () => {
  const sessions = Q1_SESSIONS.map(({ id }) => ({ sessionId: id, revision: 1 }));
  const batch = { sessionId: undefined, revision: undefined, sessions };
  it("validates the selection as a whole before any booking is sent", async () => {
    for (const bad of [
      { sessions },
      { ...batch, sessions: [] },
      { ...batch, sessions: [sessions[0], sessions[0]] },
      { ...batch, sessions: [...sessions, sessions[1]] },
      { ...batch, sessions: [{ sessionId: "unknown", revision: 1 }] },
      { ...batch, sessions: [{ ...sessions[0], revision: 0 }] },
      { ...batch, sessions: [{ ...sessions[0], joinUrl: "https://forged.test" }] },
      { ...batch, recipientKey: "spoof" },
    ])
      expect((await post(bad)).status).toBe(400);
    expect(server.fetch).not.toHaveBeenCalled();
  });
  it("signs all dates once, canonicalizes time zones and keys recipient limits to normalized email", async () => {
    const receipt = {
      ok: true,
      results: sessions.map(({ sessionId }) => ({ sessionId, ok: true, created: true })),
    };
    server.fetch.mockResolvedValueOnce(receipt);
    expect(await (await post({ ...batch, timeZone: "america/toronto" })).json()).toEqual(receipt);
    expect(server.fetch).toHaveBeenCalledTimes(1);
    const { payload } = server.fetch.mock.calls[0][1];
    const { booking } = JSON.parse(payload);
    expect(booking).toMatchObject({
      sessions,
      timeZone: "America/Toronto",
      recipientKey: createHmac("sha256", key)
        .update("recipient:sam@example.test")
        .digest("base64url"),
    });
    expect(booking).not.toHaveProperty("sessionId");
    await post({ timeZone: "Unknown/Zone", email: "sam@example.test" });
    const second = JSON.parse(server.fetch.mock.calls[1][1].payload).booking;
    expect(second).not.toHaveProperty("timeZone");
    expect(second.recipientKey).toBe(booking.recipientKey);
  });
  it("returns per-session loopback fixture results without real writes or conversions", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.parse(Q1_SESSIONS[0].endsAt));
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("WMVP_LIVE_FIXTURES", "1");
    const response = await post(
      {
        ...batch,
        sessions: [sessions[0], { ...sessions[1], revision: 2 }, sessions[2]],
      },
      { host: "localhost:3000" },
    );
    expect(await response.json()).toEqual({
      ok: true,
      results: [
        { sessionId: sessions[0].sessionId, ok: false, error: "closed" },
        { sessionId: sessions[1].sessionId, ok: false, error: "changed" },
        { sessionId: sessions[2].sessionId, ok: true, created: false },
      ],
    });
    expect(server.fetch).not.toHaveBeenCalled();
  });
  it("rejects spoofed identifiers, cross-site calls, invalid consent and unknown sessions before Convex", async () => {
    for (const props of [
      { confirmedAt: 123 },
      { sessionId: "archived" },
      { revision: -1 },
      { email: "x" },
      { marketing: "true" },
      { firstName: "x\ncc: x" },
      { rateKey: "bypass" },
    ]) {
      expect((await post(props)).status).toBe(400);
    }
    expect(
      (await post({ attribution: { acquisition: { utm_source: "💡".repeat(3200) } } })).status,
    ).toBe(400);
    expect((await post({}, { origin: "https://elsewhere.example.test" })).status).toBe(400);
    expect(server.fetch).not.toHaveBeenCalled();
  });
  it("signs the complete request, hashes the IP and keeps three distinct attribution groups", async () => {
    const response = await post(
      {},
      { cookie: "analytics_consent=true", "x-vercel-forwarded-for": "192.0.2.12" },
    );
    expect(await response.json()).toEqual({ ok: true, created: true });
    expect(response.headers.get("cache-control")).toContain("no-store");
    const { payload, signature } = server.fetch.mock.calls[0][1];
    expect(signature).toBe(createHmac("sha256", key).update(payload).digest("base64url"));
    expect(payload).not.toContain("192.0.2.12");
    expect(JSON.parse(payload).booking).toMatchObject({
      email: "sam@example.test",
      marketing: false,
      sessionId: body.sessionId,
      revision: 1,
      attribution: {
        acquisition: { utm_source: "google", utm_campaign: "free", gclid: "click-token" },
        placement: { utm_content: "hero" },
        emailTouch: { utm_medium: "email" },
      },
    });
    expect(payload).not.toContain("ignore");
    expect(payload).not.toContain("unexpected");
  });
  it("books when consent is absent or declined without storing optional tracking", async () => {
    await post();
    await post({ analyticsConsent: true }, { cookie: "key=x; analytics_consent=false" });
    await post({ analyticsConsent: false }, { cookie: "analytics_consent=true" });
    for (const [, { payload }] of server.fetch.mock.calls) {
      expect(JSON.parse(payload).booking).not.toHaveProperty("attribution");
    }
    await post({ analyticsConsent: true });
    expect(
      JSON.parse(server.fetch.mock.calls[3][1].payload).booking.attribution.placement.utm_content,
    ).toBe("hero");
  });
  it("respects operator overrides without a signing key and never reads private booking details", async () => {
    vi.stubEnv("LIVE_REGISTER_SECRET", "");
    vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "https://example.convex.cloud");
    const times = { startsAt: 1000, endsAt: 2000 };
    server.announced.mockResolvedValueOnce({ [Q1_SESSIONS[1].id]: times });
    expect(await readWorkshopAvailability()).toMatchObject({
      [Q1_SESSIONS[0].id]: { status: "hidden" },
      [Q1_SESSIONS[1].id]: { status: "announced", ...times },
    });
    expect(server.fetch).not.toHaveBeenCalled();
    server.announced.mockRejectedValueOnce(new Error("outage"));
    await expect(readWorkshopAvailability()).rejects.toThrow("outage");
  });

  it("fails closed on missing configuration, outage, and production fixture attempts", async () => {
    server.fetch.mockRejectedValueOnce(new Error("private provider reason"));
    expect((await post()).status).toBe(503);
    vi.stubEnv("LIVE_REGISTER_SECRET", "");
    vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "");
    expect(await readWorkshopAvailability()).toEqual({});
    expect((await post()).status).toBe(503);
    vi.stubEnv("WMVP_LIVE_FIXTURES", "1");
    vi.stubEnv("NODE_ENV", "production");
    expect((await post({}, { host: "localhost:3000" })).status).toBe(503);
    expect(server.fetch).toHaveBeenCalledTimes(1);
  });
});

it("limits measurement to consented catalogue visits and binds the same browser to the reservation", async () => {
  const visit = {
    visitor: "73bd59a0-cd6b-4236-bb53-d17d09b36877",
    landing: "/live",
    source: "bad@example.test",
    campaign: "launch",
    emailLink: true,
  };
  const url = "https://www.weekendmvp.app";
  const send = (changes = {}, cookie = "analytics_consent=true", origin = url) =>
    collect(
      new Request(url + "/api/live/visit", {
        method: "POST",
        headers: { "content-type": "application/json", host: "www.weekendmvp.app", origin, cookie },
        body: JSON.stringify({ visit: { ...visit, ...changes }, started: true }),
      }),
    );
  await send({}, "");
  await send({}, "analytics_consent=false");
  await send({}, undefined, "https://other.test");
  await send({ landing: "/admin" });
  await send({ landing: "/live?private=secret" });
  await send({ seats: ["fake"] });
  await send({ visitor: "fake" });
  expect(server.fetch).not.toHaveBeenCalled();
  await send();
  const { payload, signature } = server.fetch.mock.calls[0][1];
  expect(signature).toBe(
    createHmac("sha256", key)
      .update("visit:" + payload)
      .digest("base64url"),
  );
  expect(payload).not.toContain(visit.visitor);
  expect(payload).not.toContain("@");
  await post({ analyticsConsent: true, visit }, { cookie: "analytics_consent=true" });
  expect(JSON.parse(server.fetch.mock.calls[1][1].payload).booking.visit).toEqual(
    JSON.parse(payload).visit,
  );
  await post({ analyticsConsent: false, visit }, { cookie: "analytics_consent=true" });
  expect(JSON.parse(server.fetch.mock.calls[2][1].payload).booking.visit).toBeUndefined();
});
