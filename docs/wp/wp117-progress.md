# WP117 · Resource library progress

The owner approved the interactive mockup and asked to build. The implementation starts from `origin/main` at `c1cbf326`. Original resource production at a recurring cadence is the next phase. This package includes enough first-party starter content to exercise the reading and browsing paths.

## Implementation

- The public hub uses the approved editorial layout with the shared site navigation and footer. The four collection URLs support local search and stage filtering. The initial catalogue is visible in rendered HTML.
- The eight cards open six first-party profiles and two canonical Weekend MVP articles. The profiles use public documentation and fictional examples. The Lovable profile cites the documentation by name and path under the existing outbound link rule.
- The sitemap lists the hub, collection pages and profiles. It uses the existing article URLs for the two guide cards. The repository owns the typed catalogue under `content/resources/`.
- The revised [plan](../plans/2026-11-30-resources-library-plan.md) records the separate private pilot for discovery, original writing, verification and maintenance. The work here was verified locally. Production release remains pending.

## Verification

- `npm ci --prefer-offline` installed the locked versions, including Next.js 16.4.6. `npm run typecheck`, `npm run lint` (44 warnings, zero errors), `npm run build`, `npm run check:server-traces`, and the resource catalogue regression test passed.
- The production audit passed at the high threshold with one moderate advisory and zero high or critical advisories. `git diff --check` passed.
- Local `next start` verification covered all 11 new routes, canonical metadata, the sitemap, both existing guide destinations and invalid route handling. Chrome smoke checks at widths of 320, 390, 768 and 1440 pixels covered search, stage filtering, empty-state reset and focus recovery, collection changes and opening a profile with the keyboard.
- The first `npm test` ran alongside the build and reported nine Convex failures, including five timeouts. The retry with two Vitest workers passed all 1,574 Convex tests and reached the Ideabrowser runtime guard. That guard scans ignored files and detected local newsletter skill copies. The guard passed on the tracked base. A detached worktree with the same implementation and test files passed the full `VITEST_MAX_WORKERS=2 npm test` run with 7,559 passing tests and six skips. The isolated worktree was removed after verification.
