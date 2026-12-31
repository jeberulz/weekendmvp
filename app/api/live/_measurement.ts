import { createHmac } from "node:crypto";
import { z } from "zod";
import { Q1_SESSIONS } from "@/lib/live/q1";
import { workshopPath } from "@/lib/live/workshop-links";
import { campaignValue } from "@/lib/signup-attribution";

const visit = z.strictObject({
  visitor: z.uuid(),
  emailLink: z.boolean(),
  landing: z
    .string()
    .refine(
      (path) =>
        path === "/live" ||
        Q1_SESSIONS.some((s) => path === workshopPath(s.id)),
    ),
  source: z.string().optional(),
  campaign: z.string().optional(),
});

export function measurement(raw: unknown, secret: string) {
  const result = visit.safeParse(raw);
  if (!result.success) return;
  const { visitor, landing, source, campaign } = result.data;
  return {
    browser: createHmac("sha256", secret)
      .update("workshop-browser:" + visitor)
      .digest("base64url"),
    emailLink: result.data.emailLink,
    landing,
    source: campaignValue(source)?.slice(0, 80),
    campaign: campaignValue(campaign)?.slice(0, 100),
  };
}

// Bound chunked requests as well as those that declare a Content-Length.
export async function readForm(
  request: Request,
  maxBodyBytes: number,
): Promise<unknown> {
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
  return JSON.parse(
    new TextDecoder("utf-8", { fatal: true }).decode(body.subarray(0, size)),
  );
}
