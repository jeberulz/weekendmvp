# WP120 Stories - Member notifications inbox

Branch: `codex/wp120-notifications-inbox` (worktree `.worktrees/wp119-notifications`, from `origin/main` at `ea061178`, rebased onto `e20feb1b`)
Lane: Work Package (additive schema tables, member UI, owner-only admin writes)
Registry: `docs/PROJECT_STRATEGY.md`
Definition of done: a signed-in member sees a bell in the workspace header with an unread count, opens an "Updates" panel with the newest unread items, and reads everything on an inbox page with Unread and All views and "Mark all as read". The owner writes, previews, publishes and withdraws broadcasts from `/admin/notifications`. Account deletion removes the member's inbox rows. Standard checks pass.

## Stories

- [x] `WP120-S1` - Inbox store and member functions
  - Scope: `convex/notifications/tables.ts`, `convex/notifications/inbox.ts`, `convex/notifications/model.ts`, `convex/schema.ts` (one import, one spread), `convex/account/purge.ts` (one drain), `lib/notifications/contracts.ts`, `convex/notifications/inbox.test.ts`.
  - Acceptance criteria:
    - `inbox_messages` holds broadcasts (`audience: "everyone"`) and personal messages (`audience: "member"` plus `recipientId`). Each has a category (`announcement`, `update`, `whats_new`, `account`), a plain-text title and body, an optional internal or `https` link, a status and a publish time.
    - `api.notifications.inbox.summary` returns the caller's unread count (exact to 99, then capped) and up to five newest unread items. `api.notifications.inbox.list` returns the Unread or All view, newest first, bounded at 200 items. Identity comes from the session only.
    - A member never sees drafts, withdrawn broadcasts or another member's personal messages.
    - Broadcasts published before the account existed show in All as read, never as unread.
    - `markRead` marks one visible item read and is idempotent. `markAllRead` moves the caller's read watermark to now and clears older per-item rows. Neither writes for another account.
    - `internal.notifications.inbox.deliverToMember` posts a personal message for future system events. No client can call it.
    - Account deletion drains the member's read rows, watermark and personal messages.
  - Verification:
    - `npx vitest run convex/notifications convex/account`

- [x] `WP120-S2` - Owner broadcast console
  - Scope: `convex/notifications/admin.ts`, `convex/notifications/admin.test.ts`, `lib/notifications/admin-server.ts`, `app/admin/notifications/**`, `components/admin/notifications/*`, `app/admin/navigation.tsx`.
  - Acceptance criteria:
    - Every admin query and mutation starts with `requireSuperAdmin`; mutations also enforce the session expiry. The page resolves the backend on the server, so the `/admin/*` middleware gate is never the only check.
    - The owner can save a draft, edit it, preview it as members will see it, publish it to every member behind an explicit confirm, withdraw a published broadcast, and delete a draft.
    - Publish and withdraw write `audit_events` rows. Input is validated by the shared contract on both sides.
    - The list shows the newest 50 broadcasts with status and publish time.
  - Verification:
    - `npx vitest run convex/notifications`

- [x] `WP120-S3` - Bell, Updates panel and inbox page
  - Scope: `components/platform/notifications/*`, `components/platform/shell/WorkspaceShell.tsx` (header slot), `app/dashboard/notifications/page.tsx`, `lib/notifications/format.ts`.
  - Acceptance criteria:
    - The header bell shows on desktop and phone. Its accessible name includes the unread count; the visual badge reads "99+" past the cap. While loading, on error or signed out it shows the plain bell, never a broken state.
    - The Updates panel lists up to five newest unread items with title, short body and date. Choosing one marks it read and follows its link, or opens the inbox. An empty panel says the member is caught up. The footer links to the inbox with the unread count.
    - `/dashboard/notifications` has Unread and All views (`?view=all`), month group headings, an unread dot with a text equivalent, per-item "Mark as read", and "Mark all as read". It is `noindex` through the dashboard layout.
    - WCAG 2.1 AA: 44 px targets, visible focus, the panel is a labelled non-modal popover reachable by keyboard and closed by Escape, status changes are announced politely, color is never the only cue.
  - Verification:
    - `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`

## Out Of Scope

- Email or push delivery of broadcasts. The inbox is in-product only.
- Scheduled publishing. Publish is immediate; queries never read the clock.
- Wiring existing system events (builds, plans, billing) to `deliverToMember`. Each producer is its own follow-up.
- Audience targeting beyond "every member" (plans, cohorts).
- The public idea-page member menu (`components/ideas/IdeaAccountMenu.tsx`) mounts no Convex client, so it shows no bell.
- Rich text or Markdown in bodies. Bodies are plain text with line breaks.

## Notes

- `convex/schema.ts` is also touched by WP118 (profile avatar, merged as #401). This package keeps its schema change to one import and one spread so the two merge cleanly; merge them one at a time per the one-writer guardrail.
- This package was opened as WP119. The member site menu (#402) merged first under that number, so this one is WP120. The worktree folder keeps its first name.
- Product defaults chosen in this package are recorded in `docs/wp/RULINGS.md` for owner review.
