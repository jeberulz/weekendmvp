/**
 * WP120. Dates and grouping for the inbox UI. Browser-only callers (behind
 * `WhenConvexReady`), so local time is safe to read; `now` is passed in so
 * the functions stay pure and testable.
 */

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** "Today", "Yesterday", "15 Jun", or "15 Jun 2025" outside the current year. */
export function itemDate(publishedAt: number, now: Date): string {
  const date = new Date(publishedAt);
  if (sameDay(date, now)) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(date, yesterday)) return "Yesterday";
  const day = `${date.getDate()} ${MONTHS_SHORT[date.getMonth()]}`;
  return date.getFullYear() === now.getFullYear() ? day : `${day} ${date.getFullYear()}`;
}

/** The full date for a `<time>` title and screen readers: "15 June 2026". */
export function fullDate(publishedAt: number): string {
  const date = new Date(publishedAt);
  return `${date.getDate()} ${MONTHS_LONG[date.getMonth()]} ${date.getFullYear()}`;
}

export type MonthGroup<T> = { key: string; label: string; items: T[] };

/** Splits newest-first items into month groups, keeping their order. */
export function groupByMonth<T extends { publishedAt: number }>(items: readonly T[]): MonthGroup<T>[] {
  const groups: MonthGroup<T>[] = [];
  for (const item of items) {
    const date = new Date(item.publishedAt);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    const last = groups.at(-1);
    if (last !== undefined && last.key === key) {
      last.items.push(item);
    } else {
      groups.push({ key, label: `${MONTHS_LONG[date.getMonth()]} ${date.getFullYear()}`, items: [item] });
    }
  }
  return groups;
}

/** "3", or "99+" past the cap. */
export function countLabel(count: number, capped: boolean): string {
  return capped ? `${count}+` : String(count);
}

/** The bell's accessible name. */
export function bellLabel(count: number, capped: boolean): string {
  if (count === 0) return "Notifications";
  return `Notifications, ${countLabel(count, capped)} unread`;
}
