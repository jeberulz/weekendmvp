import { createHmac } from "node:crypto";
import { fetchAction } from "convex/nextjs";
import { z } from "zod";
import { api } from "@/convex/_generated/api";
import {
  clientRateLimitKey,
  isAllowedPreviewOrigin,
} from "../../platform/preview/_server";
import { measurement, readForm } from "../_measurement";

const event = z.strictObject({ visit: z.unknown(), started: z.boolean() });

export async function POST(request: Request) {
  const { headers } = request;
  const done = () => new Response(null, { status: 204 });
  const key = process.env.LIVE_REGISTER_SECRET;
  if (
    !key ||
    key.length < 32 ||
    process.env.WMVP_LIVE_FIXTURES === "1" ||
    !headers.get("origin") ||
    !isAllowedPreviewOrigin(headers, {}) ||
    !/^application\/json(?:;|$)/i.test(headers.get("content-type") ?? "") ||
    !/(?:^|;\s*)analytics_consent=true(?:;|$)/.test(headers.get("cookie") ?? "")
  )
    return done();
  try {
    const parsed = event.safeParse(await readForm(request, 2048));
    if (!parsed.success) return done();
    const visit = measurement(parsed.data.visit, key);
    if (!visit) return done();
    const sign = (input: string) =>
      createHmac("sha256", key).update(input).digest("base64url");
    const payload = JSON.stringify({
      issuedAt: Date.now(),
      visit,
      started: parsed.data.started,
      rateKey: sign("visit-rate:" + clientRateLimitKey(headers)),
    });
    await fetchAction(api.live.freeBridge.visit, {
      payload,
      signature: sign("visit:" + payload),
    });
  } catch {
    // Do not log attribution or expose collection state.
  }
  return done();
}
