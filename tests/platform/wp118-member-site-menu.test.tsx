// @vitest-environment jsdom
import type { ReactNode } from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test, vi } from "vitest";

// WP118. Signed-in members keep the landing page's site menu on phones: the
// workspace header and the idea reader's member header open the same drawer as
// public pages, without the Login, Sign up and Dashboard block.

const nav = vi.hoisted(() => ({ pathname: "/dashboard" }));
vi.mock("convex/react", () => ({
  useQuery: () => undefined,
  useMutation: () => vi.fn(),
  useConvex: () => ({ query: vi.fn() }),
  useConvexAuth: () => ({ isAuthenticated: true, isLoading: false }),
}));
vi.mock("../../components/platform/client-gates", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../components/platform/client-gates")>()),
  WhenConvexReady: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("../../components/idea-requests/IdeaRequestWidget", () => ({ IdeaRequestWidget: () => null }));
vi.mock("next/font/google", () => ({
  Newsreader: () => ({ className: "font-serif", variable: "--font-serif", style: { fontFamily: "serif" } }),
}));

import { MobileNav } from "../../components/layout/MobileNav";
import { SITE_NAV_SECTIONS } from "../../components/layout/site-navigation";
import { IdeaMemberNav } from "../../components/ideas/IdeaMemberNav";
import { WorkspaceShell } from "../../components/platform/shell/WorkspaceShell";

afterEach(() => {
  cleanup();
  nav.pathname = "/dashboard";
});

const SITE_LINKS = [
  ["Home", "/"],
  ["Resources", "/resources"],
  ["Articles", "/articles"],
  ["Newsletter", "/newsletter"],
  ["Starter Kit", "/starter-kit"],
] as const;

async function openSiteMenu(user: ReturnType<typeof userEvent.setup>) {
  const triggers = screen.getAllByRole("button", { name: "Open menu" });
  expect(triggers).toHaveLength(1);
  await user.click(triggers[0]);
  return { trigger: triggers[0], menu: screen.getByRole("dialog", { name: "Navigation menu" }) };
}

/** Every landing-page destination is reachable from the open drawer. */
async function expectEveryDiscoveryLink(user: ReturnType<typeof userEvent.setup>, menu: HTMLElement) {
  for (const [label, href] of SITE_LINKS) {
    expect(within(menu).getByRole("link", { name: label }).getAttribute("href")).toBe(href);
  }
  for (const section of SITE_NAV_SECTIONS) {
    const toggle = within(menu).getByRole("button", { name: section.label });
    await user.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    const panel = document.getElementById(toggle.getAttribute("aria-controls") ?? "");
    if (!panel || !menu.contains(panel)) throw new Error(`no panel for ${section.label}`);
    const hrefs = within(panel)
      .getAllByRole("link")
      .map((link) => link.getAttribute("href"));
    const expected = [...section.columns.flatMap((column) => column.links.map((link) => link.href)), section.footerLink.href];
    expect(hrefs).toEqual(expected);
  }
}

function expectNoAuthBlock(menu: HTMLElement) {
  for (const name of ["Login", "Sign up", "Dashboard"]) {
    expect(within(menu).queryByRole("link", { name })).toBeNull();
  }
}

describe("WP118-S1 workspace site menu", () => {
  test("the phone header opens the landing page's menu, hidden where the sidebar shows", async () => {
    const user = userEvent.setup();
    render(<WorkspaceShell>Page</WorkspaceShell>);
    const { trigger, menu } = await openSiteMenu(user);
    // Phones and tablets only: the sidebar and the tab bar switch at lg.
    expect(trigger.className).toContain("lg:hidden");
    expect(trigger.closest("header")).not.toBeNull();
    // Still under reduced motion, like the Account sheet beside it.
    expect(menu.className).toContain("motion-reduce:animate-none");
    await expectEveryDiscoveryLink(user, menu);
    expectNoAuthBlock(menu);
  });

  test("keeps the tab bar and the Account sheet beside it", () => {
    render(<WorkspaceShell>Page</WorkspaceShell>);
    const workspaceNav = screen.getByRole("navigation", { name: "Workspace" });
    for (const label of ["Home", "Ideas", "Saved", "Builds"]) {
      expect(within(workspaceNav).getAllByRole("link", { name: label }).length).toBeGreaterThan(0);
    }
    expect(
      screen.getAllByRole("button", { name: "Account" }).some((button) => button.getAttribute("aria-haspopup") === "dialog"),
    ).toBe(true);
  });

  test("closes with the close button and returns focus to the trigger", async () => {
    const user = userEvent.setup();
    render(<WorkspaceShell>Page</WorkspaceShell>);
    const { trigger, menu } = await openSiteMenu(user);
    await user.click(within(menu).getByRole("button", { name: "Close menu" }));
    expect(screen.queryByRole("dialog", { name: "Navigation menu" })).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});

describe("WP118-S2 idea reader member header", () => {
  test("signed-in idea pages get the same menu below md", async () => {
    nav.pathname = "/ideas/example-idea";
    const user = userEvent.setup();
    render(<IdeaMemberNav />);
    const { trigger, menu } = await openSiteMenu(user);
    expect(trigger.className).toContain("md:hidden");
    await expectEveryDiscoveryLink(user, menu);
    expectNoAuthBlock(menu);
  });

  test("keeps one labelled home link, with the W mark on phones and the wordmark from sm", () => {
    nav.pathname = "/ideas/example-idea";
    render(<IdeaMemberNav />);
    const home = screen.getAllByRole("link", { name: "Weekend MVP home" });
    expect(home).toHaveLength(1);
    expect(home[0].getAttribute("href")).toBe("/dashboard");
    expect(home[0].querySelector(".sm\\:hidden .logo-mark")).not.toBeNull();
    expect(home[0].querySelector(".hidden.sm\\:flex .logo")).not.toBeNull();
  });
});

describe("WP118 public menu is unchanged", () => {
  test("anonymous visitors still get Login and Sign up", async () => {
    nav.pathname = "/";
    const user = userEvent.setup();
    render(<MobileNav />);
    const { menu } = await openSiteMenu(user);
    expect(within(menu).getByRole("link", { name: "Login" }).getAttribute("href")).toBe("/login");
    expect(within(menu).getByRole("link", { name: "Sign up" }).getAttribute("href")).toBe("/signup");
  });
});
