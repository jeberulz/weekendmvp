import { fetchAction } from "convex/nextjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { api } from "@/convex/_generated/api";
import {
  guestSessionSeconds,
  guestSignature,
  guestToken,
  readGuestToken,
} from "@/lib/live/guest-link";
import { workshopFixture } from "@/lib/live/availability";
import { Q1_SESSIONS } from "@/lib/live/q1";
import { type GuestCommand, type GuestSchedule } from "@/lib/live/guest";
import { clientRateLimitKey, isAllowedPreviewOrigin } from "../../platform/preview/_server";
import { readForm } from "../_measurement";

const schema = z.union([
  z.strictObject({ kind: z.literal("exchange"), token: z.string().max(200) }),
  z.strictObject({ kind: z.literal("read") }),
  z.strictObject({ kind: z.literal("logout") }),
  z.strictObject({
    kind: z.enum(["book", "cancel", "join", "replay"]),
    sessionId: z.string().refine((id) => Q1_SESSIONS.some((e) => e.id === id)),
    revision: z.int().positive(),
    version: z.int().nonnegative(),
    view: z.string().max(64),
  }),
]);
function reply(data: object, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
      "Referrer-Policy": "no-referrer",
    },
  });
}
const secure = process.env.NODE_ENV === "production";
const cookie = secure ? "__Secure-wmvp-guest" : "wmvp-guest";
function session(value: string, maxAge: number) {
  const response = reply({ ok: true });
  response.cookies.set(cookie, value, {
    httpOnly: true,
    secure,
    sameSite: "strict",
    path: "/api/live/my",
    maxAge,
  });
  return response;
}

// The existing loopback-only fixture guard runs before this branch. The
// sample schedule is entirely local, with no Convex writes or mail.
function preview(command: GuestCommand, headers: Headers) {
  const now = Date.parse("2027-01-23T14:52:00Z");
  const choices =
    headers.get("cookie")?.match(/(?:^|;\s*)wmvp-demo=([01]{11})(?:;|$)/)?.[1] ?? "11101000000";
  const dates: GuestSchedule["dates"] = Q1_SESSIONS.map((e, i) => ({
    sessionId: e.id,
    startsAt: Date.parse(e.startsAt),
    endsAt: Date.parse(e.endsAt),
    revision: 1,
    version: 0,
    state: choices[i] === "1" ? "booked" : "available",
    replay: i === 0,
    attended: i === 0 || undefined,
  }));
  if (command.kind !== "read") {
    const date = dates.find((d) => d.sessionId === command.sessionId);
    if (!date || command.kind === "join" || command.kind === "replay")
      return reply({ error: "preview" });
    date.state = command.kind === "book" ? "booked" : "available";
  }
  const result = reply({
    schedule: { email: "sam@example.com", firstName: "Sam", dates, now },
    view: "demo",
    preview: true,
  });
  if (command.kind !== "read")
    result.cookies.set("wmvp-demo", dates.map((d) => (d.state === "booked" ? 1 : 0)).join(""), {
      path: "/api/live/my",
      httpOnly: true,
      sameSite: "strict",
    });
  return result;
}

export async function POST(request: Request) {
  const { headers } = request;
  const denied = () => reply({ error: "access" }, 401);
  if (
    !headers.get("origin") ||
    !isAllowedPreviewOrigin(headers, {}) ||
    (secure && !headers.get("origin")?.startsWith("https://")) ||
    !/^application\/json(?:;|$)/i.test(headers.get("content-type") ?? "")
  )
    return denied();
  const result = schema.safeParse(await readForm(request, 1024).catch(() => null));
  if (!result.success) return reply({ error: "invalid" }, 400);
  const data = result.data;
  if (data.kind === "logout") return session("", 0);
  try {
    if (workshopFixture(headers.get("host")))
      return data.kind === "exchange" ? denied() : preview(data, headers);
    const key = process.env.LIVE_REGISTER_SECRET;
    if (!key || key.length < 32) return reply({ error: "unavailable" }, 503);
    const now = Date.now();
    if (data.kind === "exchange") {
      const link = readGuestToken(key, "link", data.token, now);
      if (!link) return denied();
      const expires = Math.min(link.expires, now + guestSessionSeconds * 1000);
      return session(
        guestToken(key, "session", link.id, expires),
        Math.floor((expires - now) / 1000),
      );
    }
    const token = headers
      .get("cookie")
      ?.split(/;\s*/)
      .find((part) => part.startsWith(cookie + "="))
      ?.slice(cookie.length + 1);
    const guest = token && readGuestToken(key, "session", token, now);
    if (!guest) return denied();
    const view = guestSignature(key, "view", guest.id);
    let command: GuestCommand = { kind: "read" };
    if (data.kind !== "read") {
      // Another link opened in this browser must not retarget an old tab.
      if (data.view !== view) return denied();
      const { kind, sessionId, revision, version } = data;
      command = { kind, sessionId, revision, version };
    }
    const payload = JSON.stringify({
      anchor: guest.id,
      issuedAt: now,
      command,
      rateKey: guestSignature(key, "rate", clientRateLimitKey(headers)),
    });
    const value = await fetchAction(api.live.freeBridge.guest, {
      payload,
      signature: guestSignature(key, "bridge", payload),
    });
    if ("error" in value) return value.error === "access" ? denied() : reply(value, 409);
    return reply({ ...value, view });
  } catch {
    return reply({ error: "unavailable" }, 503);
  }
}
