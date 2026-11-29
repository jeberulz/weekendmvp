# WP114 Stories - Recraft thumbnail for editorial ideas

Branch: `marley/recraft-editorial-og-wp114`
Lane: Work Package
Registry: `docs/PROJECT_STRATEGY.md`
Definition of done: The Alternatives idea's listing card and detail page show a Recraft-composed OG thumbnail matching the legacy cards' branding, instead of the WP112 dynamic text card. The dynamic card remains only as the fallback for editorial ideas with no Recraft PNG. The generator can produce a card for any editorial slug from its Convex metadata. All required checks green; draft PR open for review.

## Background — the gap WP112 did not close

WP112 (PR #379, merged 2026-11-28) added a dynamic text OG card route (`app/ideas/[slug]/opengraph-image/route.tsx`, next/og ImageResponse, #050505 canvas + accent wash + wordmark + title) and wired it as the `art`/`ogImage` for live editorial ideas, which have no checked-in OG PNG and no manifest entry. It fixed the pink placeholder band, but Sir Rulz reported 2026-11-28 22:59 that the thumbnail "didn't match the branding or style we used for the other ideas — we used RECRAFT to generate thumbnail".

Root cause, verified in code: the legacy cards are Recraft v3 scenes composed onto the OG card. The pipeline is `IMAGES.md` + `lib/og/providers/recraft.mjs` (endpoint `https://external.api.recraft.ai/v1/images/generations`, model `recraftv3`, `RECRAFT_API_KEY` + `RECRAFT_STYLE_ID`) + `lib/og/style-blueprint.mjs` (STYLE_BLUEPRINT prompt) + `lib/og/compose.mjs` (sharp resizes the Recraft scene + Satori chrome: logo chip, accent dot, bottom tonal band, title, accent bar) + `scripts/generate-og-cards.mjs` (writes `public/image/og/idea/<slug>.png`, flips manifest `og.status` to "ready"). The WP112 route bypassed all of it — no Recraft scene, no illustration, no chrome — so it reads as a plain text card next to the illustrated legacy cards.

The Alternatives idea's og inputs were ready in its metadata (`og.subject` "Product Show: a focused tool that removes one manual task, shown in use, no people, no legible text", `og.accent` "mint"), but no Recraft PNG existed for it, and the generator (`lib/og/sources/ideas.mjs`) only reads `ideas/manifest.json`, which an editorial idea never enters.

## Stories

- [x] `WP114-S1` - Recraft-composed card for Alternatives, wired into listing + detail page
  - Scope: `public/image/og/idea/product-show-alternatives-place.png` (new binary), `lib/og/editorial-art.ts` (new), `lib/public/ideas.ts`, `app/ideas/[slug]/page.tsx`
  - Acceptance criteria:
    - A Recraft-composed 1200×630 PNG exists at `public/image/og/idea/product-show-alternatives-place.png`, generated from the seeded style (`RECRAFT_STYLE_ID` `c8009bde-f772-458a-9bfb-ddf5fa126fe6`) + STYLE_BLUEPRINT + the idea's og subject, composed with the idea template (mint accent, title "Alternatives to Google Products").
    - The composed card visually matches the legacy cards: flat illustration, WeekendMVP logo chip top-left, accent dot top-right, title in white over the bottom tonal band, accent bar at the bottom.
    - `toPublicIdea` returns the Recraft PNG as `art` for the live Alternatives editorial idea.
    - The detail page uses the Recraft PNG as `ogImage` for the released Alternatives editorial idea.
    - The WP112 dynamic text card remains only as the fallback: a live editorial idea with no Recraft PNG still gets `/ideas/<slug>/opengraph-image` as `art`/`ogImage`.
    - Legacy ideas are untouched (their art still comes from the manifest).
  - Verification:
    - Composed PNG is 1200×630; opened and compared against a legacy card (`adspark.png`) — same logo chip, accent dot, title treatment, accent bar, illustration style.
    - Tests proving `toPublicIdea` returns the Recraft art URL when the PNG exists and the dynamic card URL when it does not; `hasEditorialOgArt` unit tests.
  - Done 2026-11-28: styled Recraft scene generated with the seeded style ID (flat illustration of a camera-like device, orange/red/blue); composed via `lib/og/compose.mjs` (idea template, mint accent) to `public/image/og/idea/product-show-alternatives-place.png` (1200×630, 1,938,519 bytes). `lib/og/editorial-art.ts` adds `hasEditorialOgArt(slug, exists?)`, which checks the checked-in PNG on disk (injectable `exists` for tests). `toPublicIdea` and the detail page `resolveIdea` prefer the Recraft PNG for editorial ideas and fall back to the dynamic card. The WP112 route is untouched and remains the fallback.

- [x] `WP114-S2` - Generator can produce a card for any editorial slug
  - Scope: `lib/og/sources/ideas.mjs`, `scripts/generate-og-cards.mjs`
  - Acceptance criteria:
    - The generator accepts editorial (Convex) ideas that are not in `ideas/manifest.json`, via a JSON file of `{slug, title, subject, accent}` items.
    - `--slug` and `--surface` filters work on editorial items; `--dry-run` and `--force` behave the same.
    - The manifest status write is a safe no-op for an editorial slug (it is not in the manifest).
    - The exact command to run after a publish is documented (WP docs + generator usage comment), including where the og inputs come from and that `RECRAFT_API_KEY` / `RECRAFT_STYLE_ID` must be in `.env.local` (the generator reads them from env, not from the Muse connector).
  - Verification:
    - node:test tests for `editorialItem`, `listEditorialItems` (array file, defaults, rejection of a non-array file) and `parseArgs --editorial-file`.
  - Done 2026-11-28: `editorialItem` + `listEditorialItems` in `lib/og/sources/ideas.mjs`; `--editorial-file <path>` flag in `scripts/generate-og-cards.mjs` (merged into the item list before `--slug`/`--surface` filtering; a missing/unreadable file is a hard error). Usage comment documents the editorial flow and the env vars. `updateManifestStatus` already returns early when the slug is not in the manifest, so no change was needed there.

- [x] `WP114-S3` - Tests + verification
  - Scope: `tests/ideas/public-ideas.test.ts`, `tests/og/sources-ideas.test.mjs`, `tests/og/orchestrator.test.mjs`
  - Acceptance criteria:
    - `toPublicIdea` returns the Recraft PNG for Alternatives and the dynamic card URL for a live editorial slug with no PNG; removed/legacy behaviour unchanged.
    - `hasEditorialOgArt` is unit-tested (real PNG present/absent + injected existence check).
    - `tsc`, eslint, affected vitest + OG node tests, and `npm run build` are green.
  - Verification:
    - See `docs/wp/wp114-progress.md` Verification.

## Out of scope

- The WP112 dynamic text card route is NOT deleted — it is the fallback for editorial ideas with no Recraft PNG. Removing it would leave those ideas with no art at all.
- No change to the revision model, the panel, or the publish flow. The PNG is a static asset; it is not tied to a revision, so republishing v3 does not need a new PNG unless the og subject/accent change (then regenerate with `--force`).
- The Alternatives idea is NOT added to `ideas/manifest.json` — it stays editorial; only its OG asset is checked in.
- The "(simulated)" label on the Publish button, the editorial workspace UX pass, the 40+ ideas pipeline hold, the Product Hunt token — untouched.
- No live-browser verification against production: the thumbnail only exists after merge + deploy. The live check (open the Alternatives listing + detail page, confirm the Recraft card) is a post-merge step for Sir Rulz, listed below.

## Post-merge steps for Sir Rulz (after this PR merges and deploys)

1. The PNG ships with the PR (it is a checked-in file under `public/image/og/idea/`). After deploy, open the Alternatives listing card and detail page and confirm the Recraft illustration card (orange/red/blue camera device, WeekendMVP logo chip, mint accent bar) instead of the text card.
2. No env change is needed for this PR to work — the PNG is static. The env vars below matter only for generating cards for FUTURE editorial ideas.
3. For future editorial ideas, after publishing: read the idea's og inputs from the Convex publication metadata (`og.subject`, `og.accent`), write them to a JSON file, and run the generator (see `docs/wp/wp114-progress.md` "Future editorial ideas" for the exact command). The generator needs `RECRAFT_API_KEY` and `RECRAFT_STYLE_ID` (`c8009bde-f772-458a-9bfb-ddf5fa126fe6`) in `.env.local` (or process env). The Recraft API key is also available via the `custom.recraft` Muse connector helper (`~/workspace/custom-connectors/custom.recraft/bin/generate-recraft.py`), but the generator script itself reads the key from env, not from the connector.
4. Reminder: after this PR merges, main moves again — update `EDITORIAL_READER_COMMIT` in BOTH Vercel and Convex to the new merge SHA (read fresh from reader-health) before publishing v3, or the release worker refuses it as stale. (WP113 PR #381 is a separate open draft; if it merges first, the reader commit to use is ITS merge SHA, and this PR's branch will need a rebase.)
