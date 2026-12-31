// @vitest-environment node
/// <reference types="vite/client" />
import { register as registerRateLimiter } from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { afterEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/live/register/route";
import { api, internal } from "@/convex/_generated/api";
import schema from "@/convex/schema";
import { Q1_SESSIONS } from "@/lib/live/q1";

const bridge = vi.hoisted(() => vi.fn());
vi.mock("convex/nextjs", () => ({ fetchAction: bridge }));
const modules = import.meta.glob("/convex/**/*.ts");
const { freeOperator, freeBridge } = internal.live;

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  bridge.mockReset();
});

it.each([false, true])(
  "delivers a multi-date guest booking from the HTTP form to the providers with newsletter opt-in %s",
  async (marketing) => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.UTC(2027, 0, 10));
    vi.stubEnv("WMVP_LIVE_FIXTURES", "");
    vi.stubEnv(
      "LIVE_REGISTER_SECRET",
      "integration-test-workshop-secret-for-signing",
    );
    vi.stubEnv("LIVE_REGISTRATION_ENABLED", "true");
    vi.stubEnv("LIVE_RESEND_API_KEY", "test-only");
    vi.stubEnv("LIVE_RESEND_FROM", "host@example.test");
    vi.stubEnv("BEEHIIV_API_KEY", "test-only");
    vi.stubEnv("BEEHIIV_PUBLICATION_ID", "pub_test");

    const t = convexTest(schema, modules);
    registerRateLimiter(t);
    bridge.mockImplementation((_, args) =>
      t.action(api.live.freeBridge.register, args),
    );
    const tagged = new Set<string>();
    let subscriptions = 0;
    const mail: Array<{
      text: string;
      html: string;
      attachments: Array<{ content: string }>;
    }> = [];
    const transport = vi.fn(async (url: string, init: RequestInit) => {
      const body = init.body && JSON.parse(String(init.body));
      if (url === "https://api.resend.com/emails") {
        mail.push(body);
        return Response.json({ id: "test-message" });
      }
      if (url.includes("/by_email/") && !subscriptions)
        return new Response(null, { status: 404 });
      if (url.endsWith("/subscriptions") && body.double_opt_override === "off")
        subscriptions++;
      if (url.endsWith("/tags")) for (const tag of body.tags) tagged.add(tag);
      return Response.json({
        data: {
          id: "sub_test",
          status: "active",
          created: Date.now() / 1000,
          utm_campaign: body?.utm_campaign,
        },
      });
    });
    vi.stubGlobal("fetch", transport);
    const sessions = Q1_SESSIONS.map(({ id }) => ({
      sessionId: id,
      revision: 1,
    }));
    for (const { sessionId } of sessions) {
      await t.mutation(freeOperator.configure, {
        sessionId,
        expectedRevision: 0,
        capacity: 1,
        status: "open",
        joinUrl: "https://example.test/room/" + sessionId,
      });
    }

    const register = () =>
      POST(
        new Request("https://www.weekendmvp.app/api/live/register", {
          method: "POST",
          headers: {
            host: "www.weekendmvp.app",
            "content-type": "application/json",
          },
          body: JSON.stringify({
            sessions,
            email: "guest@example.test",
            timeZone: "Pacific/Auckland",
            marketing,
          }),
        }),
      );
    for (const created of [true, false]) {
      expect(await (await register()).json()).toEqual({
        ok: true,
        results: sessions.map(({ sessionId }) => ({
          sessionId,
          ok: true,
          created,
        })),
      });
    }
    const jobs = await t.run((ctx) =>
      ctx.db.query("free_delivery_jobs").take(100),
    );
    for (const job of jobs.filter((job) => job.dueAt <= Date.now())) {
      await t.action(freeBridge.deliver, { jobId: job._id });
    }
    expect(mail).toHaveLength(1);
    expect(mail[0].text).toContain("Pacific/Auckland");
    expect(mail[0].html).toContain("Save all 11 dates");
    for (const session of Q1_SESSIONS) {
      expect(mail[0].html).toContain(session.agendaTitle);
      expect(mail[0].html).toContain(
        `href="https://example.test/room/${session.id}"`,
      );
    }
    expect(
      atob(mail[0].attachments[0].content).match(/BEGIN:VEVENT/g),
    ).toHaveLength(11);
    expect(subscriptions).toBe(marketing ? 1 : 0);
    if (marketing) {
      expect(tagged).toContain("wmvp-live");
      for (const { sessionId } of sessions)
        expect(tagged).toContain("wmvp-" + sessionId + "-registered");
    } else {
      expect(transport).toHaveBeenCalledTimes(1);
    }
    const report = await t.action(freeOperator.report, {});
    expect(report).toMatchObject({
      uniquePeople: 1,
      totals: { confirmed: 11, optedIn: marketing ? 11 : 0 },
    });
    expect(JSON.stringify(report)).not.toContain("guest@example.test");
  },
);
