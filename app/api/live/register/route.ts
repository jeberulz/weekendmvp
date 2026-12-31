import { createHmac } from "node:crypto";
import { fetchAction } from "convex/nextjs";
import { z } from "zod";
import { api } from "@/convex/_generated/api";
import { workshopFixture } from "@/lib/live/availability";
import { Q1_SESSIONS } from "@/lib/live/q1";
import { campaignParams, campaignValue } from "@/lib/signup-attribution";
import { clientRateLimitKey, isAllowedPreviewOrigin } from "../../platform/preview/_server";

const choice = z.strictObject({
  sessionId: z.string().refine((id) => Q1_SESSIONS.some((session) => session.id === id)),
  revision: z.number().int().positive(),
});
const guest = {
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  timeZone: z
    .string()
    .trim()
    .max(64)
    .transform((zone) => {
      // Older browsers sometimes report an unsupported alias. A UK-time
      // confirmation is still preferable to blocking the entire registration.
      try {
        return new Intl.DateTimeFormat("en-GB", { timeZone: zone }).resolvedOptions().timeZone;
      } catch {
        return undefined;
      }
    })
    .optional(),
  firstName: z
    .string()
    .trim()
    .max(80)
    .regex(/^[^\r\n<>]*$/)
    .optional(),
  marketing: z.boolean(),
  analyticsConsent: z.boolean().optional(),
  attribution: z
    .object({
      acquisition: z.unknown().optional(),
      placement: z.unknown().optional(),
      emailTouch: z.unknown().optional(),
    })
    .optional(),
};
const form = z.union([
  z.strictObject({ ...choice.shape, ...guest }),
  z.strictObject({
    ...guest,
    sessions: z
      .array(choice)
      .min(1)
      .max(Q1_SESSIONS.length)
      .refine((choices) => new Set(choices.map((c) => c.sessionId)).size === choices.length),
  }),
]);

const utms = Object.values(campaignParams);
const acquisitionKeys = [...utms, "gclid", "gbraid", "wbraid", "li_fat_id", "rdt_cid"];

function tags(raw: unknown, keys: readonly string[]) {
  if (!raw || typeof raw !== "object") return;
  const group: Record<string, string> = {};
  for (const key of keys) {
    const value = campaignValue((raw as Record<string, unknown>)[key]);
    if (value) group[key] = value;
  }
  if (Object.keys(group).length) return group;
}

function respond(body: object, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

// Bound chunked requests as well as those that declare a Content-Length.
const maxBodyBytes = 12_288;
async function readForm(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const body = new Uint8Array(maxBodyBytes);
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value.length + size > maxBodyBytes) {
      await reader.cancel();
      return null;
    }
    body.set(value, size);
    size += value.length;
  }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body.subarray(0, size)));
}

export async function POST(request: Request) {
  const headers = request.headers;
  const invalid = () => respond({ ok: false, error: "invalid" }, 400);
  if (
    !isAllowedPreviewOrigin(headers, {}) ||
    !/^application\/json(?:;|$)/i.test(headers.get("content-type") ?? "") ||
    Number(headers.get("content-length")) > maxBodyBytes
  )
    return invalid();
  let raw: unknown;
  try {
    raw = await readForm(request);
  } catch {
    return invalid();
  }
  const result = form.safeParse(raw);
  if (!result.success) return invalid();
  const {
    timeZone,
    email,
    firstName,
    marketing,
    attribution: rawTags,
    analyticsConsent,
  } = result.data;
  const selection =
    "sessions" in result.data
      ? { sessions: result.data.sessions }
      : { sessionId: result.data.sessionId, revision: result.data.revision };
  const cookie = headers.get("cookie")?.match(/(?:^|;\s*)analytics_consent=([^;]*)/)?.[1];
  const consent =
    cookie === undefined
      ? analyticsConsent === true
      : cookie === "true" && analyticsConsent !== false;
  const attribution =
    consent && rawTags
      ? {
          acquisition: tags(rawTags.acquisition, acquisitionKeys),
          placement: tags(rawTags.placement, utms),
          emailTouch: tags(rawTags.emailTouch, utms),
        }
      : undefined;
  const unavailable = () => respond({ ok: false, error: "unavailable" }, 503);
  try {
    const fixture = workshopFixture(headers.get("host"));
    if (fixture) {
      const now = Date.now();
      const choices = "sessions" in result.data ? result.data.sessions : [result.data];
      const results = choices.map(({ sessionId, revision }) => {
        const row = fixture[sessionId];
        if (!row || now >= row.registrationClosesAt)
          return { sessionId, ok: false, error: "closed" };
        if (row.revision !== revision) return { sessionId, ok: false, error: "changed" };
        return { sessionId, ok: true, created: false };
      });
      if (selection.sessions) return respond({ ok: true, results });
      return results[0].ok
        ? respond({ ok: true, created: false })
        : respond({ ok: false, error: "closed" }, 409);
    }
    const key = process.env.LIVE_REGISTER_SECRET;
    if (!key || key.length < 32) return unavailable();
    const sign = (value: string) => createHmac("sha256", key).update(value).digest("base64url");
    const rateKey = sign("rate:" + clientRateLimitKey(headers));
    const payload = JSON.stringify({
      issuedAt: Date.now(),
      booking: {
        ...selection,
        email,
        firstName: firstName || undefined,
        timeZone,
        marketing,
        attribution,
        rateKey,
        recipientKey: sign("recipient:" + email),
      },
    });
    const receipt = await fetchAction(api.live.freeBridge.register, {
      payload,
      signature: sign(payload),
    });
    if (receipt.ok) return respond(receipt);
    if (receipt.error === "unavailable") return unavailable();
    if (receipt.error === "invalid") return invalid();
    return respond(receipt, receipt.error === "limited" ? 429 : 409);
  } catch {
    return unavailable();
  }
}
