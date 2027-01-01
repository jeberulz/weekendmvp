// @vitest-environment node
import { convexTest } from "convex-test";
import { api, internal } from "@/convex/_generated/api";
import schema from "@/convex/schema";
import { signLiveWorkshopEvent } from "@/lib/live/workshop-bridge";
import { LIVE_EVENT_KEY } from "@/lib/live/config";
import type StripeType from "stripe";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { LIVE_SEATS_CACHE_TAG, LIVE_WORKSHOP_PURPOSE } from "@/lib/live/stripe-catalog";

const mocks = vi.hoisted(() => ({
  action: vi.fn(),
  token: vi.fn(),
  create: vi.fn(),
  sessionRetrieve: vi.fn(),
  sessionList: vi.fn(),
  intentRetrieve: vi.fn(),
  revalidateTag: vi.fn(),
}));

vi.mock("@convex-dev/auth/nextjs/server", () => ({ convexAuthNextjsToken: mocks.token }));

vi.mock("next/cache", () => ({
  revalidateTag: mocks.revalidateTag,
}));

vi.mock("convex/browser", () => ({
  ConvexHttpClient: class {
    action = mocks.action;
    setAuth = vi.fn();
  },
}));

vi.mock("stripe", async () => {
  const actual = await vi.importActual<{ default: typeof StripeType }>("stripe");
  const webhooks = new actual.default("sk_test_fake").webhooks;
  return {
    default: class {
      webhooks = webhooks;
      checkout = {
        sessions: {
          create: mocks.create,
          retrieve: mocks.sessionRetrieve,
          list: mocks.sessionList,
        },
      };
      paymentIntents = { retrieve: mocks.intentRetrieve };
      constructor() {}
    },
  };
});

import { POST as buy } from "@/app/api/live/checkout/route";
import { POST, resolveWorkshopRefund } from "@/app/api/live/webhook/route";

const actualStripe = await vi.importActual<{ default: typeof StripeType }>("stripe");
const signer = new actualStripe.default("sk_test_fake").webhooks;

const BRIDGE = "live-workshop-bridge-secret-0123456789ab";
const WHSEC = ["whsec", "liveworkshoptest012345"].join("_");
const ENV = {
  LIVE_WORKSHOP_BILLING_MODE: "test",
  LIVE_WORKSHOP_BILLING_APP_ORIGIN: "http://localhost:3000",
  LIVE_WORKSHOP_BILLING_BRIDGE_SECRET: BRIDGE,
  STRIPE_LIVE_WORKSHOP_RESTRICTED_KEY: "rk_test_abc123",
  STRIPE_LIVE_WORKSHOP_WEBHOOK_SECRET: WHSEC,
  NEXT_PUBLIC_CONVEX_URL: "https://example.convex.cloud",
  VERCEL_ENV: "",
  STRIPE_LIVE_WORKSHOP_PRICE_EARLY: "price_early",
};

const NOW = 1_800_000_000_000;

function checkoutSession(id: string, orderId = "order_example") {
  return {
    id,
    mode: "payment",
    livemode: false,
    client_reference_id: orderId,
    metadata: {
      purpose: LIVE_WORKSHOP_PURPOSE,
      order_id: orderId,
      seat_number: "1",
      event_key: LIVE_EVENT_KEY,
      lookup_key: "weekendmvp_buildalong_20261114_early",
    },
    payment_status: "paid",
    status: "complete",
    payment_intent: { id: "pi_example", latest_charge: { refunded: false } },
    line_items: { data: [{ quantity: 1, price: { id: "price_early" } }] },
  };
}

function stripeEvent(type: string, object: Record<string, unknown>) {
  const payload = JSON.stringify({
    id: `evt_${type.replace(/\W/g, "_")}_${Math.random().toString(36).slice(2, 8)}`,
    object: "event",
    api_version: "2026-05-27.dahlia",
    created: Math.floor(NOW / 1000),
    type,
    livemode: false,
    data: { object },
  });
  const header = signer.generateTestHeaderString({ payload, secret: WHSEC });
  return new Request("http://localhost/api/live/webhook", {
    method: "POST",
    headers: { "stripe-signature": header, "content-type": "application/json" },
    body: payload,
  });
}

async function deliver(type: string, object: Record<string, unknown>) {
  return POST(stripeEvent(type, object));
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  for (const [key, value] of Object.entries(ENV)) vi.stubEnv(key, value);
  mocks.token.mockReset().mockResolvedValue("synthetic-token");
  mocks.create.mockReset();
  mocks.action.mockReset().mockResolvedValue({ orderId: "order_example", freed: true });
  mocks.sessionRetrieve.mockReset();
  mocks.sessionList.mockReset();
  mocks.intentRetrieve.mockReset();
  mocks.revalidateTag.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("live workshop webhook payment_status", () => {
  test("checkout.session.completed only marks paid when payment_status is paid", async () => {
    const unpaid = await deliver("checkout.session.completed", {
      id: "cs_test_unpaid",
      payment_status: "unpaid",
      status: "complete",
      metadata: { purpose: LIVE_WORKSHOP_PURPOSE },
    });
    expect(unpaid.status).toBe(200);
    expect(await unpaid.text()).toBe("Ignored");
    expect(mocks.action).not.toHaveBeenCalled();

    mocks.sessionRetrieve.mockResolvedValueOnce(checkoutSession("cs_test_paid"));
    const paid = await deliver("checkout.session.completed", checkoutSession("cs_test_paid"));
    expect(paid.status).toBe(200);
    expect(mocks.action).toHaveBeenCalledOnce();
    const signed = mocks.action.mock.calls[0][1] as { payload: string };
    expect(JSON.parse(signed.payload)).toMatchObject({
      kind: "mark_paid",
      checkoutSessionId: "cs_test_paid",
    });
  });

  test("async_payment_succeeded marks paid; async_payment_failed frees the seat", async () => {
    mocks.sessionRetrieve.mockResolvedValueOnce(checkoutSession("cs_test_async"));
    const ok = await deliver(
      "checkout.session.async_payment_succeeded",
      checkoutSession("cs_test_async"),
    );
    expect(ok.status).toBe(200);
    expect(
      JSON.parse((mocks.action.mock.calls[0][1] as { payload: string }).payload),
    ).toMatchObject({
      kind: "mark_paid",
    });

    mocks.action.mockClear();
    const fail = await deliver("checkout.session.async_payment_failed", {
      ...checkoutSession("cs_test_async_fail"),
      payment_status: "unpaid",
    });
    expect(fail.status).toBe(200);
    expect(
      JSON.parse((mocks.action.mock.calls[0][1] as { payload: string }).payload),
    ).toMatchObject({
      kind: "mark_expired",
      checkoutSessionId: "cs_test_async_fail",
    });
  });
});

describe("live workshop charge.refunded", () => {
  test("ignores partial refunds even for workshop charges", async () => {
    const res = await deliver("charge.refunded", {
      id: "ch_partial",
      refunded: false,
      amount_refunded: 500,
      metadata: { purpose: LIVE_WORKSHOP_PURPOSE },
      payment_intent: "pi_1",
    });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("Ignored");
    expect(mocks.action).not.toHaveBeenCalled();
  });

  test("full refund with purpose on the payment intent frees the seat", async () => {
    mocks.intentRetrieve.mockResolvedValueOnce({
      id: "pi_ws",
      metadata: { purpose: LIVE_WORKSHOP_PURPOSE },
    });
    mocks.sessionList.mockResolvedValueOnce({ data: [{ id: "cs_test_refund" }] });
    mocks.sessionRetrieve.mockResolvedValueOnce({
      ...checkoutSession("cs_test_refund"),
      payment_intent: "pi_ws",
    });
    const res = await deliver("charge.refunded", {
      id: "ch_full",
      refunded: true,
      metadata: {},
      payment_intent: "pi_ws",
    });
    expect(res.status).toBe(200);
    expect(
      JSON.parse((mocks.action.mock.calls[0][1] as { payload: string }).payload),
    ).toMatchObject({
      kind: "mark_refunded",
      checkoutSessionId: "cs_test_refund",
    });
  });

  test("full refund of a foreign charge is ignored", async () => {
    mocks.intentRetrieve.mockResolvedValueOnce({ id: "pi_other", metadata: {} });
    mocks.sessionList.mockResolvedValueOnce({ data: [{ id: "cs_other" }] });
    mocks.sessionRetrieve.mockResolvedValueOnce({
      id: "cs_other",
      metadata: { purpose: "weekendmvp_membership_v1" },
    });
    const res = await deliver("charge.refunded", {
      id: "ch_foreign",
      refunded: true,
      metadata: {},
      payment_intent: "pi_other",
    });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("Ignored");
    expect(mocks.action).not.toHaveBeenCalled();
  });

  test("Stripe lookup failure returns 500 so Stripe retries", async () => {
    mocks.intentRetrieve.mockRejectedValueOnce(new Error("network"));
    const res = await deliver("charge.refunded", {
      id: "ch_retry",
      refunded: true,
      metadata: {},
      payment_intent: "pi_ws",
    });
    expect(res.status).toBe(500);
    expect(await res.text()).toBe("Retry");
    expect(mocks.action).not.toHaveBeenCalled();
  });
});

describe("resolveWorkshopRefund", () => {
  test("uses charge metadata purpose when present", async () => {
    const stripe = {
      paymentIntents: { retrieve: mocks.intentRetrieve },
      checkout: {
        sessions: { list: mocks.sessionList, retrieve: mocks.sessionRetrieve },
      },
    } as unknown as StripeType;
    mocks.sessionList.mockResolvedValueOnce({ data: [{ id: "cs_meta" }] });
    const result = await resolveWorkshopRefund(stripe, {
      id: "ch_1",
      refunded: true,
      metadata: { purpose: LIVE_WORKSHOP_PURPOSE },
      payment_intent: "pi_1",
    } as unknown as StripeType.Charge);
    expect(result).toEqual({ kind: "ours", checkoutSessionId: "cs_meta" });
  });
});

const checkoutRequest = (next = false) =>
  new Request("http://localhost/api/live/checkout", {
    method: "POST",
    body: JSON.stringify({ idempotencyKey: "synthetic_checkout_attempt", next }),
  });
const saleTime = Date.parse("2026-11-03T00:00:00Z");

function openSession(orderId: string) {
  return {
    ...checkoutSession("cs_test_ticket", orderId),
    status: "open",
    payment_status: "unpaid",
    expires_at: Math.floor(Date.now() / 1000) + 1860,
    url: "https://checkout.stripe.com/synthetic",
  };
}

describe("WP139 route and signed bridge", () => {
  test("historical, disabled next and anonymous checkout cannot create a session", async () => {
    expect((await buy(checkoutRequest())).status).toBe(409);
    vi.setSystemTime(saleTime);
    expect((await buy(checkoutRequest(true))).status).toBe(409);
    mocks.token.mockResolvedValue(null);
    expect((await buy(checkoutRequest())).status).toBe(401);
    expect(mocks.action).not.toHaveBeenCalled();
    expect(mocks.create).not.toHaveBeenCalled();
  });

  test("failed attachment never discloses a redirect", async () => {
    vi.setSystemTime(saleTime);
    mocks.action
      .mockResolvedValueOnce({
        ok: true,
        orderId: "order_example",
        seatNumber: 1,
        sessionExpiresAt: saleTime + 1860000,
        email: "member@example.test",
      })
      .mockResolvedValueOnce({ attached: false });
    mocks.create.mockResolvedValue(openSession("order_example"));
    const response = await buy(checkoutRequest());
    expect(mocks.action).toHaveBeenCalledTimes(2);
    expect(response.status).toBe(503);
    expect(await response.json()).not.toHaveProperty("url");
  });

  test("missing settlement results and failed lookups require retry without logging payloads", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const paid = checkoutSession("cs_test_missing");
      mocks.sessionRetrieve.mockResolvedValueOnce(paid).mockRejectedValueOnce(new Error("private"));
      mocks.action.mockResolvedValue({ duplicate: false, sold: 0 });
      for (let i = 0; i < 2; i++) {
        const response = await deliver("checkout.session.completed", paid);
        expect(response.status).toBe(500);
        expect(await response.text()).toBe("Retry");
      }
      expect(mocks.action).toHaveBeenCalledOnce();
      expect(JSON.stringify(log.mock.calls)).not.toMatch(/private|cs_test_missing|order_example/);
    } finally {
      log.mockRestore();
    }
  });

  test("payment after an earlier provider refund can only mark refunded", async () => {
    const session = checkoutSession("cs_test_reordered");
    session.payment_intent.latest_charge.refunded = true;
    mocks.sessionRetrieve.mockResolvedValueOnce(session);
    expect((await deliver("checkout.session.completed", session)).status).toBe(200);
    expect(JSON.parse(mocks.action.mock.calls[0][1].payload).kind).toBe("mark_refunded");
  });

  test("ambiguous refund sessions and mismatched payment intents cannot release seats", async () => {
    const charge = {
      metadata: { purpose: LIVE_WORKSHOP_PURPOSE },
      refunded: true,
      payment_intent: "pi_target",
    };
    mocks.sessionList
      .mockResolvedValueOnce({ data: [{ id: "cs_test_a" }, { id: "cs_test_b" }] })
      .mockResolvedValueOnce({ data: [{ id: "cs_test_a" }] });
    mocks.sessionRetrieve.mockResolvedValueOnce(checkoutSession("cs_test_a"));
    expect((await deliver("charge.refunded", charge)).status).toBe(500);
    expect((await deliver("charge.refunded", charge)).status).toBe(500);
    expect(mocks.action).not.toHaveBeenCalled();
  });

  async function signedFixture() {
    vi.setSystemTime(saleTime);
    const t = convexTest(schema, import.meta.glob("/convex/**/*.ts"));
    await t.mutation(internal.live.workshopCheckout.seedSeats, { apply: true });
    const identity = await t.run(async (ctx) => {
      const userId = await ctx.db.insert("users", {
        email: "paid@example.test",
        emailVerificationTime: 1,
      });
      const sessionId = await ctx.db.insert("authSessions", { userId, expirationTime: NOW });
      return { subject: `${userId}|${sessionId}`, issuer: "https://local.test" };
    });
    const member = t.withIdentity(identity);
    mocks.action.mockImplementation((ref, args) => {
      const kind = JSON.parse(args.payload).kind;
      return (kind === "begin_checkout" || kind === "attach_session" ? member : t).action(
        ref,
        args,
      );
    });
    const read = () => member.query(api.live.workshopQueries.myStatus, { nowMs: saleTime });
    return { t, member, read };
  }

  test("signed settlement rejects a legacy December price on a November ticket", async () => {
    const { t, read } = await signedFixture();
    mocks.create.mockImplementation(async (params) => openSession(params.client_reference_id));
    expect((await buy(checkoutRequest())).status).toBe(200);
    const orderId = (await read()).orderId!;
    const paid = checkoutSession("cs_test_ticket", orderId);
    paid.metadata.lookup_key = "weekendmvp_buildalong_20261205_regular";
    await t.run((ctx) => ctx.db.patch(orderId, { lookupKey: paid.metadata.lookup_key }));
    mocks.sessionRetrieve.mockResolvedValue(paid);
    expect((await deliver("checkout.session.completed", paid)).status).toBe(500);
    expect((await read()).kind).toBe("none");
  });

  test("a verified full refund revokes access when a historical retry rewrote the lookup", async () => {
    const { t, read } = await signedFixture();
    mocks.create.mockImplementation(async (params) => openSession(params.client_reference_id));
    expect((await buy(checkoutRequest())).status).toBe(200);
    const orderId = (await read()).orderId!;
    const paid = checkoutSession("cs_test_ticket", orderId);
    mocks.sessionRetrieve.mockResolvedValue(paid);
    expect((await deliver("checkout.session.completed", paid)).status).toBe(200);
    await t.run((ctx) =>
      ctx.db.patch(orderId, { lookupKey: "weekendmvp_buildalong_20261114_regular" }),
    );
    expect((await read()).kind).toBe("paid");
    mocks.sessionList.mockResolvedValue({ data: [{ id: paid.id }] });
    const charge = {
      id: "ch_full",
      metadata: paid.metadata,
      payment_intent: "pi_example",
      refunded: true,
    };
    expect((await deliver("charge.refunded", { ...charge, refunded: false })).status).toBe(200);
    expect((await read()).kind).toBe("paid");
    mocks.sessionRetrieve.mockResolvedValueOnce({
      ...paid,
      metadata: { ...paid.metadata, seat_number: "2" },
    });
    expect((await deliver("charge.refunded", charge)).status).toBe(500);
    expect((await read()).kind).toBe("paid");
    expect((await deliver("charge.refunded", charge)).status).toBe(200);
    expect((await read()).kind).toBe("none");
    expect((await deliver("charge.refunded", charge)).status).toBe(200);
    expect(await t.query(api.live.workshopQueries.seatCount, {})).toMatchObject({
      sold: 0,
      free: 20,
    });
  });

  test.each(["counts", "seats"])(
    "duplicate %s cannot roll back a verified refund",
    async (table) => {
      const { t, read } = await signedFixture();
      mocks.create.mockImplementation(async (params) => openSession(params.client_reference_id));
      expect((await buy(checkoutRequest())).status).toBe(200);
      const orderId = (await read()).orderId!;
      const paid = checkoutSession("cs_test_ticket", orderId);
      mocks.sessionRetrieve.mockResolvedValue(paid);
      expect((await deliver("checkout.session.completed", paid)).status).toBe(200);
      await t.run(async (ctx) => {
        if (table === "counts") {
          await ctx.db.insert("workshop_seat_counts", {
            eventKey: LIVE_EVENT_KEY,
            free: 20,
            reserved: 0,
            sold: 0,
            updatedAt: 1,
          });
        } else {
          await ctx.db.insert("workshop_seats", {
            eventKey: LIVE_EVENT_KEY,
            seatNumber: 20,
            status: "free",
            updatedAt: 1,
          });
        }
      });
      expect(await read()).toMatchObject({ kind: "paid", seatsLeft: null });
      mocks.sessionList.mockResolvedValue({ data: [{ id: paid.id }] });
      const charge = {
        id: "ch_full",
        metadata: paid.metadata,
        payment_intent: "pi_example",
        refunded: true,
      };
      for (let i = 0; i < 2; i++) {
        expect((await deliver("charge.refunded", charge)).status).toBe(500);
        expect(mocks.revalidateTag).toHaveBeenCalledWith(LIVE_SEATS_CACHE_TAG, { expire: 0 });
        expect((await t.run((ctx) => ctx.db.get(orderId)))?.status).toBe("refunded");
        expect(await read()).toMatchObject({ kind: "none", seatsLeft: null });
        expect(await t.query(api.live.workshopQueries.seatCount, {})).toBeNull();
      }
    },
  );

  test("payment lookup expands the line items and the latest charge", async () => {
    const paid = checkoutSession("cs_test_expand");
    mocks.sessionRetrieve.mockResolvedValueOnce(paid);
    expect((await deliver("checkout.session.completed", paid)).status).toBe(200);
    expect(mocks.sessionRetrieve).toHaveBeenCalledWith(paid.id, {
      expand: ["line_items", "payment_intent.latest_charge"],
    });
  });

  test("real signatures, checkout, pre-attachment retry, access and full refund", async () => {
    const { t, member, read } = await signedFixture();
    const raw = signLiveWorkshopEvent(
      {
        kind: "begin_checkout",
        eventKey: LIVE_EVENT_KEY,
        lookupKey: "synthetic",
        issuedAt: Date.now(),
        idempotencyKey: "synthetic_checkout_attempt",
        livemode: false,
      },
      BRIDGE,
    );
    await expect(member.action(api.live.workshopBridge.accept, raw)).rejects.toThrow(
      "WORKSHOP_RETRY",
    );
    await expect(
      member.action(api.live.workshopBridge.acceptV2, {
        ...raw,
        signature: "bad",
      }),
    ).rejects.toThrow("INVALID_BRIDGE_SIGNATURE");

    mocks.create.mockImplementation(async (params) => {
      const session = openSession(params.client_reference_id);
      expect(params.metadata).toMatchObject(session.metadata);
      const paid = checkoutSession(session.id, params.client_reference_id);
      mocks.sessionRetrieve.mockResolvedValueOnce(paid);
      expect((await deliver("checkout.session.completed", paid)).status).toBe(500);
      mocks.sessionList.mockResolvedValueOnce({ data: [{ id: session.id }] });
      mocks.sessionRetrieve.mockResolvedValueOnce(paid);
      expect(
        (
          await deliver("charge.refunded", {
            refunded: true,
            payment_intent: "pi_example",
            metadata: paid.metadata,
          })
        ).status,
      ).toBe(500);
      expect((await read()).kind).toBe("pending");
      return session;
    });
    expect((await buy(checkoutRequest())).status).toBe(200);
    const orderId = (await read()).orderId!;
    const open = openSession(orderId);
    mocks.sessionRetrieve.mockResolvedValueOnce(open);
    expect((await buy(checkoutRequest())).status).toBe(200);
    expect(mocks.create).toHaveBeenCalledOnce();
    const paid = checkoutSession(open.id, orderId);
    mocks.sessionRetrieve.mockResolvedValue(paid);
    expect(
      (
        await deliver("checkout.session.completed", {
          ...paid,
          metadata: { ...paid.metadata, seat_number: "2" },
        })
      ).status,
    ).toBe(500);
    expect((await read()).kind).toBe("pending");
    expect((await deliver("checkout.session.completed", paid)).status).toBe(200);
    expect((await read()).kind).toBe("paid");
    const charge = { id: "ch_test", metadata: paid.metadata, payment_intent: "pi_example" };
    expect((await deliver("charge.refunded", { ...charge, refunded: false })).status).toBe(200);
    expect((await read()).kind).toBe("paid");
    mocks.sessionList.mockResolvedValue({ data: [{ id: open.id }] });
    expect((await deliver("charge.refunded", { ...charge, refunded: true })).status).toBe(200);
    expect((await deliver("checkout.session.completed", paid)).status).toBe(200);
    expect((await read()).kind).toBe("none");
    expect(await t.query(api.live.workshopQueries.seatCount, {})).toMatchObject({
      sold: 0,
      free: 20,
    });
  });
});
