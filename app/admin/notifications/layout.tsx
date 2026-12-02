import type { Metadata } from "next";
import type { ReactNode } from "react";

import { assertEditorialRoutesEnabled } from "@/lib/editorial/runtime/route-guard";

/**
 * WP119-S2. The owner's broadcast console. Middleware already answers every
 * `/admin/*` request from anyone but the bound super admin with a real 404;
 * the page checks again on the server (`requireBroadcastBackend`) and every
 * Convex call checks `requireSuperAdmin`. Never indexed, never in the sitemap.
 */
export async function generateMetadata(): Promise<Metadata> {
  assertEditorialRoutesEnabled();
  return {
    title: { absolute: "Notifications — Weekend MVP" },
    robots: {
      index: false,
      follow: false,
      noarchive: true,
      nocache: true,
      googleBot: { index: false, follow: false, noarchive: true, noimageindex: true },
    },
    referrer: "no-referrer",
  };
}

export default function NotificationsAdminLayout({ children }: { children: ReactNode }) {
  assertEditorialRoutesEnabled();
  return children;
}
