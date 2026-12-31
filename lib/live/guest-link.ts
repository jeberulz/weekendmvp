// Node only. A link identifies a registration, never a caller-supplied email.
// The link, session and bridge signatures have distinct purposes.
import { createHmac, timingSafeEqual } from "node:crypto";

const day = 86_400_000;
export const guestSessionSeconds = (7 * day) / 1000;
type Purpose = "link" | "session";

export function guestSignature(key: string, purpose: string, value: string) {
  if (key.length < 32) throw new Error("Workshop access unavailable");
  return createHmac("sha256", key)
    .update("my-workshops:" + purpose + ":" + value)
    .digest("base64url");
}

export function guestToken(key: string, purpose: Purpose, id: string, expires: number) {
  const data = id + "." + expires;
  return data + "." + guestSignature(key, purpose, data);
}

export function readGuestToken(key: string, purpose: Purpose, token: string, now: number) {
  const match = /^([a-zA-Z0-9_-]{1,80})\.(\d{13})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!match || +match[2] <= now) return null;
  const [, id, expiry] = match;
  const expected = guestToken(key, purpose, id, +expiry);
  if (!timingSafeEqual(Buffer.from(expected), Buffer.from(token))) return null;
  return { id, expires: +expiry };
}

export function guestLink(key: string, id: string, issued: number) {
  return (
    "https://www.weekendmvp.app/api/live/my/access#" +
    guestToken(key, "link", id, issued + 120 * day)
  );
}
