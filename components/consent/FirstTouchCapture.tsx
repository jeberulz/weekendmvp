"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { campaignParams, isExcludedLandingPath, sanitizeFirstTouch, type FirstTouch } from "@/lib/signup-attribution";
import { isTenantHost } from "@/lib/tenant-host";
import { captureWorkshopAttribution } from "@/lib/live/workshop-attrib";
import { useConsent } from "./ConsentProvider";

export const FIRST_TOUCH_KEY = "wmvp:first-touch";

// A read/check followed by setItem can otherwise race between two new tabs.
// Signup reads queue behind a capture already in progress at this origin.
async function withFirstTouchLock<T>(operation: () => T): Promise<T> {
  return navigator.locks ? navigator.locks.request(FIRST_TOUCH_KEY, operation) : operation();
}

export async function readFirstTouch(): Promise<FirstTouch | undefined> {
  try {
    const raw = await withFirstTouchLock(() => localStorage.getItem(FIRST_TOUCH_KEY));
    return raw ? sanitizeFirstTouch(JSON.parse(raw), Date.now()) : undefined;
  } catch {
    return undefined;
  }
}

export function FirstTouchCapture() {
  const { consent, hasAnalyticsConsent } = useConsent();
  const pathname = usePathname();
  useEffect(() => captureWorkshopAttribution(consent, hasAnalyticsConsent), [consent, hasAnalyticsConsent, pathname]);
  useEffect(() => {
    void withFirstTouchLock(() => {
      if (consent === false || !hasAnalyticsConsent()) {
        if (localStorage.getItem(FIRST_TOUCH_KEY) !== null) localStorage.removeItem(FIRST_TOUCH_KEY);
        return;
      }
      if (consent !== true || localStorage.getItem(FIRST_TOUCH_KEY) !== null) return;
      const url = new URL(window.location.href);
      if (isExcludedLandingPath(url.pathname) || isTenantHost(url.host)) return;
      const now = Date.now();
      const campaigns = Object.fromEntries(
        Object.entries(campaignParams).map(([field, param]) => [field, url.searchParams.get(param)]),
      );
      const referrer = document.referrer ? new URL(document.referrer) : undefined;
      const touch = sanitizeFirstTouch({
        ...campaigns,
        firstLandingPath: url.pathname,
        firstReferrer: referrer?.origin !== url.origin ? referrer?.href : undefined,
        firstSeenAt: now,
      }, now);
      localStorage.setItem(FIRST_TOUCH_KEY, JSON.stringify(touch));
    }).catch(() => { /* Storage can be disabled by the browser. */ });
  }, [consent, hasAnalyticsConsent, pathname]);
  return null;
}
