"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { workshopHref } from "@/lib/live/workshop-links";

const DISMISS_MS = 7 * 24 * 60 * 60 * 1000;

export type LiveBannerHeroCopy = {
  headline: string;
  body: string;
  cta: string;
  href?: string;
};

function readDismissed(key: string): boolean {
  try {
    return Number(localStorage.getItem(key)) > Date.now();
  } catch {
    return false;
  }
}

export function LiveBanner({
  src,
  copy,
}: {
  src: string;
  copy: LiveBannerHeroCopy;
}) {
  const isStarter = copy.href !== undefined;
  const dismissKey = isStarter
    ? "wmvp-starter-banner-dismissed"
    : "wmvp-live-banner-dismissed";
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const sync = () => setDismissed(readDismissed(dismissKey));
    sync();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [dismissKey]);

  if (dismissed) return null;

  function dismiss() {
    try {
      localStorage.setItem(dismissKey, String(Date.now() + DISMISS_MS));
    } catch {
      /* The banner can still close for this page view. */
    }
    setDismissed(true);
  }

  const eyebrow = isStarter ? "5-to-9 Starter" : "Free Saturday workshops";
  return (
    <div className="px-4 pt-3 sm:px-6">
      <div
        role="region"
        aria-label={eyebrow}
        className="mx-auto flex max-w-[896px] flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-home-rule bg-[#FCFAF7]/90 px-4 py-2.5 shadow-sm sm:px-5"
      >
        <div className="min-w-0 flex-[1_1_280px]">
          <div className="font-mono text-[10px] tracking-[0.08em] text-home-orange-ink uppercase">
            {eyebrow}
          </div>
          <p className="text-sm text-home-ink">{copy.headline}</p>
          <p className="mt-0.5 hidden text-xs text-[#6B6457] sm:block">
            {copy.body}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href={copy.href ?? workshopHref(src, "hero")}
            className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-[#A84A00] underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A84A00]"
          >
            {copy.cta}
            <span aria-hidden="true">→</span>
          </Link>
          <button
            type="button"
            onClick={dismiss}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-[#6B6457] hover:bg-home-sunk hover:text-home-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-home-ink"
            aria-label={
              isStarter
                ? "Dismiss Starter banner for 7 days"
                : "Dismiss live banner for 7 days"
            }
          >
            <span aria-hidden="true">✕</span>
          </button>
        </div>
      </div>
    </div>
  );
}
