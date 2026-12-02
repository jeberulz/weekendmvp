# WP118 Stories - Profile avatar

Branch: `codex/wp118-profile-avatar`
Lane: Work Package (additive schema table, file storage, account UI)
Registry: `docs/PROJECT_STRATEGY.md`
Definition of done: a signed-in member can upload a photo, use their Google photo, replace either, or go back to a blank placeholder from Settings. The chosen avatar shows in the workspace account controls. Account deletion removes it. Standard checks pass.

## Stories

- [x] `WP118-S1` - Avatar store and functions
  - Scope: `convex/schema.ts` (new `profile_avatars` table), `convex/account/avatar.ts`, `lib/account/avatar.ts`, `convex/account/purge.ts`, `convex/account/avatar.test.ts`, `convex/account/deletion.test.ts`.
  - Acceptance criteria:
    - `api.account.avatar.current` returns the caller's source (`upload`, `google` or `none`), a display URL, and whether a Google photo is on file. Identity comes from the session only.
    - With no choice saved, a Google account shows its Google photo; any other account shows the placeholder.
    - `api.account.avatar.upload` accepts JPEG, PNG or WebP bytes up to 512 KiB, sniffed from the bytes (never a client-supplied type), stores the file, and binds it to the caller. Twenty uploads an hour per account.
    - `useGoogle` and `remove` switch the source. Any earlier uploaded file is deleted whenever the source changes, so at most one file exists per account.
    - A Google sign-in refreshes `users.image` but never overrides a saved choice.
    - Account deletion drains the row and its file.
  - Verification:
    - `npx vitest run convex/account`

- [x] `WP118-S2` - Settings and workspace avatar
  - Scope: `components/platform/account/*`, `components/platform/settings/SettingsAvatar.tsx`, `components/platform/settings/SettingsAccount.tsx`, `app/dashboard/settings/page.tsx`, `components/platform/shell/AccountMenu.tsx`, `components/platform/shell/WorkspaceShell.tsx`, `lib/account/avatar-resize.ts`.
  - Acceptance criteria:
    - The Settings Account card shows the avatar with Upload photo / Replace photo, Use Google photo (when a Google photo is on file and not in use) and Remove photo.
    - The browser crops the picked image to a centred 512 px square JPEG before upload, which drops camera metadata.
    - Progress, success and errors are announced through a polite status region; errors use `role="alert"`.
    - The desktop sidebar account button and the mobile Account tab show the avatar, falling back to the existing placeholder icon while loading, on error or when none is set.
    - WCAG 2.1 AA: 44 px targets, visible focus, the file input is reachable through a labelled button, images that repeat nearby text are decorative.
  - Verification:
    - `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`

## Out Of Scope

- The public idea-page member menu (`components/ideas/IdeaAccountMenu.tsx`) mounts no Convex client, so it keeps its icon.
- Copying the Google photo into Convex storage. The Google URL from the last Google sign-in is shown directly.
- Fetching a Google photo for email-link accounts. Accounts are never linked across providers, so only Google sign-ins have one.
- Editable display name or email.

## Notes

- Product defaults chosen in this package are recorded in `docs/wp/RULINGS.md` for owner review.
