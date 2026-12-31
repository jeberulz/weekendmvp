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
