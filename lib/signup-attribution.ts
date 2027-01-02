import { isSensitiveAuthPath } from "./auth-return";

// Shared by first-party storage, the Convex write and GA's sign_up allowlist.
const MAX_LENGTH = 200;
export const campaignParams = {
  utmSource: "utm_source",
  utmMedium: "utm_medium",
  utmCampaign: "utm_campaign",
  utmContent: "utm_content",
  utmTerm: "utm_term",
} as const;

export type FirstTouch = Partial<Record<keyof typeof campaignParams, string>> & {
  firstLandingPath?: string;
  firstReferrer?: string;
  firstSearchSource?: string;
  firstSeenAt?: number;
};

const searchHosts: Record<string, RegExp> = {
  google: /^(?:www\.)?google\.(com|cat|[a-z]{2}|(?:com|co)\.[a-z]{2})$/,
  bing: /^(?:www\.)?bing\.com$/,
  duckduckgo: /^(?:www\.)?duckduckgo\.com$/,
  yahoo: /^(?:(?:www|search)\.)?yahoo\.(com|[a-z]{2}|(?:com|co)\.[a-z]{2})$/,
  ecosia: /^(?:www\.)?ecosia\.org$/,
  baidu: /^(?:www\.)?baidu\.com$/,
  yandex: /^(?:www\.)?yandex\.(com|ru|by|kz|uz|com\.tr)$/,
};

export function campaignValue(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const label = value.trim();
  // Campaign labels only. Drop emails, embedded URLs and query parameters whole.
  return /^[\p{L}\p{N} _.+-]+$/u.test(label) ? label.slice(0, MAX_LENGTH) : undefined;
}

export function isExcludedLandingPath(pathname: string): boolean {
  return isSensitiveAuthPath(pathname.toLowerCase()) || /^\/(?:admin|api|invite)(?:\/|$)/i.test(pathname);
}

export function landingPath(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const path = value.split(/[?#]/, 1)[0];
  if (!path.startsWith("/") || path.startsWith("//") || /[^a-z0-9/_.~-]/i.test(path)) return undefined;
  if (path.split("/").some(segment => segment === "." || segment === "..")) return undefined;
  if (isExcludedLandingPath(path)) return undefined;
  // Account-specific dashboard paths and private preview capabilities must never leave the site.
  if (/^\/dashboard\/(?:b|projects|builds)\/[^/]+/.test(path) && path !== "/dashboard/builds/new") {
    return path.split("/").slice(0, 3).join("/");
  }
  if (path.startsWith("/preview/")) return "/preview";
  return path.slice(0, MAX_LENGTH);
}

export function referrerOrigin(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  try {
    const url = new URL(value);
    if (["https:", "http:"].includes(url.protocol) && !url.username && !url.password && url.origin.length <= MAX_LENGTH) {
      return url.origin;
    }
  } catch {
    // Missing or malformed referrers are common on direct visits.
  }
  return undefined;
}

export function sanitizeFirstTouch(input: unknown, now: number): FirstTouch {
  const touch: FirstTouch = {};
  if (!input || typeof input !== "object") return touch;
  const fields = input as Record<string, unknown>;
  const path = landingPath(fields.firstLandingPath);
  if (path) touch.firstLandingPath = path;
  const origin = referrerOrigin(fields.firstReferrer);
  if (origin !== undefined) {
    touch.firstReferrer = origin;
    // Recompute from the host even when the caller supplies a search source.
    const { hostname } = new URL(origin);
    const source = Object.keys(searchHosts).find(key => searchHosts[key].test(hostname));
    if (source) touch.firstSearchSource = source;
  }
  for (const key of Object.keys(campaignParams) as (keyof typeof campaignParams)[]) {
    const label = campaignValue(fields[key]);
    if (label) touch[key] = label;
  }
  if (typeof fields.firstSeenAt === "number" && Number.isSafeInteger(fields.firstSeenAt) &&
      fields.firstSeenAt > 0 && fields.firstSeenAt <= now) {
    touch.firstSeenAt = fields.firstSeenAt;
  }
  return touch;
}
