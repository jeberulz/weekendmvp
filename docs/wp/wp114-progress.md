# WP114 Progress - Recraft thumbnail for editorial ideas

Branch: `marley/recraft-editorial-og-wp114`
Lane: Work Package
Status: Implemented and verified — draft PR open (see below). 10 files changed (9 text + 1 PNG binary). No `engine/pain/review/` records in the push. Do NOT merge, deploy, or create a preview deployment. Note: main moved during the work (PR #380, Codex WP104, merged — main is now `9e9a181`); the branch was created from current main in a worktree (`.worktrees/recraft-editorial-og`) so the WP113 working tree in the main checkout was not disturbed. WP113 is a separate open draft PR #381; this branch does NOT include it.

## 2026-11-28 - Scoping (coordinator)

- The first WP114 attempt stopped at the credential gate (no Recraft key anywhere checkable). The key was then connected via the `custom.recraft` connector (Secure Vault) and the style ID supplied by Sir Rulz: `c8009bde-f772-458a-9bfb-ddf5fa126fe6`.
- A styled Recraft scene was generated with the seeded style ID and saved to `/tmp/recraft-alternatives-styled.png` (1820×1024). An unstyled photographic desk scene (`/tmp/recraft-alternatives-raw.png`) was also generated but NOT used — the styled illustration is the brand match. No regeneration was done in this work (each generation costs ~$0.04; the styled image was already good).
- Root cause verified by reading the code: the legacy cards are Recraft v3 scenes composed via `lib/og/compose.mjs` (idea template: full-bleed scene, logo chip, accent dot, bottom tonal band, title, accent bar). The WP112 dynamic card route bypassed that pipeline entirely, so it reads as a plain text card.
- The Alternatives og inputs were ready in its metadata (`og.subject` "Product Show: a focused tool that removes one manual task, shown in use, no people, no legible text", `og.accent` "mint").
- Worktree: the main checkout held WP113's uncommitted changes (already pushed as PR #381 via push-files, which does not update the local git index). To avoid disturbing them, WP114 was built in a worktree `.worktrees/recraft-editorial-og` from `origin/main` (`9e9a181`), branch `marley/recraft-editorial-og-wp114`. The old empty WP114 branch (from `840faa8`, no commits) was deleted first after detaching the main checkout's HEAD.

## 2026-11-28 - Implementation

### WP114-S1 — Recraft-composed card for Alternatives, wired in (done)
- Composed the styled scene with `lib/og/compose.mjs` (idea template, title "Alternatives to Google Products", accent "mint") into `public/image/og/idea/product-show-alternatives-place.png` (1200×630, 1,938,519 bytes). Verified visually against a legacy card (`adspark.png`): same flat-illustration style, WeekendMVP logo chip top-left, accent dot top-right, white title over the bottom tonal band, accent bar at the bottom. The Alternatives card is an orange/red/blue camera-like device illustration with a mint accent bar.
- New `lib/og/editorial-art.ts`: `hasEditorialOgArt(slug, exists = fs.existsSync)` checks whether a Recraft PNG is checked into `public/image/og/idea/<slug>.png` (injectable `exists` for tests). Server-only module (filesystem read); imported by the server-side listing mapper and the detail page, never by client code.
- `lib/public/ideas.ts` `toPublicIdea`: a live editorial idea with a Recraft PNG gets `art: ogArtPath(slug)`; without a PNG it falls back to `/ideas/<slug>/opengraph-image` (WP112 dynamic card). Legacy ideas unchanged.
- `app/ideas/[slug]/page.tsx` `resolveIdea` (released editorial branch): `ogImage` is the Recraft PNG when one exists, else the dynamic card. The WP112 route is untouched and remains the fallback.
- The detail page already had an `fs.access` pattern for legacy OG PNGs (`ideaOgImage`); the editorial check reuses the same ground truth (the file on disk) via the shared helper.

### WP114-S2 — Generator can produce a card for any editorial slug (done)
- `lib/og/sources/ideas.mjs`: new `editorialItem({slug, title, subject, accent})` (same shape as manifest items; `outputPath` `image/og/idea/<slug>.png`, `surface` "idea", accent defaults to lime, subject defaults to title) and `listEditorialItems({filePath})` (reads a JSON array of `{slug, title, subject, accent}`; rejects a non-array file).
- `scripts/generate-og-cards.mjs`: new `--editorial-file <path>` flag (in `parseArgs`); `main()` merges editorial items into the list before `--slug`/`--surface` filtering. A missing/unreadable editorial file is a hard error (it is an explicit operator request, not a missing manifest). `updateManifestStatus` needed no change — it already returns early when the slug is not in the manifest.
- Usage comment documents the editorial flow and the env vars (`RECRAFT_API_KEY`, `RECRAFT_STYLE_ID`).
- Verified end to end with `--dry-run`: `--editorial-file /tmp/editorial-og-test.json --slug product-show-alternatives-place` resolves the item, logs the subject and the output path `image/og/idea/product-show-alternatives-place.png`, and SKIPs (PNG exists) without `--force`; with `--force --dry-run` it logs `DRY idea/product-show-alternatives-place` with the correct subject.

### WP114-S3 — Tests + verification (done)
- `tests/ideas/public-ideas.test.ts`: Alternatives (live editorial, PNG present) now expects `art` = `/image/og/idea/product-show-alternatives-place.png` (was the dynamic card URL under WP112); a live editorial slug with no PNG expects the dynamic card URL (fallback); removed/legacy behaviour unchanged. New `hasEditorialOgArt` describe block (real PNG present/absent + injected existence check).
- `tests/og/sources-ideas.test.mjs`: `editorialItem` shape + defaults, `listEditorialItems` array file + rejection of a non-array file.
- `tests/og/orchestrator.test.mjs`: `parseArgs` handles `--editorial-file`.

## Future editorial ideas — the exact command

After publishing an editorial idea:
1. Read its og inputs from the Convex publication metadata (`og.subject`, `og.accent`) and its title.
2. Write a JSON file, e.g. `/tmp/editorial-og.json`:
   `[{"slug":"<slug>","title":"<title>","subject":"<og.subject>","accent":"<og.accent>"}]`
3. Set the keys in `.env.local` (the generator reads them from env, NOT from the Muse connector):
   `RECRAFT_API_KEY=<key from the Recraft dashboard>`
   `RECRAFT_STYLE_ID=c8009bde-f772-458a-9bfb-ddf5fa126fe6`
   (The API key is also available via the `custom.recraft` Muse connector helper `~/workspace/custom-connectors/custom.recraft/bin/generate-recraft.py`, which generates the raw scene; the scene still needs composing via `lib/og/compose.mjs` or the generator.)
4. Run: `node scripts/generate-og-cards.mjs --editorial-file /tmp/editorial-og.json --slug <slug>`
   Add `--force` to regenerate an existing card. The PNG lands at `public/image/og/idea/<slug>.png`; commit it in the same PR as the wiring (the listing/detail page pick it up automatically via `hasEditorialOgArt` — no code change needed for a new slug).
5. If the og subject/accent change on a later revision, regenerate with `--force` so the card matches.

## Stories

- [x] WP114-S1 - Recraft-composed card for Alternatives, wired into listing + detail page
- [x] WP114-S2 - Generator can produce a card for any editorial slug
- [x] WP114-S3 - Tests + verification

## Verification

- `npx tsc --noEmit`: 0 errors.
- eslint on the 8 changed source/test files: clean (exit 0).
- Tests (all green): vitest `tests/ideas/public-ideas.test.ts` 8 passed; vitest `tests/ideas/` 24 passed (4 files); OG node tests (`npm run test:og`) 96 passed, 0 failed.
- Editorial suite (`npm run test:editorial`): 341 passed / 1 failed in the first run, and 2 timeout failures in a second run. All failures are the known CPU-contention timeout flakes, zero assertion failures: `tests/editorial/private-engine-cli.test.ts` ("deep-audits ignored private files with a standalone manifest row", ~6s timeout) and `tests/editorial/runtime/actions.test.ts` ("untrusted input is validated before it reaches the repository", ~10s timeout). Both files pass alone (11/11). Neither touches OG art, `toPublicIdea`, or the detail page.
- `npm run build`: GREEN — "Compiled successfully in 3.1min", "Generating static pages (506/506)", exit 0.
- Build-environment note (worth recording): the first two builds in the worktree FAILED with 97 Turbopack errors ("Can't resolve '@vercel/turbopack-next/internal/font/google/font'"). A pristine build (all WP114 changes stashed) failed identically, proving it was pre-existing and not caused by this work. The cause was a stale `.next` cache in the worktree (left by the failed builds); `rm -rf .next` fixed it and the build went green. The earlier failure with the symlinked `node_modules` (Turbopack "workspace root" error) was fixed by replacing the symlink with a hard-link copy (`cp -al`) of the main checkout's `node_modules` (deps identical between `840faa8` and `9e9a181`, verified by an empty `git diff` of `package.json`/`package-lock.json`).
- Composed PNG: `public/image/og/idea/product-show-alternatives-place.png`, 1200×630, 1,938,519 bytes, opened and compared against `adspark.png` — same logo chip, accent dot, title treatment, accent bar, illustration style.
- Live-browser verification: NOT done and NOT claimable — the thumbnail only exists after merge + deploy. The live check (open the Alternatives listing + detail page, confirm the Recraft card) is a post-merge step for Sir Rulz — see `docs/wp/wp114-stories.md` "Post-merge steps".
