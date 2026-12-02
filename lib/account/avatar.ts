/**
 * WP118: shared profile-avatar rules, used by the Convex functions and the
 * browser. Pure, with no runtime dependencies.
 */

export type AvatarSource = "upload" | "google" | "none";

export type AvatarMime = "image/jpeg" | "image/png" | "image/webp";

/** The browser re-encodes every pick to this square size before upload. */
export const AVATAR_SIZE_PX = 512;

/** Largest upload the server accepts. A 512 px JPEG is usually under 100 KiB. */
export const AVATAR_MAX_BYTES = 512 * 1024;

/** Largest file the browser will try to decode before re-encoding it. */
export const AVATAR_MAX_SOURCE_BYTES = 20 * 1024 * 1024;

/** Uploads one account may make per hour. */
export const AVATAR_UPLOADS_PER_HOUR = 20;

function startsWith(bytes: Uint8Array, signature: readonly number[], offset = 0) {
  if (bytes.length < offset + signature.length) return false;
  return signature.every((byte, index) => bytes[offset + index] === byte);
}

const ascii = (text: string) => Array.from(text, (char) => char.charCodeAt(0));

/**
 * The image type from the file's own bytes. A client-supplied type is never
 * trusted, and anything else, SVG included, is refused.
 */
export function sniffAvatarMime(bytes: Uint8Array): AvatarMime | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith(bytes, ascii("RIFF")) && startsWith(bytes, ascii("WEBP"), 8)) return "image/webp";
  return null;
}

const GOOGLE_PHOTO_HOST = /^lh\d+\.googleusercontent\.com$/;
const GOOGLE_SIZE_SUFFIX = /=s\d+(-c)?$/;

/**
 * The Google photo from the last Google sign-in, as a display URL, or null.
 * Only an https Google profile-photo URL counts. Google serves a 96 px photo
 * by default; ask for 256 px so it stays sharp on high-density screens.
 */
export function googleAvatarUrl(raw: string | undefined): string | null {
  if (raw === undefined || raw === "") return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || !GOOGLE_PHOTO_HOST.test(url.hostname)) return null;
  if (url.username !== "" || url.password !== "" || url.port !== "") return null;
  const href = url.toString();
  return GOOGLE_SIZE_SUFFIX.test(href) ? href.replace(GOOGLE_SIZE_SUFFIX, "=s256-c") : href;
}
