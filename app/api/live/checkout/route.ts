import { convexAuthNextjsToken } from "@convex-dev/auth/nextjs/server";
import { ConvexHttpClient } from "convex/browser";
import { api } from "@/convex/_generated/api";
import { BUILD_ALONG, SALES_OPEN_AT, LIVE_EVENT_KEY } from "@/lib/live/config";
import { signLiveWorkshopEvent } from "@/lib/live/workshop-bridge";
import {
  LIVE_CHECKOUT_ERROR_STATUS,
  checkoutSessionParams,
  workshopBinding,
  createLiveWorkshopStripe,
  liveCheckoutError,
  readLiveWorkshopBillingConfig,
  resolveCheckoutPrice,
  type OpenedWorkshopOrder,
} from "../_server";

const IDEMPOTENCY_KEY = /^[A-Za-z0-9_:-]{16,80}$/;

/**
 * POST /api/live/checkout
 * Auth-gated Checkout Session for the Build-Along. Reserves a workshop_seats
 * row (35m hold), opens a Stripe Payments session (expires ~31m) with
 * automatic_tax + required billing address. Purpose-separated from ship·able
 * Payment Links, membership, and claim/pay.
 *
 * Body: `{ idempotencyKey: string, next?: boolean }`
 * The optional next session has no separate inventory and stays closed.
 */
export async function POST(request: Request) {
  const token = await convexAuthNextjsToken();
  if (!token) return liveCheckoutError("AUTHENTICATION_REQUIRED", 401);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return liveCheckoutError("INVALID_REQUEST", 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return liveCheckoutError("INVALID_REQUEST", 400);
  }
  const candidate = body as Record<string, unknown>;
  const idempotencyKey =
    typeof candidate.idempotencyKey === "string" ? candidate.idempotencyKey : "";
  if (!IDEMPOTENCY_KEY.test(idempotencyKey)) {
    return liveCheckoutError("INVALID_REQUEST", 400);
  }
  const now = Date.now();
  if (candidate.next === true || now < SALES_OPEN_AT || now >= BUILD_ALONG.startAt) {
    return liveCheckoutError("SALES_CLOSED", 409);
  }

  let config: ReturnType<typeof readLiveWorkshopBillingConfig>;
  try {
    config = readLiveWorkshopBillingConfig(process.env);
  } catch {
    return liveCheckoutError("BILLING_UNAVAILABLE");
  }

  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!convexUrl) return liveCheckoutError("BILLING_UNAVAILABLE");

  try {
    const stripe = createLiveWorkshopStripe(config);
    const resolved = await resolveCheckoutPrice(stripe, config, now);
    if (!resolved) return liveCheckoutError("PRICE_NOT_CONFIGURED");

    const convex = new ConvexHttpClient(convexUrl);
    convex.setAuth(token);

    const begunRaw = await convex.action(
      api.live.workshopBridge.acceptV2,
      signLiveWorkshopEvent(
        {
          kind: "begin_checkout",
          issuedAt: Date.now(),
          eventKey: LIVE_EVENT_KEY,
          lookupKey: resolved.lookupKey,
          idempotencyKey,
          livemode: config.livemode,
        },
        config.bridgeSecret,
      ),
    );

    type BeginOk = {
      ok: true;
      orderId: string;
      seatNumber: number;
      sessionExpiresAt: number;
      email: string;
      checkoutSessionId?: string;
    };
    type BeginFail = { ok: false; code: string };
    const begun = begunRaw as BeginOk | BeginFail | null;

    if (!begun || typeof begun !== "object" || !("ok" in begun)) {
      return liveCheckoutError("BILLING_UNAVAILABLE");
    }
    if (!begun.ok) {
      const code = typeof begun.code === "string" ? begun.code : "BILLING_UNAVAILABLE";
      return liveCheckoutError(code, LIVE_CHECKOUT_ERROR_STATUS[code] ?? 503);
    }

    const order: OpenedWorkshopOrder = {
      orderId: String(begun.orderId),
      seatNumber: begun.seatNumber,
      sessionExpiresAt: begun.sessionExpiresAt,
      email: begun.email,
      checkoutSessionId: begun.checkoutSessionId,
    };

    const session = order.checkoutSessionId
      ? await stripe.checkout.sessions.retrieve(order.checkoutSessionId)
      : await stripe.checkout.sessions.create(
          checkoutSessionParams(
            config,
            order,
            resolved.priceId,
            resolved.priceKey,
            resolved.lookupKey,
          ),
          { idempotencyKey: `live-workshop:${order.orderId}:${order.sessionExpiresAt}` },
        );
    const binding = workshopBinding(session, config.livemode);
    if (
      !session.url ||
      session.status !== "open" ||
      session.payment_status !== "unpaid" ||
      session.expires_at * 1000 <= Date.now() ||
      (order.checkoutSessionId && session.id !== order.checkoutSessionId) ||
      binding.orderId !== order.orderId ||
      binding.eventKey !== LIVE_EVENT_KEY ||
      binding.seatNumber !== order.seatNumber ||
      binding.lookupKey !== resolved.lookupKey ||
      new URL(session.url).origin !== "https://checkout.stripe.com"
    ) {
      return liveCheckoutError("BILLING_UNAVAILABLE");
    }

    const result = await convex.action(
      api.live.workshopBridge.acceptV2,
      signLiveWorkshopEvent(
        {
          kind: "attach_session",
          issuedAt: Date.now(),
          binding,
          checkoutSessionId: session.id,
          priceId: resolved.priceId,
        },
        config.bridgeSecret,
      ),
    );
    if (
      !result ||
      typeof result !== "object" ||
      !("attached" in result) ||
      result.attached !== true
    ) {
      return liveCheckoutError("BILLING_UNAVAILABLE");
    }
    return Response.json({ ok: true, url: session.url });
  } catch {
    console.error("live workshop checkout failed");
    return liveCheckoutError("BILLING_UNAVAILABLE");
  }
}
