/** Code owns internal link destinations. Dates and provider URLs never enter cached CTAs. */
function placement(source: string, campaign: string, content: string) {
  return new URLSearchParams({
    utm_source: source,
    utm_medium: "site",
    utm_campaign: campaign,
    utm_content: content,
  }).toString();
}

export function workshopHref(source: string, content: string, theme?: string) {
  return `/live?${theme ? `theme=${encodeURIComponent(theme)}&` : ""}${placement(source, "q1-2027-workshops-site", content)}`;
}

export function starterHref(source: string, content: string) {
  return `/5-to-9-starter?${placement(source, "5-to-9-starter", content)}`;
}

/** Public link for placement in the Weekend MVP Live calendar or event copy. */
export function lumaReferralHref(theme?: string) {
  const params = new URLSearchParams({
    ...(theme ? { theme } : {}),
    utm_source: "luma",
    utm_medium: "referral",
    utm_campaign: "q1-2027-workshops-luma",
    utm_content: theme || "calendar",
  });
  return "https://www.weekendmvp.app/live?" + params;
}

/** Session IDs remain stable across operator edits, including reschedules. */
export function workshopPath(id: string) {
  return "/live/" + encodeURIComponent(id);
}

/** Both files are generated from one illustration, keyed by the permanent ID. */
export function workshopArt(id: string) {
  const base = "/image/workshops/" + encodeURIComponent(id);
  return { illustration: base + ".webp", share: base + "-share.jpg" };
}
