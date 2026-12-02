# WP120 · Member notifications inbox progress

The owner asked for a notification bell where signed-in members receive broadcast messages, latest updates and what's new, with an inbox view, and shared reference screenshots of a bell, an "Updates" panel and a notifications page with Unread and All tabs. The work starts from `origin/main` at `ea061178` in `.worktrees/wp119-notifications`, because the root checkout holds WP118 (profile avatar) in progress.

## Implementation

- **S1 store and member functions.** `convex/notifications/tables.ts` adds `inbox_messages`, `inbox_reads` and `inbox_state`, spread into the schema with one import and one line. A broadcast is one row however many members there are. Read state is a per-member watermark plus one row per item opened after it, so "Mark all as read" is one write. `summary`, `list`, `markRead` and `markAllRead` take identity from the session only. `deliverToMember` is internal, ready for system events. Account deletion drains the member's read rows, watermark and personal messages.
- **S2 owner console.** `/admin/notifications` composes a message (type, title, plain-text body, optional link and link text) with a live preview in the member style, saves drafts, publishes behind an explicit confirm, withdraws, and deletes drafts. Convex checks `requireSuperAdmin` on every call and audits publish and withdraw. A stale publish (the draft changed in another tab after preview) is refused. `EDITORIAL_FIXTURE_MODE=local-demo` serves an in-memory store for local review.
- **S3 member UI.** The workspace header has a bell on desktop and phone, with an unread badge ("99+" past the cap) and an Updates panel: up to five newest unread items, Mark all as read, and Go to all notifications with the unread count. `/dashboard/notifications` has Unread and All views, month headings, unread dots with a text equivalent, per-item Mark as read, link actions that mark the item read, and Show more. Before Convex is ready, or if the count fails, the bell is a plain link to the inbox.

## Decisions for owner review

Recorded in `docs/wp/RULINGS.md` (2026-12-02):

- Broadcasts from before an account existed show as read history, not unread.
- Publishing is immediate, in-product only, to every member. A sent broadcast cannot be edited; it can be withdrawn.

## Verification

- `npx vitest run convex/notifications`: 13 Convex tests (visibility, drafts and withdrawn never shown, personal isolation, history before signup, idempotent mark read, mark all read, the 99 cap and limits, signed-out refusal, owner-only console, stale publish, audit rows, content rules, account deletion).
- `npx vitest run tests/platform/wp120-notifications.test.tsx`: 12 UI and contract tests (link rules, trimming, dates, month groups, bell label, plain-link fallback, panel contents and mark read, caps, empty states, inbox actions).
- `npm run typecheck` passed. `npm run lint`: 0 errors, 44 warnings, all pre-existing. `git diff --check` passed.
- `VITEST_MAX_WORKERS=2 npm test` passed end to end (exit 0, 7,199 Vitest tests including 1,587 Convex and 3,092 platform). Two small follow-up edits (newest-first read scan, the inbox keeping its list while "Show more" loads) were re-checked with the notifications, account, shell and UI tests (66 passing).
- `npm run build` passed. `/admin/notifications` builds like `/admin/feedback` (static shell, owner-checked dynamic content); `/dashboard/notifications` is dynamic. The worktree needs a real `node_modules` (an APFS clone of the root's), because Turbopack does not follow a symlink outside the project root.
- Local `next dev` with `EDITORIAL_FIXTURE_MODE=local-demo`: `/admin/notifications` returned 200 with the composer, preview, fixture messages and `noindex`; signed out, `/dashboard/notifications` returned 307 to `/login?returnTo=%2Fdashboard%2Fnotifications`.
- Visual check: the bell, Updates panel and inbox were rendered with sample data and the compiled Tailwind CSS at 760 and 390 px widths, and the admin console at 1200 px. The signed-in pages were not exercised against a live Convex deployment.
- Accessibility review (manual, against WCAG 2.1 AA): 44 px targets, visible focus rings, a labelled non-modal popover (Radix, Escape closes and returns focus), the badge count in the bell's accessible name, unread state written out for screen readers, polite status messages, `aria-disabled` so "Mark all as read" keeps focus, external links announced as opening a new tab. The project `a11y-check` skill is not installed in this session, so it was not run.

## Docs

- `CLAUDE.md` key paths, `docs/PROJECT_STRATEGY.md` registry, `docs/wp/RULINGS.md`, this log and the stories file.

## Merge note

WP118 (profile avatar) merged to `main` as #401 while this package was open. Both touch `convex/schema.ts`, `convex/account/purge.ts` and `WorkspaceShell.tsx`; this branch was rebased onto it (only the `CLAUDE.md` and registry entries conflicted, resolved by keeping both), and typecheck, lint, the Convex and platform suites and the build were run again on the rebased branch.

The member site menu then merged as #402 under the number WP119, so this package became WP120: its stories, progress, test file, registry entry, rulings rows and code comments were renumbered, and the branch is now `codex/wp120-notifications-inbox`. The branch was rebased onto `e20feb1b`. #402 also added a control to the right of the workspace header, so the two now share one right-hand group: the bell, then the site menu button (phones and tablets only). On the renumbered branch, typecheck, lint (0 errors, 44 pre-existing warnings), the Convex and platform suites (246 files, 4,703 tests, including the #402 site-menu tests) and `npm run build` passed.
