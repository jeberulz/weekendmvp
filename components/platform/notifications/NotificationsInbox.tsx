"use client";

import { useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { useId, useRef, useState } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { QuietErrorBoundary, WhenConvexReady } from "@/components/platform/client-gates";
import { LIST_MAX, LIST_PAGE, type InboxItem } from "@/lib/notifications/contracts";
import { countLabel, fullDate, groupByMonth, itemDate } from "@/lib/notifications/format";
import { cn } from "@/lib/utils";
import { CategoryMark, INBOX_PATH, InboxLink, categoryLabel, focusRing } from "./parts";

/**
 * WP120-S3. The member's inbox: Unread and All views, newest first, grouped
 * by month. Items are marked read one by one or all at once; a link marks
 * its item read as it opens.
 */

export type InboxView = "unread" | "all";

const quietButton = cn(
  "min-h-11 rounded-md px-3 text-sm text-home-ink-2 transition-colors hover:bg-home-sunk hover:text-home-ink disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent",
  focusRing,
);

function ViewTabs({ view, unreadCount, capped }: { view: InboxView; unreadCount: number | null; capped: boolean }) {
  const tab = (target: InboxView) =>
    cn(
      "relative flex min-h-11 items-center gap-2 px-1 text-[15px] transition-colors",
      focusRing,
      view === target
        ? "font-semibold text-home-ink after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-home-ink"
        : "text-home-ink-3 hover:text-home-ink",
    );
  return (
    <nav aria-label="Inbox views" className="flex items-center gap-6">
      <Link href={INBOX_PATH} aria-current={view === "unread" ? "page" : undefined} className={tab("unread")}>
        Unread
        {unreadCount !== null && unreadCount > 0 ? (
          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-home-ink px-1.5 font-mono text-[11px] font-semibold text-home-card">
            <span className="sr-only">, </span>
            {countLabel(unreadCount, capped)}
          </span>
        ) : null}
      </Link>
      <Link href={`${INBOX_PATH}?view=all`} aria-current={view === "all" ? "page" : undefined} className={tab("all")}>
        All
      </Link>
    </nav>
  );
}

function ItemRow({
  item,
  now,
  onMarkRead,
}: {
  item: InboxItem;
  now: Date;
  onMarkRead: (item: InboxItem, viaLink: boolean) => void;
}) {
  return (
    <li
      id={`n-${item.id}`}
      className={cn(
        "flex scroll-mt-24 gap-3 rounded-xl px-3 py-4 sm:gap-4 sm:px-4",
        item.unread ? "bg-home-card shadow-[inset_0_0_0_1px_var(--color-home-rule)]" : "",
      )}
    >
      <CategoryMark category={item.category} className="mt-0.5" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-start justify-between gap-3">
          <h4 className={cn("text-[15px] leading-6 text-home-ink", item.unread ? "font-semibold" : "font-medium")}>
            {item.unread ? <span className="sr-only">Unread: </span> : null}
            {item.title}
          </h4>
          <span className="flex shrink-0 items-center gap-2 pt-0.5">
            <time
              dateTime={new Date(item.publishedAt).toISOString()}
              title={fullDate(item.publishedAt)}
              className="text-[13px] text-home-ink-3"
            >
              {itemDate(item.publishedAt, now)}
            </time>
            {item.unread ? <span aria-hidden className="size-2 rounded-full bg-home-orange" /> : null}
          </span>
        </div>
        <p className="text-xs uppercase tracking-[0.06em] text-home-ink-3">{categoryLabel(item.category)}</p>
        <p className="whitespace-pre-line text-[14px] leading-6 text-home-ink-2">{item.body}</p>
        {item.href !== null || item.unread ? (
          <div className="-ml-3 mt-1 flex flex-wrap items-center gap-1">
            {item.href !== null ? (
              <InboxLink
                href={item.href}
                onNavigate={() => {
                  if (item.unread) onMarkRead(item, true);
                }}
                className={cn(
                  "flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-home-orange-ink underline-offset-4 hover:underline",
                  focusRing,
                )}
              >
                {item.linkLabel ?? "Open"}
                <span className="sr-only">: {item.title}</span>
              </InboxLink>
            ) : null}
            {item.unread ? (
              <button type="button" onClick={() => onMarkRead(item, false)} className={quietButton}>
                Mark as read<span className="sr-only">: {item.title}</span>
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </li>
  );
}

function EmptyState({ view }: { view: InboxView }) {
  return (
    <div className="rounded-xl border border-dashed border-home-rule px-6 py-12 text-center">
      {view === "unread" ? (
        <>
          <p className="text-[15px] font-medium text-home-ink">You’re all caught up.</p>
          <p className="mt-1 text-sm text-home-ink-2">
            New announcements and updates land here.{" "}
            <Link href={`${INBOX_PATH}?view=all`} className={cn("rounded text-home-orange-ink underline underline-offset-4", focusRing)}>
              See all notifications
            </Link>
          </p>
        </>
      ) : (
        <>
          <p className="text-[15px] font-medium text-home-ink">Nothing here yet.</p>
          <p className="mt-1 text-sm text-home-ink-2">Announcements, updates and what’s new on Weekend MVP will show up here.</p>
        </>
      )}
    </div>
  );
}

function InboxSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-3">
      <div className="h-11 w-48 rounded-md bg-home-sunk" />
      {[0, 1, 2].map((key) => (
        <div key={key} className="flex gap-4 rounded-xl px-4 py-4">
          <div className="size-8 rounded-full bg-home-sunk" />
          <div className="flex flex-1 flex-col gap-2">
            <div className="h-4 w-2/3 rounded bg-home-sunk" />
            <div className="h-3 w-full rounded bg-home-sunk" />
            <div className="h-3 w-5/6 rounded bg-home-sunk" />
          </div>
        </div>
      ))}
    </div>
  );
}

function LiveInbox({ view }: { view: InboxView }) {
  const [limit, setLimit] = useState(LIST_PAGE);
  const live = useQuery(api.notifications.inbox.list, { view, limit });
  // "Show more" changes the arguments, and the query answers undefined until
  // the bigger page arrives. Keep the last answer on screen meanwhile.
  const [lastAnswer, setLastAnswer] = useState(live);
  if (live !== undefined && live !== lastAnswer) setLastAnswer(live);
  const result = live ?? lastAnswer;
  const markRead = useMutation(api.notifications.inbox.markRead);
  const markAllRead = useMutation(api.notifications.inbox.markAllRead);
  const [status, setStatus] = useState("");
  const [now] = useState(() => new Date());
  const listRef = useRef<HTMLDivElement>(null);
  const listHeadingId = useId();

  function handleMarkRead(item: InboxItem, viaLink: boolean) {
    const done = markRead({ messageId: item.id as Id<"inbox_messages"> });
    if (viaLink) {
      void done.catch(() => undefined);
      return;
    }
    // In the Unread view the item disappears; keep focus inside the list.
    if (view === "unread") listRef.current?.focus();
    done.then(
      () => setStatus(`Marked “${item.title}” as read.`),
      () => setStatus("Could not mark it as read. Try again."),
    );
  }

  async function handleMarkAll() {
    if (unreadCount === null || unreadCount === 0) return;
    try {
      await markAllRead({});
      setStatus("All notifications marked as read.");
    } catch {
      setStatus("Could not mark notifications as read. Try again.");
    }
  }

  const unreadCount = result?.unreadCount ?? null;
  const groups = result === undefined ? [] : groupByMonth(result.items);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 border-b border-home-rule">
        <ViewTabs view={view} unreadCount={unreadCount} capped={result?.capped ?? false} />
        {/* aria-disabled, not disabled: a focused button that turns disabled drops keyboard focus. */}
        <button
          type="button"
          onClick={() => void handleMarkAll()}
          aria-disabled={unreadCount === null || unreadCount === 0}
          className={cn(quietButton, "mb-1 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-disabled:hover:bg-transparent")}
        >
          Mark all as read
        </button>
      </div>

      <p role="status" className="sr-only">
        {status}
      </p>

      {result === undefined ? (
        <InboxSkeleton />
      ) : result.items.length === 0 ? (
        <EmptyState view={view} />
      ) : (
        <div ref={listRef} tabIndex={-1} aria-labelledby={listHeadingId} className="flex flex-col gap-8 outline-none">
          <h2 id={listHeadingId} className="sr-only">
            {view === "unread" ? "Unread notifications" : "All notifications"}
          </h2>
          {groups.map((group) => (
            <section key={group.key} aria-labelledby={`month-${group.key}`} className="flex flex-col gap-2">
              <h3 id={`month-${group.key}`} className="px-3 font-mono text-[12px] uppercase tracking-[0.12em] text-home-ink-3 sm:px-4">
                {group.label}
              </h3>
              <ul className="flex flex-col gap-1">
                {group.items.map((item) => (
                  <ItemRow key={item.id} item={item} now={now} onMarkRead={handleMarkRead} />
                ))}
              </ul>
            </section>
          ))}
          {result.hasMore && limit < LIST_MAX ? (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setLimit((current) => Math.min(current + LIST_PAGE, LIST_MAX))}
                className={cn(
                  "min-h-11 rounded-lg border border-home-rule bg-home-card px-5 text-sm font-medium text-home-ink hover:border-home-ink-3",
                  focusRing,
                )}
              >
                Show more
              </button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

export function NotificationsInbox({ view }: { view: InboxView }) {
  return (
    <WhenConvexReady
      fallback={<InboxSkeleton />}
      unavailable={<p className="text-sm text-home-ink-2">Notifications are not available right now.</p>}
    >
      <QuietErrorBoundary
        fallback={<p role="alert" className="text-sm text-home-ink-2">Your notifications could not load. Refresh the page to try again.</p>}
      >
        {/* Keyed by view, so a new view starts from the first page again. */}
        <LiveInbox key={view} view={view} />
      </QuietErrorBoundary>
    </WhenConvexReady>
  );
}
