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
