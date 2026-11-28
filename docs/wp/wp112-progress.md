# WP112 Progress - Scores, thumbnail, category, draft language and public preview for engine ideas

Branch: `marley/editorial-gaps-wp112`
Lane: Work Package
Status: Implemented and verified — draft PR #379 open (https://github.com/jeberulz/weekendmvp/pull/379), commit `c2e7154`. 20 files changed (+976/−68). No `engine/pain/review/` records in the push. Do NOT merge, deploy, or create a preview deployment.

## 2026-11-28 - Scoping (coordinator)

- Main re-checked: `6b3ca2d` (WP111 merged). Branch `marley/editorial-gaps-wp112` created from it. Local checkout had WP111 changes as uncommitted (push-files does not update the local git index) plus Codex main movement; reset the WP111 tracked files and the untracked wp111 docs (both already in main) to get a clean branch. The untracked `engine/pain/review/*.json` records were left untouched and are never in any push manifest.
- Root causes confirmed by reading the code (not re-investigated from scratch):
  - Scores: draft has them (`manifestRow.scores` 8/3/3/4); `editorialMetadataSchema` has no scores field; `buildMetadata` drops them; `activatePublicRelease` does not copy them.
  - Thumbnail: listing art comes from `ideas/manifest.json`; editorial ideas are not in it; detail page uses `DEFAULT_OG`. Existing OG pipeline (`lib/og/`, `scripts/generate-og-cards.mjs`) uses paid Recraft/OpenAI for the background, then satori + sharp compose (`lib/og/templates/idea.mjs`: `#050505` canvas, accents lime/mint/lavender, `pickTitleFontSize`). The deliverable is a deterministic dynamic card (no external image API).
  - Category: reproduced — the ONLY keyword match for the Alternatives cluster was `fitness` (one App Store review about "My Fitness Pal app") → `health` won by first-match. Correct category is `saas`.
  - Draft language: leaked phrases located in `lib/pain-engine/writer.ts` (Market Research "No market sizing was found…", "### What is NOT proven" + "Every draft ends…", "For the reviewer: treat this draft as a hypothesis…", Competitive Landscape "No competitor pricing was verified…", "### Value ladder" empty case, "(dates as supplied by the sources)", "Before publish, …" instructions). `gaps`/`notProven` belong in the review record, not the published markdown.
  - Gating: anonymous `bySlug` (`convex/editorial/public.ts`) returns title + metadata only — no markdown (`memberReleased` adds it). `loadPublicMarkdown` reads only the MDX file on disk. The public `ideas.bySlug` also omits `body` (only `bySlugForMember` returns it). Fix is to source the publication markdown for the anonymous preview; the rendered page still gates the full body behind sign-up.
- Docs: `docs/wp/wp112-stories.md` created. Implementation in progress, in story order.

## 2026-11-28 - Implementation (all six stories)

### WP112-S1 — Scores round-trip (done)
- `lib/editorial/contracts/metadata.ts`: added `scoresSchema` (strict object: opportunity, pain, timing, builder_confidence — each `z.number().int().min(0).max(10)`) and `scores: scoresSchema.optional()` on `editorialMetadataSchema` (schema stays strict/closed).
- `convex/editorial/validators.ts`: added the same `scores` object (optional) to `metadataValidator`. The `MetadataStorable = Assert<Storable<EditorialMetadata, Infer<typeof metadataValidator>>>` type check ties the zod and Convex shapes together — `tsc` passing is the alignment proof.
- `lib/pain-engine/publish.ts` `buildMetadata`: includes `scores` from `manifestRow.scores` when all four fields are integers 0–10; absent/malformed scores stay absent (never invented).
- `convex/editorial/publication.ts`: extracted the pure `projectPublicIdeaRow` helper (so the scores copy is unit-testable without a full Convex release fixture) and `activatePublicRelease` now calls it; a revision that carries scores has them copied to the public row, a revision without scores leaves the row unscored. Comment updated to say so.
- Tests: `buildMetadata` unit tests (carried / omitted when absent / omitted when invalid) + a full-submission-carries-scores test in `tests/pain-engine/publish.test.ts`; a submission-validation test (schema accepts scores) in `tests/editorial/pain-engine-submission.test.ts`; `projectPublicIdeaRow` tests (with/without scores) in `tests/editorial/publication.test.ts` (new).

### WP112-S2 — Dynamic branded OG card (done)
- New route `app/ideas/[slug]/opengraph-image/route.tsx` (a Route Handler, NOT the `opengraph-image.tsx` metadata convention — the metadata route cannot set `runtime` when `cacheComponents` is on, and a Route Handler defaults to the Node.js runtime so the Geist WOFF files can be read from `@fontsource/geist-sans`). Renders a deterministic 1200×630 card from the publication (title, category, `og.accent`): `#050505` canvas, accent corner wash + bottom bar, WeekendMVP wordmark, category in accent uppercase, title sized by `pickTitleFontSize` (from `lib/og/templates/idea.mjs`), "A weekend-buildable idea · weekendmvp.app" footer. No external image API, no new paid dependency. Falls back to a slug-derived card if Convex is unreachable.
- `lib/public/ideas.ts` `toPublicIdea`: returns `/ideas/${slug}/opengraph-image` as `art` for a live editorial idea (`bodyMode === "convex"` + `editorialVisibility === "live"`) with no manifest art. Legacy ideas without art keep `art: null`; removed editorial ideas keep `art: null`.
- `app/ideas/[slug]/page.tsx` `resolveIdea`: editorial releases now use `/ideas/${slug}/opengraph-image` as `ogImage` instead of `DEFAULT_OG`.
- Tests: 4 tests in `tests/ideas/public-ideas.test.ts` (new) — live editorial gets the OG URL (with and without scores), removed editorial keeps null, legacy MDX keeps null.

### WP112-S3 — Category best-match (done)
- `lib/pain-engine/writer.ts` `categoryFor`: scores categories by DISTINCT keyword match count, picks the highest, ties break by `CATEGORY_KEYWORDS` order, nothing matches → `productivity` default. Replaces the first-match loop.
- `CATEGORY_KEYWORDS` `saas` expanded with software-tool words: `app`, `software`, `platform`, `product` (plus existing `saas`, `subscription`, `workspace`). Deliberately NOT `tool`/`team`: they appear in almost every cluster and let saas outscore a specific category — the invoice fixture (genuinely fintech) flipped to saas when they were included, and was restored to fintech when they were removed.
- Verified against the real Alternatives cluster word set: saas 2 (`app`, `product`) vs health 1 (`fitness`) → `saas` wins.
- Tests: `tests/pain-engine/writer.test.ts` — Alternatives-pattern fixture asserts `saas`, a multi-keyword health fixture asserts `health`, and the existing invoice fixture still asserts `fintech`.

### WP112-S4 — Draft language (done)
- `lib/pain-engine/writer.ts`: removed the "### What is NOT proven" section from the published markdown (the `notProven` list is still computed and returned in the draft/review record); removed the "For the reviewer: treat this draft as a hypothesis…" paragraph; "### Value ladder" is now omitted entirely when there are no prices; Market Research and Competitive Landscape rephrased without the "we found nothing" framing and without the "Before publish, …" instructions; dropped the "(dates as supplied by the sources)" parenthetical and the "(an assumption, not observed market data)" meta parenthetical. The `gaps` list stays in the review record only.
- Tests: updated the two existing writer tests that asserted the leaked phrases (they now assert the phrases are gone and the gaps still record them), plus a new WP112-S4 test asserting the Alternatives-pattern draft contains none of the 10 leaked phrases, omits the Value ladder, keeps `gaps`/`notProven` in the record, and keeps the canonical eight headings. Also updated two tests in `tests/pain-engine/verdict.test.ts` that asserted the old output ("### What is NOT proven" in the markdown; "No real prices were found in the reports") — they now assert the section is absent from the markdown and the items live in the draft record, and the Value ladder is omitted when there are no prices.

### WP112-S5 — Anonymous public preview (done)
- `convex/editorial/public.ts`: the anonymous `bySlug` now returns the approved `markdown` (the `released` validator gained `markdown: v.string()`; `memberReleased` is now the same shape, so `memberDecision` is an alias of `decision`). The `visibility` query still transfers no article text.
- Trade-off, recorded deliberately in the code comment: an anonymous API caller can read the full article text through `bySlug`. The rendered page still gates the full body behind sign-up (the anonymous branch renders `EmailGate` + `IdeaPublicSummary`, never the body) — the same boundary legacy MDX already has, since its full text is public in the git repo.
- `app/ideas/[slug]/page.tsx`: `ResolvedIdea` gained a `publicMarkdown` field (the approved publication markdown for editorial releases, empty for legacy). The anonymous branch builds its preview from `resolved.publicMarkdown` for editorial ideas and falls back to `loadPublicMarkdown(slug)` (MDX file) for legacy. The boundary is unchanged: the public summary shows Problem/Solution/Market/Competitive/Business/Tech teasers plus the AI Prompts (legacy behaviour — `IdeaPublicSummary` renders prompts ungated with "Create a free account to unlock the full research behind them"); the full article body stays behind the EmailGate.
- Tests: new WP112-S5 test in `tests/ideas/public-preview.test.ts` — an editorial publication markdown builds the full public preview (Problem/Solution summary, all six teasers, prompts), proving the anonymous preview for Alternatives is no longer a stub. Also updated `convex/editorial/release.test.ts` (the release test asserted the anonymous `bySlug` has NO markdown — the old contract; it now asserts the anonymous `bySlug` returns the approved markdown, matching `checked.envelope.markdown`, while `ideas.bySlug` still omits `body`).

### WP112-S6 — Live Alternatives v2 correction, PREPARED (not executed)
- New script `scripts/pain-engine-regenerate-v2.ts` (run with Node type stripping: `node scripts/pain-engine-regenerate-v2.ts`). Regenerates the draft from the approved review record's cluster using the fixed writer and verifies it before writing.
- Prepared v2 draft written to `tmp/pain-engine-editorial/product-show-alternatives-place/v2-draft.json` (tmp/ is git-ignored; the file is a local prepared artifact, not part of the PR). All 9 checks pass:
  - category `saas` (was `health`); scores 8/3/3/4; no leaked reviewer phrases; no Value ladder section; no "What is NOT proven" section; canonical eight headings present; og accent `mint`; `gaps` and `notProven` still recorded in the review record.
  - MDX 17,615 chars (v1 was 20,052 — shorter because the leaked/empty sections are gone); 2,868 words (still above the 2,200-word deep target).
- What it needs (NOT done here — needs Sir Rulz's go-ahead):
  1. Update the review record `engine/pain/review/product-show-alternatives-place.json` with the prepared v2 draft (replace `draft` with the prepared one; keep status `approved` — the correction is his, he already approved the idea).
  2. Re-submit via the existing bridge: `npm run pain-engine:submit-editorial -- --slug=product-show-alternatives-place` (dry run first, then `--apply` with the confirmation discipline — `--confirm-submission=<artifactHash> --backup=PATH --target=<deployment>`).
  3. Sir Rulz approves v2 in the admin panel (Review tab → Approve v1…/v2).
  4. Publish v2 from the panel (Prepare preview → Publish). Note: `EDITORIAL_READER_COMMIT` still says `52589de` in Vercel + Convex while the live reader is `6b3ca2d` — update both to `6b3ca2d` before the next publish or the release worker will refuse it as stale.
  5. The thumbnail (S2) and gating (S5) fixes take effect from the code deploy alone — no re-publish needed for those. The scores (S1) and category (S3) and cleaned markdown (S4) need the v2 publish.

## Stories

- [x] WP112-S1 - Scores round-trip from the draft to the public card
- [x] WP112-S2 - Dynamic branded OG card for editorial ideas (thumbnail)
- [x] WP112-S3 - Category: best-match scoring, not first-match
- [x] WP112-S4 - Writer no longer emits reviewer meta-commentary or empty sections
- [x] WP112-S5 - Anonymous public preview sourced from the approved publication
- [x] WP112-S6 - Live Alternatives v2 correction, prepared (not executed)

## Verification

- `npx tsc --noEmit`: 0 errors (run after all stories; re-run after the Route Handler conversion).
- eslint on changed files: clean (exit 0).
- Tests (all green, per-story): publish 22, publication 2, pain-engine-submission 13, writer 14, verdict (updated) — pain-engine suite 63 passed, ideas suite 20 passed, public-ideas 4, public-preview 5.
- Full editorial suite (`npm run test:editorial`): 327–328 passed / 1–2 failed across three runs, 13 skipped. The failures are the known CPU-contention timeout flakes (same files WP110/WP111 recorded: `fixtures.test.ts`, `workflow-actions.test.ts`, `workflow.test.tsx`, `private-engine-cli.test.ts`, `actions.test.ts` — each ~10s timeout under parallel load); every one passes alone or in small groups. Zero assertion failures.
- Full Convex suite (`npm run test:convex`): 1561 passed / 2 failed. One failure was a REAL regression from S5 (`convex/editorial/release.test.ts` asserted the anonymous `bySlug` has NO markdown — the old contract); updated to assert the new contract (anonymous `bySlug` returns the approved markdown, `ideas.bySlug` still omits `body`). The other two (`ingest.test.ts`, `crew/launch.test.ts`) pass alone — flakes. Re-ran the release + ingest files after the fix: release 4 passed, ingest 4 passed.
- `npm run build`: GREEN (exit 0, "Compiled successfully", 504/504 static pages). The route table includes `ƒ /ideas/[slug]/opengraph-image`. Two build failures were found and fixed along the way: (1) `runtime = "nodejs"` is rejected when `cacheComponents` is on — the OG route is a Route Handler (defaults to Node.js runtime) with no `runtime` export; (2) the handler file must be `route.tsx`, not `route.ts`, because it contains JSX.
- OG route verified live against production Convex (local `next start` with `NEXT_PUBLIC_CONVEX_URL` set): `GET /ideas/product-show-alternatives-place/opengraph-image` → HTTP 200, `image/png`, 1200×630, 47,797 bytes. Renders the real title ("Alternatives to Google Products"), the live category ("HEALTH" — still health until the v2 correction is applied, which is correct: the route reflects the live publication), and the mint accent. A legacy slug also returns HTTP 200 PNG (slug-derived fallback). Without the Convex URL the route falls back to the slug-derived card (still a valid branded PNG).
- Browser end-to-end (the WP111 lesson) — PARTIAL, with an honest limitation: the OG card is verified live (above). The logged-out page preview (S5), the score bars (S1) and the corrected category/cleaned copy (S3/S4) CANNOT be verified end-to-end until after deployment, because they depend on (a) the Convex `bySlug` change being deployed (verified: production `bySlug` does NOT yet return `markdown` — it deploys via `npx convex deploy` in the Vercel build on merge) and (b) the Alternatives v2 being published (prepared, not executed — needs Sir Rulz's go-ahead). The S5 code path is unit-tested (the editorial markdown builds the full public preview) and the wiring is straightforward (`bySlug` → `publicMarkdown` → anonymous branch), but the live logged-out page will still show the stub until the Convex deploy lands. The browser end-to-end check (signed in + logged out, hard refresh, click the controls) is therefore handed to the parent agent with exact steps, to run AFTER merge + deploy + v2 publish. Do not claim it as done before then.
