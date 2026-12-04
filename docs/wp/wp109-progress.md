# WP109 Progress - Lead-gen analytics events

Append-only progress log. Do not rely on chat history for project state.

## 2026-11-28 - Setup

- Branch/worktree: `marley/lead-gen-events` in `~/workspace/weekendmvp-pain-engine/.worktrees/lead-gen-events`, from origin/main e38c566 (verified against `git ls-remote origin main`).
- Assignment: build the three missing lead-gen analytics events (`sign_up`, `newsletter_opt_in`, `idea_request_submitted`) as a draft PR. Sir Rulz merges.
- File boundaries: `convex/currentUser.ts`, `convex/authUser.test.ts`, `lib/track.ts`, `components/auth/AuthCard.tsx`, `components/platform/SignupTracker.tsx` (new), `app/dashboard/layout.tsx`, `app/dashboard/newsletter-opt-in/page.tsx`, `components/idea-requests/IdeaRequestPanel.tsx`, `tests/platform/signup-tracker.test.tsx` (new), `tests/platform/newsletter-opt-in.test.tsx` (new), `tests/ideas/idea-request-events.test.tsx` (new), `tests/platform/wp95-track.test.ts`, plus these two WP109 docs.
- Required checks: targeted vitest files, `npx tsc --noEmit`, `npx eslint` on changed files.
- Initial risks:
  - AuthCard cannot tell a new account from a returning sign-in (both just call `signIn`); firing there would over-count. Resolved by design: the tracker fires from the dashboard layout using the server-derived `emailVerificationTime` freshness check, not from AuthCard.
  - Email flow creates an issuance placeholder user row at link-request time, so `_creationTime` predates verification — `emailVerificationTime` is the correct freshness anchor.

## 2026-11-28 - Implementation

- Actions taken:
  - S1: `requireCurrent` returns the caller's own `verifiedAt`; new `SignupTracker` (dashboard layout, `WhenConvexReady` + `QuietErrorBoundary`) fires `sign_up` via the existing `trackWorkspaceEventOnce` when verified within the last hour; AuthCard stashes the method (`google` | `email`) in localStorage in signup mode only; `sign_up` added to the `WorkspaceEvent` union + allowlist and to the Meta map as `CompleteRegistration`.
  - S2: opt-in page fires `newsletter_opt_in` after `optInAtSignup` succeeds, guarded by a per-mount ref (the mutation is idempotent, so a repeat visit could record again).
  - S3: `IdeaRequestPanel` fires `idea_request_submitted` with `{ deduped }` on successful submit (covers the full page and the floating widget — same panel).
  - `newsletter_opt_in` maps to Meta `Lead`; `idea_request_submitted` stays unmapped (falls through to `trackCustom`).
- Decisions made:
  - `emailVerificationTime` (not `_creationTime`) as the freshness anchor; 1-hour window; once per account per browser via the existing scope key.
  - Method is best-effort via localStorage (cross-device magic-link completion fires without it); noted as a limitation in the stories doc.
  - The `wp95-track.test.ts` allowlist-vocabulary test needed "method" added (closed enum, not free text).
- Checks run:
  - `npx vitest run tests/platform/signup-tracker.test.tsx tests/platform/newsletter-opt-in.test.tsx tests/ideas/idea-request-events.test.tsx tests/platform/wp95-track.test.ts convex/authUser.test.ts` — 62/62 pass.
  - Related files also run green: `tests/auth/idea-requests-gate.test.ts`, `tests/auth/ideas-account-gate.test.ts`, `tests/auth/auth-platform-provider.test.ts`, `tests/platform/wp74-cta-flag-off/on.test.tsx`, `tests/platform/wp54-retired-draft-views.test.tsx`.
  - `npx tsc --noEmit` — 0 errors. `npx eslint` on changed files — 0 errors.
  - One test failure found and fixed during the run: the opt-in failure test exposed an unstable `useRouter` mock (a fresh object per render re-triggered the page effect and double-invoked the mutation); fixed by hoisting a stable router object in the test.
- Result: all three stories done; draft PR to open.
- Gotchas:
  - The dashboard layout is a server component — the tracker goes in via `<WhenConvexReady>` exactly like `PreviewClaimRunner` in `DashboardPage`.
  - The opt-in page effect depends on `router`, so a test mock must return a stable router object.
- Next: open the draft PR (snapshot-push; plain `git push` has no credential in this VM).

## 2026-11-28 - Draft PR open

- Rebased onto main cf3d825 (PR #372 merged mid-task; it did not touch these files); targeted tests re-run green after the rebase.
- Pushed via the GitHub connector snapshot-push (branch `marley/lead-gen-events` created from current main; head verified cf3d825; new-file absence confirmed on main). Sync record saved next to the worktree.
- Draft PR: https://github.com/jeberulz/weekendmvp/pull/374 — open, draft, 14 files, +532/−3, 1 commit (92d389f). Awaiting Sir Rulz's merge.
- Remaining after merge (not code): mark `sign_up`, `newsletter_opt_in` and `idea_request_submitted` as key events in GA4, alongside the existing `signup_form_success`, `dare_seat_saved` and `purchase`.

## 2026-12-03 — Signup attribution follow-up

Work Package on `cursor/signup-attribution`. The December brief supersedes S1's verification-time rule. Google and email redemption both refresh verification on returning sign-ins. The new mutation uses row creation time plus an atomic, write-once marker. The auth flow and redirect destinations are outside this change.

First-touch capture runs independently of Convex. The signup tracker covers the main dashboard, admitted wizard, launch workspace and ready private landing preview. Direct catalogue, idea, request and Build-Along returns lack an authenticated client provider. The operator area excludes analytics. An email placeholder older than the two-hour window is missed, and another browser cannot claim an account already marked.

Verification on the draft passed typecheck, lint (44 existing warnings) and all 39 focused tests. The requested Convex/platform/home/auth run passed 5,260 tests and skipped five. The same 22 subprocess cases failed as in the supplied baseline; a standalone Node spawn probe returned `EPERM`. The users row in the WP96 data map documents the fields and closure treatment.

The separate full `npm test` wrapper stopped in three Open Graph test files. The default production build stalled at compilation and was interrupted. A webpack retry failed reading TypeScript subprocess output in the sandbox. Production build verification is open.

## 2026-12-03 — PR #406 review follow-up

Work Package on `cursor/signup-attribution`. Start the consented, authenticated claim before GA readiness. Store only the referrer origin, restrict search host matching and share the landing-path exclusions between capture and the Convex sanitizer.

Both TypeScript checks passed. Lint reported 44 existing warnings and zero errors. All 72 focused tests passed. The four named Vitest suites passed 5,293 tests and skipped five, with the same 22 subprocess failures as the supplied baseline. The sandbox returned `EPERM` when spawning Node.

The literal Vitest command with a trailing `.` also picked up repository-wide suites. It reported failures outside the four named suites and was stopped after output stalled. The `npm test` wrapper hit the same three Open Graph failures as the earlier run. The Turbopack build timed out at compilation, and the webpack retry hit the earlier TypeScript `--showConfig` subprocess error.
