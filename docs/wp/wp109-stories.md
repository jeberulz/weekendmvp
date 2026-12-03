# WP109 Stories - Lead-gen analytics events

Branch: `marley/lead-gen-events`
Lane: Work Package
Registry: `docs/PROJECT_STRATEGY.md`
Definition of done: the three missing lead-gen events fire on their success paths only (never on returning sign-ins, failures, or cancels), each covered by tests asserting fire-on-success and no-fire on the negative paths; targeted vitest, `tsc --noEmit` and `eslint` on changed files all pass; draft PR open for Sir Rulz to merge.

## Stories

 - [x] `WP109-S1` - Platform account sign-up event (`sign_up`)
  - Scope: `convex/currentUser.ts`, `lib/track.ts`, `components/auth/AuthCard.tsx`, `components/platform/SignupTracker.tsx` (new), `app/dashboard/layout.tsx`, `convex/authUser.test.ts`, `tests/platform/signup-tracker.test.tsx` (new)
  - Acceptance criteria:
    - `sign_up` fires once when a NEW WeekendMVP account is created (Google or email magic link), with `method` (`google` | `email`) when known.
    - It never fires for returning sign-ins: the tracker only fires when the account was verified within the last hour (`emailVerificationTime`, not `_creationTime` — the email flow creates an issuance placeholder row at link-request time, so creation time predates verification).
    - It fires at most once per account per browser (the existing `trackWorkspaceEventOnce` scope key), and never before analytics consent (no `gtag` = no send, no mark burned).
    - `requireCurrent` returns the caller's own `verifiedAt` only; no other user data is exposed.
  - Verification:
    - `npx vitest run tests/platform/signup-tracker.test.tsx convex/authUser.test.ts`
    - `npx tsc --noEmit`, `npx eslint` on changed files

 - [x] `WP109-S2` - Newsletter opt-in completed event (`newsletter_opt_in`)
  - Scope: `app/dashboard/newsletter-opt-in/page.tsx`, `tests/platform/newsletter-opt-in.test.tsx` (new)
  - Acceptance criteria:
    - `newsletter_opt_in` fires after `optInAtSignup` succeeds, once per page mount.
    - It does not fire when the mutation fails, when the user clicks Skip, or while the choice screen is showing.
  - Verification:
    - `npx vitest run tests/platform/newsletter-opt-in.test.tsx`
    - `npx tsc --noEmit`, `npx eslint` on changed files

 - [x] `WP109-S3` - Idea request submitted event (`idea_request_submitted`)
  - Scope: `components/idea-requests/IdeaRequestPanel.tsx`, `tests/ideas/idea-request-events.test.tsx` (new)
  - Acceptance criteria:
    - `idea_request_submitted` fires on a successful `submitRequest` (including the deduped case, with `deduped: true` in props), from both the full page and the floating widget (same panel).
    - It does not fire on validation errors or on mutation failure.
  - Verification:
    - `npx vitest run tests/ideas/idea-request-events.test.tsx`
    - `npx tsc --noEmit`, `npx eslint` on changed files

## Out Of Scope

- Marking the GA4 key events in the Analytics dashboard (separate, done in GA once this merges — covers `sign_up`, `newsletter_opt_in`, `idea_request_submitted` plus the existing `signup_form_success`, `dare_seat_saved`, `purchase`).
- Any server-side tracking or schema change (no new tables/fields; `verifiedAt` is derived from the existing `emailVerificationTime`).
- Changing the email hold (`existing_only`) or the opt-in model.
- Surfacing sync-row state in /admin (separate follow-up from the Lewis audit).

## Notes

- Event names follow the existing convention (`signup_form_success`, `dare_seat_saved`, `purchase`): snake_case, no `generate_lead` rename.
- `sign_up` maps to Meta Pixel `CompleteRegistration` and `newsletter_opt_in` to `Lead` in `lib/track.ts`, matching the existing map (`signup_form_success` → `CompleteRegistration`, `signup_form_submitted` → `Lead`). `idea_request_submitted` stays unmapped and falls through to `trackCustom`.
- Known limitation: the `method` prop for `sign_up` is best-effort — it is stashed in localStorage by AuthCard in signup mode, so a magic link completed on another device fires the event without `method`. Cross-device double-fire is possible in principle (once-per-browser scope key) but the 1-hour freshness window makes it rare.
- Promote unknown product decisions to `docs/wp/RULINGS.md`.

## December follow-up on `cursor/signup-attribution`

- [x] Capture the first consented visit and its campaign parameters on the browser, and clear that record on withdrawal.
- [x] Claim each fresh account once in a Convex mutation. Use the two-hour window from user creation, scrub the fields on deletion, and update the data map.
- [x] Send the winning signup's landing path and campaign source to GA4. Cover authenticated return destinations and verify consent, account age, repeat visits and the Meta event payload.
- [x] Claim as soon as Convex auth and analytics consent are available. Hold the winning GA4 event until analytics is ready and recheck consent before dispatch.
- [x] Store external referrer origins, derive search source from recognized search hosts, and apply the same landing-path exclusions in the browser and Convex. Verify closed-account refusal and the exact two-hour claim boundary.
