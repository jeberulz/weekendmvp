// @vitest-environment jsdom
import type { ReactNode } from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { FunctionReference } from "convex/server";
import { afterEach, describe, expect, test, vi } from "vitest";

// WP120. The member inbox: shared content rules, date helpers, the header
// bell and the inbox page, with Convex answers stubbed per function name.

const convex = vi.hoisted(() => ({
  answers: {} as Record<string, unknown>,
  fail: false,
  calls: [] as { name: string; args: unknown }[],
}));

vi.mock("convex/react", async () => {
  const { getFunctionName } = await import("convex/server");
  return {
    useQuery: (query: FunctionReference<"query">) => {
      if (convex.fail) throw new Error("session expired");
      return convex.answers[getFunctionName(query)];
    },
    useMutation: (mutation: FunctionReference<"mutation">) => {
      const name = getFunctionName(mutation);
      return (args: unknown) => {
        convex.calls.push({ name, args });
        return Promise.resolve(null);
      };
    },
    useConvex: () => ({ query: vi.fn() }),
    useConvexAuth: () => ({ isAuthenticated: true, isLoading: false }),
  };
});
vi.mock("../../components/platform/client-gates", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../components/platform/client-gates")>()),
  WhenConvexReady: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

import { NotificationBell } from "../../components/platform/notifications/NotificationBell";
import { NotificationsInbox } from "../../components/platform/notifications/NotificationsInbox";
import { isAllowedInboxHref, normalizeInboxDraft, type InboxItem } from "../../lib/notifications/contracts";
import { bellLabel, groupByMonth, itemDate } from "../../lib/notifications/format";

afterEach(() => {
  cleanup();
  convex.answers = {};
  convex.fail = false;
  convex.calls = [];
});

const NOW = new Date(2026, 11, 1, 18, 0, 0);

function item(overrides: Partial<InboxItem> = {}): InboxItem {
  return {
    id: "k57item00000000000000000000000001",
    category: "whats_new",
    title: "Collections are here",
    body: "Group your saved ideas into collections.",
    href: "/dashboard/saved",
    linkLabel: "Open Saved",
    publishedAt: NOW.getTime() - 60_000,
    unread: true,
    ...overrides,
  };
}

describe("WP120 content rules", () => {
  test("links are site paths or https addresses only", () => {
    for (const ok of ["/dashboard", "/ideas/some-idea?x=1#top", "https://example.com/docs"]) expect(isAllowedInboxHref(ok)).toBe(true);
    for (const bad of ["", "//evil.example", "/\\evil.example", "javascript:alert(1)", "http://plain.example", "data:text/html,hi", "https://user:pw@example.com", "/has space"]) {
      expect(isAllowedInboxHref(bad), bad).toBe(false);
    }
  });

  test("drafts are trimmed, control characters dropped, and the first problem is named", () => {
    const result = normalizeInboxDraft({ category: "update", title: "  Two   spaces \u0007 ", body: "a\r\n\r\n\r\n\r\nb", href: " ", linkLabel: "" });
    expect(result).toEqual({ ok: true, draft: { category: "update", title: "Two spaces", body: "a\n\nb", href: null, linkLabel: null } });
    expect(normalizeInboxDraft({ category: "update", title: "T", body: "B", href: null, linkLabel: "Go" })).toEqual({ ok: false, problem: "LINK_LABEL_WITHOUT_LINK" });
    expect(normalizeInboxDraft({ category: "update", title: "T", body: "", href: null, linkLabel: null })).toEqual({ ok: false, problem: "BODY_REQUIRED" });
  });
});

describe("WP120 dates and labels", () => {
  test("item dates read Today, Yesterday, day and month, then the year", () => {
    expect(itemDate(new Date(2026, 11, 1, 8).getTime(), NOW)).toBe("Today");
    expect(itemDate(new Date(2026, 10, 30, 23).getTime(), NOW)).toBe("Yesterday");
    expect(itemDate(new Date(2026, 5, 15).getTime(), NOW)).toBe("15 Jun");
    expect(itemDate(new Date(2025, 0, 28).getTime(), NOW)).toBe("28 Jan 2025");
  });

  test("groups keep newest-first order by month", () => {
    const groups = groupByMonth([
      { publishedAt: new Date(2026, 5, 15).getTime() },
      { publishedAt: new Date(2026, 5, 2).getTime() },
      { publishedAt: new Date(2026, 0, 28).getTime() },
    ]);
    expect(groups.map((group) => [group.label, group.items.length])).toEqual([["June 2026", 2], ["January 2026", 1]]);
  });

  test("the bell names its count", () => {
    expect(bellLabel(0, false)).toBe("Notifications");
    expect(bellLabel(3, false)).toBe("Notifications, 3 unread");
    expect(bellLabel(99, true)).toBe("Notifications, 99+ unread");
  });
});

describe("WP120 header bell", () => {
  test("is a plain link to the inbox while loading or when the count fails", () => {
    render(<NotificationBell />);
    expect(screen.getByRole("link", { name: "Notifications" }).getAttribute("href")).toBe("/dashboard/notifications");
    cleanup();
    convex.fail = true;
    render(<NotificationBell />);
    expect(screen.getByRole("link", { name: "Notifications" }).getAttribute("href")).toBe("/dashboard/notifications");
  });

  test("shows the unread count and opens the Updates panel with the newest items", async () => {
    const user = userEvent.setup();
    const first = item();
    const second = item({ id: "k57item00000000000000000000000002", title: "Live build Saturday", href: null, linkLabel: null, category: "announcement" });
    convex.answers["notifications/inbox:summary"] = { unreadCount: 3, capped: false, latest: [first, second] };
    render(<NotificationBell />);

    const bell = screen.getByRole("button", { name: "Notifications, 3 unread" });
    expect(bell.textContent).toContain("3");
    await user.click(bell);

    const panel = screen.getByRole("dialog", { name: "Updates" });
    const links = within(panel).getAllByRole("link");
    expect(links[0]?.getAttribute("href")).toBe("/dashboard/saved");
    // No link of its own: it opens at its place in the inbox.
    expect(links[1]?.getAttribute("href")).toBe(`/dashboard/notifications#n-${second.id}`);
    const footer = within(panel).getByRole("link", { name: /Go to all notifications/ });
    expect(footer.getAttribute("href")).toBe("/dashboard/notifications");
    expect(footer.textContent).toContain("3 unread");

    // jsdom cannot navigate; stop the link's default after React has handled the click.
    const stop = (event: Event) => event.preventDefault();
    window.addEventListener("click", stop);
    await user.click(within(panel).getByRole("link", { name: /Collections are here/ }));
    window.removeEventListener("click", stop);
    expect(convex.calls).toEqual([{ name: "notifications/inbox:markRead", args: { messageId: first.id } }]);
  });

  test("caps the badge and offers Mark all as read", async () => {
    const user = userEvent.setup();
    convex.answers["notifications/inbox:summary"] = { unreadCount: 99, capped: true, latest: [item()] };
    render(<NotificationBell />);
    await user.click(screen.getByRole("button", { name: "Notifications, 99+ unread" }));
    await user.click(screen.getByRole("button", { name: "Mark all as read" }));
    expect(convex.calls).toEqual([{ name: "notifications/inbox:markAllRead", args: {} }]);
    expect(await screen.findByText("All notifications marked as read.")).toBeTruthy();
  });

  test("says the member is caught up when nothing is unread", async () => {
    const user = userEvent.setup();
    convex.answers["notifications/inbox:summary"] = { unreadCount: 0, capped: false, latest: [] };
    render(<NotificationBell />);
    await user.click(screen.getByRole("button", { name: "Notifications" }));
    const panel = screen.getByRole("dialog", { name: "Updates" });
    expect(panel.textContent).toContain("You’re all caught up.");
    expect(within(panel).queryByRole("button", { name: "Mark all as read" })).toBeNull();
  });
});

describe("WP120 inbox page", () => {
  test("lists items by month with unread cues and per-item actions", async () => {
    const user = userEvent.setup();
    const unread = item({ publishedAt: new Date(2026, 5, 15).getTime() });
    const read = item({
      id: "k57item00000000000000000000000003", title: "Exotic pet marketplace report", href: "https://example.com/report",
      linkLabel: null, unread: false, category: "update", publishedAt: new Date(2026, 0, 28).getTime(),
    });
    convex.answers["notifications/inbox:list"] = { items: [unread, read], hasMore: false, unreadCount: 1, capped: false };
    render(<NotificationsInbox view="all" />);

    expect(screen.getByRole("link", { name: "All" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Unread , 1" }).getAttribute("href")).toBe("/dashboard/notifications");
    expect(screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent)).toEqual(["June 2026", "January 2026"]);
    expect(screen.getByRole("heading", { level: 4, name: "Unread: Collections are here" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 4, name: "Exotic pet marketplace report" })).toBeTruthy();

    const external = screen.getByRole("link", { name: /^Open.*Exotic pet marketplace report.*\(opens in a new tab\)$/ });
    expect(external.getAttribute("target")).toBe("_blank");
    expect(external.getAttribute("rel")).toBe("noopener noreferrer");
    // Read items offer no "Mark as read".
    expect(screen.getAllByRole("button", { name: /Mark as read/ })).toHaveLength(1);

    await user.click(screen.getByRole("button", { name: /^Mark as read.*Collections are here$/ }));
    await user.click(screen.getByRole("button", { name: "Mark all as read" }));
    expect(convex.calls).toEqual([
      { name: "notifications/inbox:markRead", args: { messageId: unread.id } },
      { name: "notifications/inbox:markAllRead", args: {} },
    ]);
  });

  test("empty views explain themselves, and Mark all as read waits for something unread", () => {
    convex.answers["notifications/inbox:list"] = { items: [], hasMore: false, unreadCount: 0, capped: false };
    render(<NotificationsInbox view="unread" />);
    expect(screen.getByText("You’re all caught up.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "See all notifications" }).getAttribute("href")).toBe("/dashboard/notifications?view=all");
    const markAll = screen.getByRole("button", { name: "Mark all as read" });
    expect(markAll.getAttribute("aria-disabled")).toBe("true");
    markAll.click();
    expect(convex.calls).toEqual([]);
  });

  test("Show more appears only when more items exist", () => {
    convex.answers["notifications/inbox:list"] = { items: [item()], hasMore: true, unreadCount: 1, capped: false };
    render(<NotificationsInbox view="unread" />);
    expect(screen.getByRole("button", { name: "Show more" })).toBeTruthy();
  });
});
