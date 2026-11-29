# WP111 Progress - Reuse legacy idea-page components in the safe renderer

Append-only progress log. Do not rely on chat history for project state.

## 2026-11-28 - Setup

- Branch: `marley/editorial-reuse-idea-components` (created from main head `52589de`, verified against `git ls-remote origin main`).
- Assignment: make the safe editorial markdown renderer reuse the existing legacy idea-page visual components, so published Pain Engine idea pages look and behave exactly like the old idea pages. Sir Rulz asked "why don't you just use the existing code components for the old idea pages?" after the visual audit of the first published Pain Engine idea (`product-show-alternatives-place`, live 2026-11-28) found clipped prompt blocks, a non-scrolling sidebar, and unstyled tables.
- File boundaries: `lib/editorial/markdown/render.tsx`, `components/ideas/SafeEditorialBody.tsx`, tests in `tests/editorial/markdown/render.test.tsx`, docs `docs/wp/wp111-stories.md`, `docs/wp/wp111-progress.md`.
- Required checks: `npx tsc --noEmit`, eslint on changed files, `tests/editorial/markdown/render.test.tsx`, `npm run build`, broader editorial suite if quick.
- Lane: Work Package (multi-file, shared rendering path used by the public page and the admin previews; touches the safe-render contract's visual layer only, not its parsing/safety).
- WP number: WP111 (WP110 is the checks fix, merged as PR #375; confirmed next free by listing `docs/wp/`).
- Never merge or deploy; Sir Rulz merges. Do not touch E7, releases, publishing, or the three `engine/pain/review/*.json` records (never include them in a push manifest). No preview deployments.

## 2026-11-28 - S1–S2 implemented, render tests green

- S1 (renderer): `lib/editorial/markdown/render.tsx` now carries the exact `ideaMdxComponents` classNames on every element type it produces (h2/h3/h4, p, strong, em, ul/ol/li, blockquote, hr, anchor, inline code). h2 ids use `ideaHeadingId(nodeText(node))` from `@/components/ideas/idea-meta` (verified that file only imports from `lucide-react`, so no circular import); h3–h6 keep the `${idPrefix}-${slugify(text)}` ids. Tables keep the region role/aria-label/tabIndex/focus outline and gain the legacy wrapper/table/thead/tbody/th/td classes, with column alignment still winning over legacy `text-left` on th when set. Fenced code blocks render through `CopyablePre` (white rounded card, copy button, `whitespace-pre-wrap`); the figure/figcaption language label is dropped. The footnote-reference anchor also gains the legacy anchor class so no anchor is left unstyled. Parsing, allowlist, `safeHref`, image handling, depth cap, and raw-markup-as-text are untouched; a code comment records that the safety is in the parsing, not the styling.
- S2 (wrapper): `components/ideas/SafeEditorialBody.tsx` is now a plain wrapper div — the arbitrary-variant class list is removed, so its `[&_pre]` rules can no longer override `CopyablePre`'s background. Verified no element type is left unstyled: the only unstyled elements are h5/h6, `del`, `tr`, `br`, and the depth-limited fallback span, all of which are also unstyled in `ideaMdxComponents`.
- Tests: 6 new tests in `tests/editorial/markdown/render.test.tsx` (h2 legacy ids + h3 prefixed id; h2/h3/h4 classes; p/list/quote/hr/strong/em/inline-code classes; fenced block copy button + wrapped card + no figcaption; table card + styled th/td + unchanged a11y; link safe href + legacy anchor class). Two existing structural assertions were updated to the intended new structure (code-fence markup now goes through `CopyablePre` with no figcaption; h2 ids are now `section-*` and th/td carry the legacy classes); every safety assertion in the "safe preview: nothing executes" block is unchanged and still passes.
- Results so far: render tests 23 passed / 0 failed (17 existing + 6 new). `npx tsc --noEmit` = 0 errors. eslint on all 3 changed files = clean.
- Not done yet: `npm run build`, broader editorial suite, push + draft PR.

## 2026-11-28 - Build green; full suite triaged (timeouts only)

- Build: `npm run build` green (exit 0), run twice — the second run covers the final state including a footnote-list styling fix found on review (the footnote `<ol>`/`<li>` in `renderMarkdown` are raw JSX, not produced by the `render()` switch, so they needed the legacy ol/li classes added explicitly).
- Full editorial suite (`npm run test:editorial`): 333 passed / 2 failed, 4 skipped. Both failures were timeouts, never assertions: a 5s test timeout in `tests/editorial/private-engine-cli.test.ts` and a 10s hook timeout in `tests/editorial/runtime/actions.test.ts` (its `beforeEach` reseeds the whole demo). Both files pass together on re-run (11/11) — the same CPU-contention load flakes WP110 recorded on this 1.5-shared-CPU VM. No assertion failure anywhere.

## 2026-11-28 - Pushed; draft PR #378 open for Codex review

- Commit: pushed via `github push-files` to `marley/editorial-reuse-idea-components` (remote head `0af0e69`). 5 files (3 modified + 2 new WP docs; manifest `/tmp/wp111-push-manifest.txt`). The three `engine/pain/review/*.json` records were NOT included (untracked, untouched).
- Draft PR: **https://github.com/jeberulz/weekendmvp/pull/378** (base main, head marley/editorial-reuse-idea-components, draft, verified `draft: true`). Title `feat(editorial): reuse legacy idea-page components in the safe renderer (WP111)`. Body covers the fix, what it does NOT change, and the verification results.
- Never merge or deploy; Sir Rulz merges.
