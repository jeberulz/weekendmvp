# WP129 · Newsletter archive progress

## 2026-12-31 · Setup

- Clean root checkout, Work Package branch `codex/wp129-newsletter-archive` from `origin/main` at `12384ce7`. [Scope and checks](wp129-stories.md).
- The live index reported 15 sends through June 16. The Beehiiv publication reported 96 published posts, including email-only issues. The hosted public archive and a read-only API check both showed the December 29 issue first.
- The old list read a manually maintained Convex table or local MDX. Neither tracks Beehiiv publication. The existing signup destination and local MDX issue routes should remain usable.
- Run typecheck, lint, tests, build and a rendered check. Before edits, `check:ideabrowser-runtime` reported unrelated provider references in the ignored local newsletter skill and its symlink. Check the tracked tree separately.

## 2026-12-31 · S1

- Added one server-only Beehiiv metadata read under the Next.js hourly cache. It checks visibility, platform, audience, publication time, web targeting and the Weekend MVP post URL before returning six public summaries. The raw authenticated response stays out of the fetch cache.
- All four reader tests passed, including publication boundaries, duplicate posts and failure cases. Focused lint passed.
