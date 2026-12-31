import { campaignValue } from "../signup-attribution";
import { isTenantHost } from "../tenant-host";

const visitorKey = "wmvp:workshop-visitor";
const landingKey = "wmvp:workshop-landing";
const lifetime = 14 * 86_400_000;

type Entry = {
  visitor: string;
  landing: string;
  source?: string;
  campaign?: string;
  emailLink: boolean;
  seen: number;
};

export function forgetWorkshopVisit() {
  try {
    localStorage.removeItem(visitorKey);
    sessionStorage.removeItem(landingKey);
  } catch {
    // Storage is optional.
  }
}

// Preserve the entry page through calendar → detail navigation. A new tagged
// link starts its own attribution even for an existing browser.
export function workshopVisit(allowed: boolean) {
  if (!allowed) return;
  try {
    if (
      isTenantHost(location.host) ||
      !/(?:^|;\s*)analytics_consent=true(?:;|$)/.test(document.cookie)
    )
      return;
    const now = Date.now();
    const saved = JSON.parse(localStorage.getItem(visitorKey) || "null");
    let visitor = saved?.visitor;
    if (typeof visitor !== "string" || !(saved.expires > now)) {
      visitor = crypto.randomUUID();
      localStorage.setItem(
        visitorKey,
        JSON.stringify({ visitor, expires: now + lifetime }),
      );
    }
    const tags = new URLSearchParams(location.search);
    const email = /^(email|newsletter)$/i.test(tags.get("utm_medium") ?? "");
    const campaign =
      campaignValue(tags.get("utm_campaign")) ||
      (email ? campaignValue(tags.get("utm_content")) : undefined);
    const source =
      campaignValue(tags.get("utm_source")) || (email ? "Email" : undefined);
    const previous: Entry | null = JSON.parse(
      sessionStorage.getItem(landingKey) || "null",
    );
    const carry =
      !campaign &&
      !source &&
      previous?.visitor === visitor &&
      previous &&
      now - previous.seen < 30 * 60_000;
    const entry: Entry = {
      visitor,
      seen: now,
      emailLink: carry ? previous.emailLink : email,
      landing: carry ? previous.landing : location.pathname,
      campaign: carry ? previous.campaign : campaign,
      source: carry ? previous.source : source,
    };
    sessionStorage.setItem(landingKey, JSON.stringify(entry));
    return {
      emailLink: entry.emailLink,
      visitor: entry.visitor,
      landing: entry.landing,
      source: entry.source,
      campaign: entry.campaign,
    };
  } catch {
    return;
  }
}

export function measureWorkshop(allowed: boolean, started: boolean) {
  const visit = workshopVisit(allowed);
  if (!visit) return;
  try {
    void fetch("/api/live/visit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ visit, started }),
      keepalive: true,
      referrerPolicy: "strict-origin",
    }).catch(() => {});
  } catch {
    // Optional measurement must never affect the form.
  }
}
