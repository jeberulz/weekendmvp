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
  google: /(^|\.)google\.(com|cat|[a-z]{2}|(?:com|co)\.[a-z]{2})$/,
  bing: /(^|\.)bing\.com$/,
  duckduckgo: /(^|\.)duckduckgo\.com$/,
  yahoo: /(^|\.)yahoo\.(com|[a-z]{2}|(?:com|co)\.[a-z]{2})$/,
  ecosia: /(^|\.)ecosia\.org$/,
  baidu: /(^|\.)baidu\.com$/,
  yandex: /(^|\.)yandex\.(com|ru|by|kz|uz|com\.tr)$/,
};

export function campaignValue(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const label = value.trim();
  // Campaign labels only. Drop emails, embedded URLs and query parameters whole.
  return /^[\p{L}\p{N} _.+-]+$/u.test(label) ? label.slice(0, MAX_LENGTH) : undefined;
}

export function landingPath(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const path = value.split(/[?#]/, 1)[0];
  if (!path.startsWith("/") || path.startsWith("//") || /[^a-z0-9/_.~-]/i.test(path)) return undefined;
  if (path.split("/").some(segment => segment === "." || segment === "..")) return undefined;
  if (/^\/(?:admin|api)(?:\/|$)/i.test(path)) return undefined;
  // Account-specific dashboard paths and private preview capabilities must never leave the site.
  if (/^\/dashboard\/(?:b|projects|builds)\/[^/]+/.test(path) && path !== "/dashboard/builds/new") {
    return path.split("/").slice(0, 3).join("/");
  }
  if (path.startsWith("/preview/")) return "/preview";
  return path.slice(0, MAX_LENGTH);
}

export function sanitizeFirstTouch(input: unknown, now: number): FirstTouch {
  const touch: FirstTouch = {};
  if (!input || typeof input !== "object") return touch;
  const fields = input as Record<string, unknown>;
  const path = landingPath(fields.firstLandingPath);
  if (path) touch.firstLandingPath = path;
  if (typeof fields.firstReferrer === "string") {
    try {
      const url = new URL(fields.firstReferrer);
      if (["https:", "http:"].includes(url.protocol) && !url.username && !url.password && url.origin.length <= MAX_LENGTH) {
        // Profile and mailbox URLs commonly contain a person's name or account ID.
        const personalPath = /\/(?:users?|profile|in|people|mail|u)\//i.test(url.pathname);
        const refPath = personalPath ? "/" : landingPath(url.pathname) ?? "/";
        touch.firstReferrer = (url.origin + refPath).slice(0, MAX_LENGTH);
        // Recompute from the host even when the caller supplies a search source.
        const source = Object.keys(searchHosts).find(key => searchHosts[key].test(url.hostname));
        if (source) touch.firstSearchSource = source;
      }
    } catch {
      // Missing or malformed referrers are common on direct visits.
    }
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
