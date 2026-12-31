import { createHash, timingSafeEqual } from "node:crypto";
import { GUIDE_AUTOMATION_ID } from "../../../../lib/beehiiv-client.ts";

const MAX_BYTES = 2048;
const digest = (value: string) => createHash("sha256").update(value).digest();
const reply = (status: number) =>
  new Response(null, { status, headers: { "Cache-Control": "no-store" } });

// Blotato sends only the saved email and follower flag, never a campaign ID.
// Bound streamed bodies too, since Content-Length may be absent.
async function readContact(request: Request): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const buffer = new Uint8Array(MAX_BYTES);
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.length > MAX_BYTES) {
        await reader.cancel();
        return null;
      }
      buffer.set(value, size);
      size += value.length;
    }
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(buffer.subarray(0, size)));
  } catch {
    return null;
  }
}

function contactEmail(input: unknown): string | null {
  if (!input || typeof input !== "object" || Object.keys(input).length !== 2 ||
      !("isFollower" in input) || input.isFollower !== true ||
      !("email" in input) || typeof input.email !== "string") return null;
  const email = input.email.trim().toLowerCase();
  if (email.length > 254 || email.includes("..") || email.startsWith(".") ||
      !/^[a-z0-9.!#$%&'*+=?^_{}|~-]{1,64}@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i.test(email) ||
      email.includes(".@")) return null;
  return email;
}

// Public SHA-256 verifier for a random 256-bit token held only by Blotato.
// The digest cannot authenticate requests. A server override replaces it entirely.
// Set the override to "disabled" to revoke without shipping a new verifier.
function verifier() {
  const override = process.env.BLOTATO_IDEA_SECRET;
  if (override !== undefined) {
    return override.trim().length >= 32 ? digest(`Bearer ${override.trim()}`) : null;
  }
  if (process.env.VERCEL_ENV !== "production") return null;
  return Buffer.from("0958423c6c842aca108a3a00a42092cfe651d9522226abbaf1d63222d9f1ae4c", "hex");
}

function configuration() {
  const apiKey = process.env.BEEHIIV_API_KEY?.trim();
  const publication = process.env.BEEHIIV_PUBLICATION_ID?.trim();
  const guide = process.env.BEEHIIV_GUIDE_AUTOMATION_ID?.trim();
  if (!apiKey || publication !== "pub_5fbc631f-7950-4bac-80fe-80ba70dae2da" ||
      guide !== GUIDE_AUTOMATION_ID) return null;
  return { apiKey, publication, guide };
}

// Readiness checks never read contacts, contact Beehiiv or disclose credentials.
export function GET() {
  const ready = Boolean(verifier() && configuration());
  return Response.json({ ready }, { status: ready ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}

// Only the comment flow with an explicit opening opt-in may use this credential.
// The direct-message trigger skips that opt-in, even with a cached email.
export async function POST(request: Request) {
  const expected = verifier();
  if (!expected) return reply(503);
  const auth = request.headers.get("authorization") ?? "";
  if (!timingSafeEqual(digest(auth), expected)) return reply(401);
  const config = configuration();
  if (!config) return reply(503);
  const { apiKey, publication, guide } = config;
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return reply(415);
  }
  const email = contactEmail(await readContact(request));
  if (!email) return reply(422);

  // Keep the entire exchange inside Blotato's 15-second deadline.
  const signal = AbortSignal.timeout(10500);
  const base = `https://api.beehiiv.com/v2/publications/${publication}`;
  const call = (path: string, body?: Record<string, unknown>) =>
    fetch(base + path, {
      signal, cache: "no-store", redirect: "error",
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });

  try {
    const lookup = await call("/subscriptions/by_email/" + encodeURIComponent(email));
    if (lookup.status === 404) {
      const created = await call("/subscriptions", {
        email,
        form_id: process.env.BEEHIIV_DEFAULT_FORM_ID || undefined,
        automation_ids: [guide],
        send_welcome_email: false,
        reactivate_existing: false,
        utm_source: "instagram",
        utm_medium: "blotato-dm",
        utm_campaign: "5-to-9-starter",
        utm_term: "IDEA",
      });
      if (!created.ok) return reply(502);
      const sub = JSON.parse(await created.text())?.data;
      if (!sub?.id?.startsWith("sub_") || sub.email?.toLowerCase() !== email || !["active", "pending", "validating"].includes(sub.status)) {
        return reply(502);
      }
      return reply(202);
    }

    if (!lookup.ok) return reply(502);
    const sub = JSON.parse(await lookup.text())?.data;
    if (!sub?.id?.startsWith("sub_") || sub.email?.toLowerCase() !== email ||
        typeof sub.status !== "string") return reply(502);
    // Never reactivate a suppression or bypass pending confirmation.
    if (sub.status !== "active") return reply(204);

    // Beehiiv's limited-entry policy remains authoritative for repeat requests.
    const journey = await call(`/automations/${guide}/journeys`, { subscription_id: sub.id });
    if (!journey.ok) return reply(502);
    const entry = JSON.parse(await journey.text())?.data;
    if (entry?.automation_id !== guide || entry?.subscription_id !== sub.id ||
        !entry?.id?.startsWith("aj_")) return reply(502);
    return reply(202);
  } catch {
    // Provider errors can include addresses or authentication details.
    return reply(signal.aborted ? 504 : 502);
  }
}
