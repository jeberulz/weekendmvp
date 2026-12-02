# WP118 Progress - Profile avatar

Append-only progress log. Do not rely on chat history for project state.

## 2026-12-01 - Setup

- Branch/worktree: `codex/wp118-profile-avatar` in the root checkout, from `main` at `ea061178`. An unrelated, uncommitted change to `app/layout.tsx` was already in the working tree; it is not part of this package and was left alone.
- Assignment: the owner asked, with a screenshot of mobile Settings, for a signed-in profile avatar: upload a picture or sync the Google (Gmail) profile picture, then delete, update or replace it with a blank placeholder.
- File boundaries: see `wp118-stories.md`. One additive Convex table (`profile_avatars`); no change to the Convex Auth `users` table or to sign-in.
- Required checks: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.
- Initial risks: a Google sign-in rewrites `users.image` each time, so the choice has to live outside it. A client-chosen storage id could expose another feature's file. Account deletion (WP96) must remove the photo.

## 2026-12-01 - WP118-S1

- Actions taken: added `profile_avatars` (`userId`, `source`, optional `storageId`, `updatedAt`, `by_userId`). `convex/account/avatar.ts` exposes `current` (query), `chooseGoogle` and `removePhoto` (mutations) and `upload` (action), with internal `startUpload` (session check and hourly limit) and `commitUpload`. Shared rules live in `lib/account/avatar.ts`. Added the WP96 owner drain, which deletes the row and its file. `convex/_generated/api.d.ts` was updated by hand to the codegen shape, so no command ran against a deployment.
- Decisions made: recorded in `RULINGS.md` (2026-12-01, for owner review). The upload goes through an action that stores the bytes and binds the file in the same server flow, so the client never names a storage id. The type comes from the bytes (JPEG, PNG, WebP), never the client; SVG is refused. A dedicated limiter (`avatarUpload`, 20 an hour) leaves the AI feature switches out of it. A source change deletes the earlier upload.
- Checks run: `npx vitest run convex/account` (32 tests). The deletion test now seeds an avatar for both founders and checks that only the deleted founder's row and file go.
- Result: pass.

## 2026-12-01 - WP118-S2

- Actions taken: `SettingsAvatar` sits at the top of the Settings Account card, with a polite status region and an alert for refusals. It has its own error boundary, so email and Sign out still render if the photo read fails. `CurrentAvatar` replaces the placeholder icon in the desktop sidebar account button and the mobile Account tab, falling back to that icon while loading, on error, or when a photo fails to load. `lib/account/avatar-resize.ts` crops the picked image in the browser to a centred square of at most 512 px and re-encodes it as JPEG.
- Decisions made: the file picker accepts any image the browser can decode (including HEIC in Safari), because the output is always JPEG. The public idea-page member menu keeps its icon; it mounts no Convex client.
- Checks run: `tests/platform/profile-avatar.test.tsx` (7 tests, including axe with no violations). I bundled the resize module and ran it in headless Chrome. A 4032 x 3024 PNG and a 900 x 1600 WebP came out as centred 512 x 512 JPEGs of about 7 KB. A 300 x 200 image became 200 x 200, so images are not upscaled. Unreadable bytes and a 21 MB file were refused with their reasons. Static renders of the four states, using the built CSS, were screenshotted at 390 px: there was no horizontal overflow, the buttons wrapped, and the targets were 44 px.
- Accessibility: the repository has no `a11y-check` skill, so the review was manual. Controls are native buttons with 44 px targets and visible focus. The file input is hidden and opened from a labelled button that describes the crop. Pictures are decorative where nearby text names the state. The status region is always mounted, and errors use `role="alert"`. After a change, focus returns to the upload button once saving ends. The text tokens meet AA on the card colour.
- Gotchas: `convex-test` does not record a stored file's content type, so the test reads the stored blob's type instead. Headless Chrome enforces a minimum window width, so a 390 px screenshot needs a fixed-width wrapper.
- Docs: `CLAUDE.md` key paths, `docs/PROJECT_STRATEGY.md`, `docs/wp/RULINGS.md`, `docs/wp/wp96-data-map.md`.
- Not verified: a signed-in end-to-end run against a live Convex backend. That needs a backend with these functions deployed, and this session did not deploy one. The production Vercel build deploys Convex before Next, so the frontend never meets a backend without these functions.
- Next: owner review of the defaults in `RULINGS.md`; commit and PR when asked.

## 2026-12-02 - Package gate

- `npm run typecheck` passed. `npm run lint` showed 0 errors and the same 44 warnings as `main`. `git diff --check` passed.
- `VITEST_MAX_WORKERS=2 npm test` exited 0. That covers 1,585 Convex tests and 3,087 platform tests (5 skipped in another suite), plus the Ideabrowser guards.
- `npm run build` exited 0, and `/dashboard/settings` stays dynamic.
