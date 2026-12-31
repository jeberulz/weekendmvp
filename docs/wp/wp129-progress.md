# WP129 · Newsletter archive progress

## 2026-12-31 · Setup

- Clean root checkout, Work Package branch `codex/wp129-newsletter-archive` from `origin/main` at `12384ce7`. [Scope and checks](wp129-stories.md).
- The live index reported 15 sends through June 16. The Beehiiv publication reported 96 published posts, including email-only issues. The hosted public archive and a read-only API check both showed the December 29 issue first.
- The old list read a manually maintained Convex table or local MDX. Neither tracks Beehiiv publication. The existing signup destination and local MDX issue routes should remain usable.
- Run typecheck, lint, tests, build and a rendered check. Before edits, `check:ideabrowser-runtime` reported unrelated provider references in the ignored local newsletter skill and its symlink. Check the tracked tree separately.

## 2026-12-31 · S1

- Added one server-only Beehiiv metadata read under the Next.js hourly cache. It checks visibility, platform, audience, publication time, web targeting and the Weekend MVP post URL before returning six public summaries. The raw authenticated response stays out of the fetch cache.
- All four reader tests passed, including publication boundaries, duplicate posts and failure cases. Focused lint passed.

## 2026-12-31 · S2

- Replaced the stale list, send count and AM/PM claims. Each row and its structured data point to the same Beehiiv post. The signup form, canonical page and old MDX permalinks remain on Weekend MVP. The MDX helper no longer prompts for a Convex write. Explicit legacy seeding remains available for separate maintenance.
- Vercel lists both existing server settings, `BEEHIIV_API_KEY` and `BEEHIIV_PUBLICATION_ID`, for production and preview. Checked names and targets only. The local key could list posts. The deployed key needs the same read access. No new secrets, webhooks, Convex jobs or Vercel cron jobs.
- For future issues, publish a free, ungated web edition visible to the full publication in [Beehiiv](https://weekendmvp.beehiiv.com/archive). Email-only, hidden, restricted and future issues stay off the site. The [posts API](https://developers.beehiiv.com/api-reference/posts/index) query checks the latest 25 confirmed records, so a large queue of excluded sends can leave fewer than six links. The full archive link always appears. API failure or missing settings leave just that link in the section until a successful refresh.
- The production build generated 543 pages. The newsletter was static with a one-hour revalidation interval. Requests with and without campaign parameters hit the cache and showed the first six hosted issues in order, through December 29. The June 16 PM permalink still returned 200. All three server trace checks passed.
- In a disposable copy of the production build, aged the route cache and supplied a synthetic post, a 503, then recovery. Each first request served the previous page and triggered a background refresh. Each cycle made one provider request. Five further requests per cycle hit cache. No future post appeared. The form and archive link survived every state.
- Local Chrome checked 320, 390, 768, 1024 and 1440 px with and without the consent banner. No horizontal overflow or client calls to the Beehiiv API. Keyboard focus reached the archive and first issue. Axe found no WCAG 2.1 A/AA violations at 390 or 1440 px. No live signup, send or production deployment.
- Typecheck, lint (43 existing warnings, zero errors), production build and diff checks passed. All eight focused tests passed. Full `npm test` passed in a temporary gate worktree with an identical staged tree, 7,790 passes and seven skips. Removed the gate worktree afterward. The ignored local newsletter instructions remain unchanged.
- Updated the registry, stories and these operating notes. After deployment, compare the first visible issue with the public archive and verify that the production Beehiiv credentials allow post reads.
