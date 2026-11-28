# WP112 Stories - Scores, thumbnail, category, draft language and public preview for engine ideas

Branch: `marley/editorial-gaps-wp112`
Lane: Work Package
Registry: `docs/PROJECT_STRATEGY.md`
Definition of done: A published Pain Engine idea page matches the legacy idea pages on all five gaps found by the 2026-11-28 visual audit of the first published idea (`product-show-alternatives-place`): the card shows the four research scores, the card and the detail page have a real branded thumbnail, the category is correct (not Health & Wellness), the published copy contains no reviewer meta-commentary or empty/negative sections, and logged-out visitors see the same public summary (Problem, Solution, Market Research, …) as legacy ideas with only the deepest part gated; all required checks green, including an end-to-end browser check signed in AND logged out; draft PR open for review.

## Background — five gaps, five root causes

The first Pain Engine idea published live 2026-11-28 (`product-show-alternatives-place`, "Alternatives to Google Products"). The visual audit (logged-out + signed-in) found five gaps versus the legacy idea pages. WP111 fixed the renderer (prompt blocks, sidebar scroll, tables). The remaining five, each with a verified root cause:

1. **Scores — "Not scored yet".** The engine draft HAS the four scores (`draft.manifestRow.scores`: opportunity 8, pain 3, timing 3, builder_confidence 4 — see `engine/pain/review/product-show-alternatives-place.json`), but they are dropped at submission: `lib/editorial/contracts/metadata.ts` `editorialMetadataSchema` has no scores field, `lib/pain-engine/publish.ts` `buildMetadata` does not include them, and `convex/editorial/publication.ts` `activatePublicRelease` does not copy them to the public `ideas` row. The card (`components/public/IdeaCards.tsx:54`) shows `ScoreBars` only when `idea.scores` exists; `lib/public/ideas.ts` `toPublicIdea` reads `idea.scores` from the Convex row.
2. **Thumbnail — no art, pink placeholder band.** The listing art comes from `ideas/manifest.json` (`lib/public/ideas.ts` `manifestLookup` + `hasOgArt`/`ogArtPath`); editorial ideas are not in the manifest, so `art` is null. The detail page (`app/ideas/[slug]/page.tsx`) uses `DEFAULT_OG` for editorial releases. The draft HAS og inputs (`manifestRow.og`: subject + accent `mint`, status `draft`) but no image is ever generated; the metadata comment says "Generating the image belongs to the release pipeline" and it was never built. There IS an existing OG pipeline (`lib/og/`, `scripts/generate-og-cards.mjs`, `lib/og/providers/openai.mjs` + `recraft.mjs`) that uses external paid image APIs for the background, then composes the chrome with satori + sharp (`lib/og/compose.mjs`, `lib/og/templates/idea.mjs`). The deliverable is a DETERMINISTIC dynamic card (no external image API, no new paid dependency) reusing the established brand tokens (near-black `#050505`, accent lime `#D4FF5B` / mint `#8FF59B` / lavender `#C5AEE8`, title sizing from `pickTitleFontSize`, WeekendMVP mark).
3. **Category — Health & Wellness (wrong).** The draft `manifestRow.category` is `"health"`. Reproduced: `lib/pain-engine/writer.ts` `categoryFor` (line ~86) builds a whole-word set from the findings' titles + text and returns the FIRST category in `CATEGORY_KEYWORDS` whose keyword appears. For this cluster the ONLY keyword that matched anywhere was `fitness` (one App Store review about the "My Fitness Pal app"), so `health` claimed the whole cluster — a single incidental word from one finding about one Google product (Fit) determined the category for a SaaS tool. The correct category is `saas` (a software tool for finding alternatives to Google's SaaS products; `CATEGORY_SLUGS` in `lib/editorial/contracts/taxonomy.ts`). The public `ideas` row and the editorial revision metadata both carry `"health"`.
4. **Draft language leaked into the published markdown.** The writer (`lib/pain-engine/writer.ts`) emits reviewer-facing lines and empty/negative sections into the published MDX: "Every draft ends its research section with what the evidence does not prove…", "For the reviewer: treat this draft as a hypothesis to test, not a forecast to trust.", "(dates as supplied by the sources)", "No market sizing was found in the evidence collected…", "No competitor pricing was verified…", and a "### Value ladder" that says "No real prices were found in the reports, so there is no evidence-backed ladder to show." (plus "Before publish, …" reviewer instructions in Market Research and Competitive Landscape). The `gaps` / `notProven` arrays are reviewer notes that belong in the review record only — they must not be rendered into the published markdown.
5. **Logged-out gating — anonymous visitors see a stub.** `app/ideas/[slug]/page.tsx`: when there is no token it renders an `EmailGate` with an `IdeaPublicSummary` built by `buildPublicIdeaPreview` (`lib/ideas/public-preview.ts`) from `loadPublicMarkdown(slug)`, which reads ONLY the MDX file on disk (`readMdxFile(CONTENT_DIR, slug)`) and returns `""` when there is no file. Editorial ideas have no MDX file (content lives in Convex), so the preview is just the title/description. `buildPublicIdeaPreview` extracts Problem/Solution/market/stack/teasers/prompts FROM the markdown — it needs the markdown to produce the public summary. The public boundary is: anonymous visitors see the summary + section teasers (Problem, Solution, Market Research, Competitive Landscape, Business Model, Recommended Tech Stack) plus the AI Prompts (legacy behaviour — `IdeaPublicSummary` renders prompts ungated) but NOT the full article body. Do NOT ungate the whole article.

## Stories

- [x] `WP112-S1` - Scores round-trip from the draft to the public card
  - Scope: `lib/editorial/contracts/metadata.ts`, `lib/pain-engine/publish.ts`, `convex/editorial/publication.ts`, tests
  - Acceptance criteria:
    - `editorialMetadataSchema` gains an OPTIONAL `scores` object (`opportunity`, `pain`, `timing`, `builder_confidence` — each an integer 0–10). The schema stays strict/closed; no free-form bag.
    - `buildMetadata` in `lib/pain-engine/publish.ts` includes the scores from `draft.manifestRow.scores` when present (validated as integers 0–10; absent/invalid scores stay absent, never invented).
    - `activatePublicRelease` in `convex/editorial/publication.ts` copies `metadata.scores` to the public `ideas` row's `scores` field in the `projected` object. The existing comment ("Old scores, sources, provenance and OG data must not be presented as evidence for a newly approved revision that did not contain those fields") is updated to say the revision now DOES contain scores, so copying them is correct.
    - The `ideas` table schema accepts the `scores` object (verify in `convex/schema.ts`; add it if the validator rejects it).
  - Verification:
    - Tests proving a submission carrying scores round-trips them to the public row, and a revision without scores leaves the row unscored (no `scores` field set).
    - Existing submission/publication tests still pass.
  - Done 2026-11-28: schema + validator + `buildMetadata` + `projectPublicIdeaRow` (extracted pure helper so the copy is unit-testable) + tests (publish 22, publication 2, submission 13 — all green). The `ideas` table already accepted `scores` (schema line ~81), so no schema change was needed there.

- [x] `WP112-S2` - Dynamic branded OG card for editorial ideas (thumbnail)
  - Scope: new dynamic OG image route, `lib/public/ideas.ts`, `app/ideas/[slug]/page.tsx` (ogImage only), tests
  - Acceptance criteria:
    - A dynamic OG image route for editorial ideas renders a branded card from the idea's title, product/category and og accent — deterministic, no external image API, no new paid dependency. It reuses the established brand tokens from `lib/og/templates/idea.mjs` (near-black `#050505` canvas 1200x630, accent lime/mint/lavender, title sizing from `pickTitleFontSize`, WeekendMVP mark). The card must look deliberate (real type, accent bar, brand mark) — not a blank tint.
    - `toPublicIdea` (`lib/public/ideas.ts`) returns that OG URL as `art` for live editorial ideas that have no manifest art, so the listing card shows a real thumbnail instead of the pink placeholder band.
    - The detail page (`app/ideas/[slug]/page.tsx`) uses it as `ogImage` for editorial releases instead of `DEFAULT_OG`.
    - The route must not break when the idea has no og accent (fall back to a deterministic accent) and must return a valid PNG with caching headers.
  - Verification:
    - A test that `toPublicIdea` returns a non-null `art` URL for an editorial idea with no manifest art.
    - `npm run build` green (the route compiles); the route returns HTTP 200 with a PNG for the Alternatives slug (verified against a local dev server or the deployed route — record which).
  - Done 2026-11-28: `app/ideas/[slug]/opengraph-image/route.tsx` (a Route Handler, NOT the `opengraph-image.tsx` metadata convention — the metadata route cannot set `runtime` when `cacheComponents` is on, and a Route Handler defaults to the Node.js runtime so the Geist WOFF files can be read from `@fontsource/geist-sans`; the URL is the same `/ideas/<slug>/opengraph-image` and the detail page + `toPublicIdea` point at it explicitly). Renders via `next/og` `ImageResponse` with the accent from the publication metadata, falling back to `lime` + a slug-derived card when Convex is unreachable. `toPublicIdea` wiring + detail-page `ogImage` wiring + 4 tests in `tests/ideas/public-ideas.test.ts` (all green).

- [x] `WP112-S3` - Category: best-match scoring, not first-match
  - Scope: `lib/pain-engine/writer.ts` (`categoryFor` / `CATEGORY_KEYWORDS`), tests
  - Acceptance criteria:
    - `categoryFor` scores categories by the number of DISTINCT keywords present (whole-word) and picks the highest; ties break by the existing `CATEGORY_KEYWORDS` iteration order. A single incidental keyword no longer claims the category.
    - The `saas` keyword set is expanded with software-tool words (`app`, `software`, `platform`, `product`) so a software-tool cluster scores for `saas` on its own subject, not only on `saas`/`subscription`/`team`/`workspace`. Deliberately NOT `tool`/`team`: they appear in almost every cluster and let saas outscore a specific category (the invoice fixture, genuinely fintech, flipped to saas when they were included).
    - Reproduced misfire first: for the Alternatives cluster the only match was `fitness` (one App Store review about "My Fitness Pal app") → `health`. After the fix the same cluster's words assert `saas` (saas 2: `app`, `product` vs health 1: `fitness`, verified against the real cluster word set).
    - No other category's keyword set is weakened; a genuinely health/fintech/etc. cluster (multiple keywords for its own category) still wins over `saas`.
  - Verification:
    - A test with this cluster's words asserting `saas`, plus a test that a multi-keyword health cluster still yields `health`.
    - Existing writer tests still pass.
  - Done 2026-11-28: best-match `categoryFor` + expanded saas keywords + tests (writer 14 — all green, including the invoice fixture still asserting `fintech`).

- [x] `WP112-S4` - Writer no longer emits reviewer meta-commentary or empty sections
  - Scope: `lib/pain-engine/writer.ts`, tests
  - Acceptance criteria:
    - The published markdown contains NONE of: "Every draft ends its research section…", "For the reviewer: treat this draft as a hypothesis…", "(dates as supplied by the sources)", "No market sizing was found…", "No competitor pricing was verified…", "No real prices were found in the reports, so there is no evidence-backed ladder to show.", "Before publish, …" reviewer instructions.
    - The "### What is NOT proven" section is NOT rendered into the published markdown (the `notProven` array stays in the returned draft/review record for the reviewer; it is a review-record field, not published copy).
    - The "### Value ladder" subsection is OMITTED entirely when there are no prices (no "no evidence-backed ladder" line).
    - The Market Research and Competitive Landscape sections keep their substance (what the evidence shows) rephrased without the "we found nothing" framing; the "Proposed … pricing" tiers keep their content without the "(an assumption, not observed market data)" meta parenthetical.
  - Verification:
    - Tests asserting the generated markdown for the Alternatives record (and a fixture) contains none of the leaked phrases and omits the empty sections.
    - Existing writer tests still pass (update fixtures only where the intended output changed).
  - Done 2026-11-28: writer cleaned (all leaked phrases removed from the emitted markdown; `gaps`/`notProven` stay in the review record) + tests updated + new WP112-S4 test (writer 14 — all green).

- [x] `WP112-S5` - Anonymous public preview sourced from the approved publication
  - Scope: `convex/editorial/public.ts` (`bySlug`), `app/ideas/[slug]/page.tsx` (anonymous branch / `resolveIdea`), tests
  - Acceptance criteria:
    - For editorial ideas, the anonymous branch builds its public preview from the approved publication markdown (the Convex `editorial_public_versions` / `bySlug` data), NOT from the MDX file on disk (which does not exist for editorial ideas).
    - Anonymous visitors see the same public summary as legacy ideas (Problem, Solution, Market Research, Competitive Landscape, Business Model, Recommended Tech Stack teasers via `buildPublicIdeaPreview` / `sectionTeasers`) — not a stub of just the title/description.
    - The full article body remains gated behind sign-up (the anonymous branch still renders `EmailGate` + `IdeaPublicSummary`, never the body). Do NOT ungate the whole article. (Correction to the original scope: the AI Prompts ARE part of the public summary in legacy behaviour — `IdeaPublicSummary` renders them ungated with "Create a free account to unlock the full research behind them". What is gated is the full article body, not the prompts.)
    - Trade-off recorded in the PR/docs: the anonymous `bySlug` now returns the markdown so the server can build the preview; the rendered page still gates the full body. (The legacy MDX is public in the repo, so the gate is a conversion/UX boundary, not a confidentiality boundary.)
  - Verification:
    - Tests proving the anonymous preview for Alternatives contains the Problem/Solution summary (not just the description).
    - Existing public-preview tests still pass.
  - Done 2026-11-28: anonymous `bySlug` returns the approved markdown + `ResolvedIdea.publicMarkdown` + anonymous branch uses it for editorial ideas (legacy falls back to the MDX file) + new WP112-S5 test (public-preview 5 — all green). The `visibility` query still transfers no article text.

- [x] `WP112-S6` - Live Alternatives v2 correction, prepared (not executed)
  - Scope: preparation only — no production writes
  - Acceptance criteria:
    - A corrected v2 submission is prepared for the already-live Alternatives idea carrying: category `saas` (not `health`), the four scores (opportunity 8, pain 3, timing 3, builder_confidence 4), and the cleaned markdown (no leaked draft language, no empty sections).
    - The report states exactly what it needs: re-submit via the existing pain-engine submission script, then Sir Rulz's approval of v2 in the admin panel, then publish. Do NOT re-submit, approve, or publish anything in this WP.
    - The thumbnail and gating fixes take effect from the code deploy alone (no re-publish needed) — stated clearly in the report and the PR.
  - Done 2026-11-28: `scripts/pain-engine-regenerate-v2.ts` regenerates the draft from the approved review record's cluster with the fixed writer; all 9 checks pass; prepared v2 written to `tmp/pain-engine-editorial/product-show-alternatives-place/v2-draft.json` (tmp/ is git-ignored — a local prepared artifact). MDX 17,615 chars (v1 20,052), 2,868 words. Apply steps recorded in `docs/wp/wp112-progress.md` S6.

## Out Of Scope

- The "(simulated)" label on the Publish button (hardcoded in `ReleasePanel.tsx` — misleading, the backend is live; fix as part of the editorial UX cleanup).
- The editorial workspace UX pass (Publish/Prepare controls buried; deferred by the user — features first).
- The 40+ ideas pipeline (a16z 40, Greg 39) — HOLD reaffirmed 2026-11-28 20:07; the engine is not well built yet, do not feed/publish them until the user says go.
- The `EDITORIAL_READER_COMMIT` staleness follow-up (Vercel + Convex still say `52589de`; the live reader is `6b3ca2d` after WP111 — update both to the new head before the NEXT publish, or the release worker refuses it as stale). This is a separate step, not this WP.
- Product Hunt token (still missing).

## Verification (the "bug free" bar)

- `npx tsc --noEmit` (0 errors), eslint on changed files (clean).
- All new + affected tests pass (render, public-preview, publication, writer, submission). Full editorial suite run; result reported honestly (flakes re-run and noted).
- `npm run build` green.
- END-TO-END BROWSER CHECK (mandatory — the WP111 lesson): verify on the deployed code (or a local dev server if a deploy is not available — record which), signed in AND logged out, hard refresh, actually click the controls. Logged out: the Alternatives page shows the public summary (Problem/Solution) not a stub, and the card shows the score bars and a real thumbnail. Signed in: prompt blocks have copy buttons and wrap, the sidebar scrolls, the category is correct. Report the browser result explicitly; if any check fails, fix it before opening the PR. (Note: a subagent cannot run the live browser; the browser check is handed to the parent agent with exact steps.)
