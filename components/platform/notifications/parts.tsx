"use client";

import { Megaphone, RefreshCw, Sparkles, UserRound, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { INBOX_CATEGORY_LABELS, isExternalInboxHref, type InboxCategory } from "@/lib/notifications/contracts";
import { cn } from "@/lib/utils";

/** WP119-S3. Pieces shared by the header Updates panel and the inbox page. */

export const INBOX_PATH = "/dashboard/notifications";

export const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-home-orange-ink";

const CATEGORY_STYLE: Record<InboxCategory, { icon: LucideIcon; chip: string }> = {
  announcement: { icon: Megaphone, chip: "bg-home-ochre text-home-ochre-ink" },
  update: { icon: RefreshCw, chip: "bg-home-sky text-home-sky-ink" },
  whats_new: { icon: Sparkles, chip: "bg-home-sage text-home-sage-ink" },
  account: { icon: UserRound, chip: "bg-home-clay text-home-clay-ink" },
};

/** The round category mark. Decorative: the category is always written out nearby. */
export function CategoryMark({ category, className }: { category: InboxCategory; className?: string }) {
  const { icon: Icon, chip } = CATEGORY_STYLE[category];
  return (
    <span aria-hidden className={cn("flex size-8 shrink-0 items-center justify-center rounded-full", chip, className)}>
      <Icon className="size-4" />
    </span>
  );
}

export function categoryLabel(category: InboxCategory): string {
  return INBOX_CATEGORY_LABELS[category];
}

/**
 * A link out of an inbox item. Paths on this site use client navigation;
 * `https` links open a new tab and say so to screen readers.
 */
export function InboxLink({
  href,
  className,
  onNavigate,
  children,
}: {
  href: string;
  className?: string;
  onNavigate?: () => void;
  children: ReactNode;
}) {
  if (isExternalInboxHref(href)) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={className} onClick={onNavigate}>
        {children}
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    );
  }
  return (
    <Link href={href} className={className} onClick={onNavigate}>
      {children}
    </Link>
  );
}
