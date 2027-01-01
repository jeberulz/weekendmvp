import { ConvexHttpClient } from "convex/browser";
import { revalidateTag } from "next/cache";
import type Stripe from "stripe";
import { api } from "@/convex/_generated/api";
import { LIVE_SEATS_CACHE_TAG, LIVE_WORKSHOP_PURPOSE } from "@/lib/live/stripe-catalog";
import { signLiveWorkshopEvent } from "@/lib/live/workshop-bridge";
import {
  createLiveWorkshopStripe,
  readLiveWorkshopWebhookConfig,
  workshopBinding,
} from "../_server";

const MAX_BODY_LENGTH = 512 * 1024;
const reply = (body: string, status: number) => new Response(body, { status });

export class LiveWorkshopLookupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LiveWorkshopLookupError";
  }
}

/**
 * POST /api/live/webhook — Build-Along ticket sales only.
 * Routes on metadata.purpose=weekendmvp_workshop_v1.
 * Does not touch legacy ship·able, membership, or credit-pack handlers.
 */
export async function POST(request: Request) {
  let config: ReturnType<typeof readLiveWorkshopWebhookConfig>;
  try {
    config = readLiveWorkshopWebhookConfig(process.env);
  } catch {
    return reply("Webhook unavailable", 503);
  }
  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!convexUrl) return reply("Webhook unavailable", 503);

  const signature = request.headers.get("stripe-signature");
  if (!signature) return reply("Invalid signature", 400);
  const rawBody = await request.text();
  if (rawBody.length > MAX_BODY_LENGTH) return reply("Invalid signature", 400);

  const stripe = createLiveWorkshopStripe(config);
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, config.webhookSecret);
  } catch {
    return reply("Invalid signature", 400);
  }
  if (event.livemode !== config.livemode) return reply("Mode mismatch", 400);

  const convex = new ConvexHttpClient(convexUrl);
  const send = async (payload: Parameters<typeof signLiveWorkshopEvent>[0]) => {
    const result = await convex.action(
      api.live.workshopBridge.acceptV2,
      signLiveWorkshopEvent(payload, config.bridgeSecret),
    );
    if (!result || typeof result !== "object") throw new LiveWorkshopLookupError("missing result");
    if ("reviewRequired" in result && result.reviewRequired === true) {
      revalidateTag(LIVE_SEATS_CACHE_TAG, { expire: 0 });
      throw new LiveWorkshopLookupError("inventory requires review");
    }
    if (payload.kind === "mark_paid") {
      if (!("orderId" in result) || result.orderId !== payload.binding.orderId) {
        throw new LiveWorkshopLookupError("unconfirmed payment");
      }
    } else if (!("freed" in result) || typeof result.freed !== "boolean") {
      throw new LiveWorkshopLookupError("unconfirmed release");
    }
    revalidateTag(LIVE_SEATS_CACHE_TAG, "max");
  };

  try {
    if (
      event.type === "checkout.session.completed" ||
      event.type === "checkout.session.async_payment_succeeded"
    ) {
      const session = event.data.object;
      if (
        session.metadata?.purpose !== LIVE_WORKSHOP_PURPOSE ||
        session.payment_status !== "paid"
      ) {
        return reply("Ignored", 200);
      }
      const binding = workshopBinding(session, config.livemode);
      // A refund may have reached Stripe before the first paid delivery or
      // while attachment was still in flight. Never revive that purchase.
      const full = await stripe.checkout.sessions.retrieve(session.id, {
        expand: ["line_items", "payment_intent.latest_charge"],
      });
      const intent = full.payment_intent;
      const charge = typeof intent === "object" && intent ? intent.latest_charge : null;
      const items = full.line_items;
      const priceId = items?.data[0]?.price?.id;
      if (
        full.id !== session.id ||
        full.payment_status !== "paid" ||
        !charge ||
        typeof charge !== "object" ||
        typeof charge.refunded !== "boolean" ||
        !priceId ||
        items?.has_more ||
        items?.data.length !== 1 ||
        items.data[0].quantity !== 1
      ) {
        throw new LiveWorkshopLookupError("payment lookup incomplete");
      }
      const base = {
        binding,
        issuedAt: Date.now(),
        checkoutSessionId: session.id,
        stripeEventId: event.id,
      };
      await send(
        charge.refunded
          ? { ...base, kind: "mark_refunded" }
          : { ...base, kind: "mark_paid", priceId },
      );
      return reply("OK", 200);
    }

    if (
      event.type === "checkout.session.async_payment_failed" ||
      event.type === "checkout.session.expired"
    ) {
      const session = event.data.object;
      if (session.metadata?.purpose !== LIVE_WORKSHOP_PURPOSE) return reply("Ignored", 200);
      if (session.payment_status !== "unpaid")
        throw new LiveWorkshopLookupError("unexpected payment status");
      await send({
        kind: "mark_expired",
        issuedAt: Date.now(),
        checkoutSessionId: session.id,
        binding: workshopBinding(session, config.livemode),
      });
      return reply("OK", 200);
    }

    if (event.type === "charge.refunded") {
      const charge = event.data.object;
      if (charge.refunded !== true) return reply("Ignored", 200);
      const resolved = await resolveWorkshopRefund(stripe, charge);
      if (resolved.kind === "foreign") return reply("Ignored", 200);
      const session = await stripe.checkout.sessions.retrieve(resolved.checkoutSessionId);
      if (
        session.id !== resolved.checkoutSessionId ||
        !intentId(charge) ||
        intentId(session) !== intentId(charge)
      )
        throw new LiveWorkshopLookupError("refund mismatch");
      await send({
        kind: "mark_refunded",
        issuedAt: Date.now(),
        checkoutSessionId: session.id,
        stripeEventId: event.id,
        binding: workshopBinding(session, config.livemode),
      });
      return reply("OK", 200);
    }
    return reply("Ignored", 200);
  } catch {
    // Stripe retains the event and delivery history. Never log the body,
    // identifiers, signature, provider error or member details.
    console.error("live workshop settlement requires review", { type: event.type });
    return reply("Retry", 500);
  }
}

/**
 * Confirm the charge belongs to a workshop Checkout Session.
 * Throws LiveWorkshopLookupError on Stripe failures so the route returns 500.
 */
export async function resolveWorkshopRefund(
  stripe: Stripe,
  charge: Stripe.Charge,
): Promise<{ kind: "ours"; checkoutSessionId: string } | { kind: "foreign" }> {
  const pi = intentId(charge);
  let ours = charge.metadata?.purpose === LIVE_WORKSHOP_PURPOSE;
  if (!pi) {
    if (ours) throw new LiveWorkshopLookupError("missing payment intent");
    return { kind: "foreign" };
  }
  if (!ours) {
    const intent = await stripe.paymentIntents.retrieve(pi);
    if (intent.id !== pi) throw new LiveWorkshopLookupError("intent mismatch");
    ours = intent.metadata?.purpose === LIVE_WORKSHOP_PURPOSE;
  }
  const sessions = await stripe.checkout.sessions.list({ payment_intent: pi, limit: 2 });
  if (sessions.has_more || sessions.data.length > 1)
    throw new LiveWorkshopLookupError("ambiguous session");
  const checkoutSessionId = sessions.data[0]?.id;
  if (!checkoutSessionId) {
    if (ours) throw new LiveWorkshopLookupError("missing checkout session");
    return { kind: "foreign" };
  }
  if (!ours) {
    const session = await stripe.checkout.sessions.retrieve(checkoutSessionId);
    if (session.id !== checkoutSessionId) throw new LiveWorkshopLookupError("session mismatch");
    if (session.metadata?.purpose !== LIVE_WORKSHOP_PURPOSE) return { kind: "foreign" };
  }
  return { kind: "ours", checkoutSessionId };
}

function intentId(source: Stripe.Charge | Stripe.Checkout.Session) {
  const intent = source.payment_intent;
  return typeof intent === "string" ? intent : intent?.id;
}
