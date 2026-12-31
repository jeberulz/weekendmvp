# WP124 · Progress

## 2026-12-31 · Setup

- Work Package on `codex/wp124-evergreen-live` from `origin/main` at `2bfc60c9`. The root checkout was clean. No extra worktree needed.
- The signed-out review found ended destinations, 5 December shown as upcoming after expiry, inconsistent FAQ and sharing dates, a covered mobile label and 68 px tablet buttons.
- Scope and acceptance are in [the stories](wp124-stories.md). Check typecheck, lint, tests, production build, responsive states and accessibility. Keep registration and checkout inactive between events.

## 2026-12-31 · S1

- Added a request-clock schedule over the existing free catalogue, workshop and time-limited announcement. The hub uses the exact registration boundaries of the detail page. Only the original webinar inherits its environment URLs.
- Synced the local install with the lockfile without changing dependency files. The targeted schedule, sessions and new hub suite passed all 28 tests.

## 2026-12-31 · S2

- Linked the opening, schedule, FAQ and final actions to the same available sessions. Added the existing founder photo, moved the catalogue-backed archive first, reused the HydroTrail screen sketches and explained the newsletter frequency and account requirement. Content remains in the landing editor.
- The 36 targeted tests, focused lint and an initial typecheck passed. Local Chrome checked the between-events page at 11 widths from 320 to 1440 px. No header overlap or button overflow. Keyboard focus reached links and FAQ controls and axe reported zero WCAG 2.1 A/AA violations. Moved the frequency notice above the buttons after the first mobile pass.

## 2026-12-31 · S3

- The webinar keeps the HydroTrail lesson and shows the replay status. The seven-day view and the archive link to Live and the Starter Kit. The workshop keeps ticket support, expires its follow-up date and removes the missing section links. Its structured offer reflects the sales opening, sold-out state or end of the workshop. The schedule buttons span both columns through 1023 px.
- Typecheck passed. Lint reported the existing 44 warnings and zero errors. All touched TypeScript files passed focused lint.
- The first full test run timed out in an engine CLI fixture. The rerun passed all 1,114 engine tests and all subsequent test suites through prompts. It then stopped at `check:ideabrowser-runtime`, which also scans the ignored local newsletter skill and its symlink. The same check passed on the tracked files exported with `git archive`. Left the private skill untouched. Ran the remaining platform and Live suites separately. All 3,147 platform and 43 Live tests passed. A final home and Live rerun passed with 365 home tests and six existing skips.
- The final production build and `git diff --check` passed. On loopback, signed-out Chrome verified the current page and simulated 30 October and 3 November 2026 with fixture registration and seat data. The webinar linked to the test registration and the workshop showed the expected early price. The archive, ended workshop, newsletter and Starter Kit opened successfully. Neither ended page had a missing fragment target.
- All three hub states fit at 11 widths from 320 to 1440 px. At 768 px the schedule buttons measured 630 px, previously 68 px. Both opening links were reachable with consent still on screen at 390 × 844 and six larger widths. Tested keyboard navigation and FAQ toggles. Axe found no WCAG 2.1 A/AA violations on the three hub states or on either ended detail page. This was a browser check without physical device or screen reader testing.
- Updated Project Strategy, the work package stories and these notes. No changes to credentials, email settings, checkout configuration, backend data or publication. No live registration, email or payment was submitted.
