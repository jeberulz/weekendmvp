"use client";

import { useMutation, useQuery } from "convex/react";
import { Bell, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Popover } from "radix-ui";
import { useId, useState } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { QuietErrorBoundary, WhenConvexReady } from "@/components/platform/client-gates";
import type { InboxItem } from "@/lib/notifications/contracts";
import { bellLabel, countLabel, fullDate, itemDate } from "@/lib/notifications/format";
import { cn } from "@/lib/utils";
import { CategoryMark, INBOX_PATH, InboxLink, categoryLabel, focusRing } from "./parts";

/**
 * WP120-S3. The workspace header bell. With unread items it shows a count
 * badge and opens the Updates panel: the newest unread items and a way into
 * the inbox. Before Convex is ready, or if the count cannot load, it is a
 * plain link to the inbox, so it never shows a broken state.
 */

const bellClass = cn(
  "relative flex size-11 shrink-0 items-center justify-center rounded-lg text-home-ink-2 transition-colors hover:bg-home-card hover:text-home-ink data-[state=open]:bg-home-card data-[state=open]:text-home-ink",
  focusRing,
);

function PlainBell() {
  return (
    <Link href={INBOX_PATH} aria-label="Notifications" title="Notifications" className={bellClass}>
      <Bell className="size-5" aria-hidden />
    </Link>
  );
}

function PanelItem({ item, now, onOpen }: { item: InboxItem; now: Date; onOpen: () => void }) {
  const content = (
    <>
      <CategoryMark category={item.category} className="mt-0.5" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-baseline justify-between gap-3">
          <span className="line-clamp-2 text-sm font-medium text-home-ink">{item.title}</span>
          <time
            dateTime={new Date(item.publishedAt).toISOString()}
            title={fullDate(item.publishedAt)}
            className="shrink-0 text-xs text-home-ink-3"
          >
            {itemDate(item.publishedAt, now)}
          </time>
        </span>
        <span className="line-clamp-2 text-[13px] leading-5 text-home-ink-2">{item.body}</span>
        <span className="text-xs text-home-ink-3">{categoryLabel(item.category)}</span>
      </span>
    </>
  );
  const rowClass = cn(
    "flex min-h-11 gap-3 px-4 py-3 text-left transition-colors hover:bg-home-sunk/60 focus-visible:bg-home-sunk/60",
    "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-home-orange-ink",
  );
  return (
    <li className="border-b border-home-rule last:border-b-0">
      {item.href === null ? (
        <Link href={`${INBOX_PATH}#n-${item.id}`} className={rowClass} onClick={onOpen}>
          {content}
        </Link>
      ) : (
        <InboxLink href={item.href} className={rowClass} onNavigate={onOpen}>
          {content}
        </InboxLink>
      )}
    </li>
  );
}

function LiveBell() {
  const summary = useQuery(api.notifications.inbox.summary);
  const markRead = useMutation(api.notifications.inbox.markRead);
  const markAllRead = useMutation(api.notifications.inbox.markAllRead);
  const [open, setOpen] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [now, setNow] = useState(() => new Date());
  const headingId = useId();

  if (summary === undefined) return <PlainBell />;

  const { unreadCount, capped, latest } = summary;
  const label = bellLabel(unreadCount, capped);

  function openItem(item: InboxItem) {
    setOpen(false);
    // Best effort: a failed mark leaves the item unread, nothing else.
    void markRead({ messageId: item.id as Id<"inbox_messages"> }).catch(() => undefined);
  }

  async function clearAll() {
    try {
      await markAllRead({});
      setAnnouncement("All notifications marked as read.");
    } catch {
      setAnnouncement("Could not mark notifications as read. Try again.");
    }
  }

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setNow(new Date());
          setAnnouncement("");
        }
        setOpen(next);
      }}
    >
      <Popover.Trigger asChild>
        <button type="button" aria-label={label} title={label} className={bellClass}>
          <Bell className="size-5" aria-hidden />
          {unreadCount > 0 ? (
            <span
              aria-hidden
              className="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-home-orange-ink px-1 font-mono text-[10px] font-semibold leading-none text-home-card ring-2 ring-home-paper"
            >
              {countLabel(unreadCount, capped)}
            </span>
          ) : null}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          collisionPadding={16}
          aria-labelledby={headingId}
          className="theme-desk z-50 flex w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border border-home-rule bg-home-card font-sans text-home-ink shadow-[0_16px_40px_-16px_rgba(26,24,20,0.35)] outline-none"
        >
          <div className="flex min-h-12 items-center justify-between gap-3 border-b border-home-rule px-4">
            <h2 id={headingId} className="text-sm font-semibold text-home-ink">
              Updates
            </h2>
            {unreadCount > 0 ? (
              <button
                type="button"
                onClick={() => void clearAll()}
                className={cn("-mr-2 min-h-11 rounded-md px-2 text-[13px] text-home-ink-2 hover:text-home-ink hover:underline", focusRing)}
              >
                Mark all as read
              </button>
            ) : null}
          </div>

          {latest.length === 0 ? (
            <p className="px-4 py-6 text-sm text-home-ink-2">You’re all caught up. New announcements and updates show up here.</p>
          ) : (
            <ul aria-label="Newest unread" className="max-h-[min(26rem,60dvh)] overflow-y-auto">
              {latest.map((item) => (
                <PanelItem key={item.id} item={item} now={now} onOpen={() => openItem(item)} />
              ))}
            </ul>
          )}

          <Link
            href={INBOX_PATH}
            onClick={() => setOpen(false)}
            className={cn(
              "flex min-h-12 items-center gap-3 border-t border-home-rule px-4 text-sm font-medium text-home-ink transition-colors hover:bg-home-sunk/60",
              "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-home-orange-ink",
            )}
          >
            <span className="flex-1">Go to all notifications</span>
            {unreadCount > 0 ? (
              <span className="rounded-full bg-home-ember-soft px-2 py-0.5 text-xs font-semibold text-home-orange-ink">
                {countLabel(unreadCount, capped)} unread
              </span>
            ) : null}
            <ChevronRight className="size-4 text-home-ink-3" aria-hidden />
          </Link>
          <p role="status" className="sr-only">
            {announcement}
          </p>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function NotificationBell() {
  return (
    <WhenConvexReady fallback={<PlainBell />}>
      <QuietErrorBoundary fallback={<PlainBell />}>
        <LiveBell />
      </QuietErrorBoundary>
    </WhenConvexReady>
  );
}
