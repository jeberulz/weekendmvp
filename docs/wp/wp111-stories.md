# WP111 Stories - Reuse legacy idea-page components in the safe renderer

Branch: `marley/editorial-reuse-idea-components`
Lane: Work Package
Registry: `docs/PROJECT_STRATEGY.md`
Definition of done: A published Pain Engine idea page renders through the same visual components as the legacy idea pages — fenced code/prompt blocks are the legacy `CopyablePre` (white rounded card, copy button, wrapped text), h2s carry the legacy section ids so the sidebar TOC scrolls to them, and tables/scorecards use the legacy styled table; the safe renderer's parsing guarantees are unchanged (CommonMark/GFM only, no MDX/JSX execution, raw HTML stays literal text, links only via `safeHref`, images never fetched, depth cap); all required checks green; draft PR open for Codex review.

## Background — two renderers, one of them poor

The public idea page (`app/ideas/[slug]/page.tsx:585-589`) renders editorial ideas with `<SafeEditorialBody markdown={content} />` and legacy MDX ideas with `<Mdx source={content} components={ideaMdxComponents} />`. The editorial path is a separate, simpler renderer: `components/ideas/SafeEditorialBody.tsx` calls `renderMarkdown` (`lib/editorial/markdown/render.tsx`), which parses CommonMark/GFM only through an allowlist and escapes everything. That parsing is a deliberate safety boundary (editorial content comes from Convex, not from git) and must not change.

The problem is only the VISUAL treatment. The safe renderer creates bare elements and relies on the `SafeEditorialBody` wrapper div's Tailwind arbitrary-variant classes (`[&_h2]`, `[&_pre]`, …). That is why the first published Pain Engine idea (`product-show-alternatives-place`, live 2026-11-28) looks and behaves worse than the old pages, as found by the signed-in visual audit 2026-11-28:

- Fenced code/prompt blocks are grey, horizontally scrolling and clipped mid-word, with no copy button — the safe renderer uses a plain `<pre>` (`overflow-x-auto`, `bg-neutral-100`), while the legacy map uses `CopyablePre` (`components/ideas/PromptCopyButton.tsx`: white `#f5f2ed` rounded card, copy button, `whitespace-pre-wrap`).
- Sidebar contents links do not scroll — the safe renderer gives headings ids like `idea-ai-prompts-to-build-this` (`${idPrefix}-${slugify(text)}`), but the sidebar (`components/ideas/IdeaSidebar.tsx:85`, via `tocFromMarkdown` in `components/ideas/idea-meta.ts`) links to `ideaHeadingId` ids (`section-prompts`, `section-problem`, … from `LEGACY_SECTION_IDS`).
- Tables/scorecards are unstyled — the safe renderer has no table styling; the legacy map has a rounded bordered wrapper, styled `thead`/`th`/`td`.

The fix is to reuse the existing components, not to rewrite them: the safety lives in the PARSING (CommonMark only, allowlist, escaping), not in the styling. The elements the safe renderer builds are plain React elements, so they can carry the exact same classNames — and the `CopyablePre` component itself — as `ideaMdxComponents` without executing anything.

## Stories

- [ ] `WP111-S1` - Safe renderer carries the legacy visual treatment
  - Scope: `lib/editorial/markdown/render.tsx`
  - Acceptance criteria:
    - Every element type the renderer produces carries the exact classNames from `components/ideas/mdx-light.tsx` (`ideaMdxComponents`): h2 (`text-2xl font-medium text-black tracking-tight mt-12 mb-6 scroll-mt-[7.5rem]`), h3 (`text-lg text-black font-medium mt-8 mb-3 scroll-mt-[7.5rem]`), h4 (`text-base text-black font-medium mt-6 mb-2`), p (`text-neutral-600 leading-relaxed mb-6`), strong (`text-black font-medium`), em (`text-neutral-700`), ul/ol (`space-y-3 text-neutral-600 leading-relaxed mb-6 list-disc|decimal pl-5 marker:text-neutral-400`), li (`pl-1`), blockquote (`border-l-2 border-black/15 pl-4 italic text-neutral-500 mb-6`), hr (`border-neutral-200 my-12`), anchor (`text-black underline underline-offset-2 break-words hover:text-neutral-600 transition-colors`), inline code (`font-mono text-[0.85em] break-words text-neutral-800 bg-black/5 border border-black/10 rounded px-1.5 py-0.5`).
    - h2 ids use `ideaHeadingId(nodeText(node))` (`components/ideas/idea-meta.ts`, which only imports from `lucide-react`, so no circular import). h3–h6 keep the existing `${idPrefix}-${slugify(text)}` behaviour (only h2s are sidebar targets).
    - Tables keep the existing accessibility (region role, aria-label, tabIndex, focus outline) and gain the legacy styling: wrapper `overflow-x-auto rounded-xl border border-neutral-200 mb-8`, table `w-full text-sm`, thead `border-b border-neutral-200 bg-neutral-100`, tbody `divide-y divide-neutral-200`, th `text-left px-5 py-4 text-xs font-mono text-neutral-500 uppercase tracking-wider`, td `px-5 py-4 text-neutral-600`. Column alignment (`text-center`/`text-right`) still wins over the legacy `text-left` on th when set.
    - Fenced code blocks render through `CopyablePre` (`@/components/ideas/PromptCopyButton`) so prompt blocks get the copy button, the white rounded card, and wrapped text. The figure/figcaption language label is dropped to match the legacy treatment. The code text itself is unchanged and still escaped by React.
    - The parsing, the allowlist, `safeHref`, image handling, the depth cap, and the raw-markup-as-text behaviour are NOT changed. Links keep `target="_blank"` / `rel="noopener noreferrer nofollow"` and the unsafe-link fallback exactly as-is.
    - h5/h6, `del`, `tr`, `br`, and the depth-limited fallback span have no legacy styling either and stay unstyled, matching `ideaMdxComponents`.
  - Verification:
    - New tests in `tests/editorial/markdown/render.test.tsx`: (a) h2 "AI Prompts to Build This" → id `section-prompts`, "The Problem" → `section-problem`, h3 keeps the prefixed id; (b) a fenced code block renders the copy button (`aria-label="Copy to clipboard"`) and the pre carries the wrapping/rounded-card classes; (c) a table renders the rounded bordered wrapper with styled th/td; (d) all existing safety tests pass unchanged.
    - `npx tsc --noEmit`, eslint on changed files.

- [ ] `WP111-S2` - SafeEditorialBody wrapper drops its own styling
  - Scope: `components/ideas/SafeEditorialBody.tsx`
  - Acceptance criteria:
    - The wrapper div's Tailwind arbitrary-variant class list (`[&_h2]`, `[&_p]`, `[&_a]`, `[&_ul]`, `[&_ol]`, `[&_pre]`, `[&_blockquote]`, …) is removed — the render function now owns all element styling, and the wrapper's `[&_pre]` rules would override `CopyablePre`'s background.
    - A plain wrapper div remains.
    - No element type is left unstyled after the removal (checked against the element types `render.tsx` produces).
  - Verification:
    - Render tests pass (they render through `renderMarkdown` directly, which is what `SafeEditorialBody` calls).
    - `npm run build` green (the page that mounts `SafeEditorialBody` compiles with the plain wrapper).

## Out Of Scope

- The scores/thumbnail gaps on published Pain Engine ideas (scores are dropped at submission — the editorial metadata schema has no scores field — and no OG image is generated; separate work).
- The "Health & Wellness" miscategorisation of `product-show-alternatives-place` and its unrelated related ideas (writer/category work, not the renderer).
- Draft/generator language leaked into the published copy, the duplicated subtitle, and the long/dense Problem section (writer work, not the renderer).
- The logged-out gating of the whole editorial article body (the body only renders with a signed-in token; product decision, not this WP).
- The sticky-nav / sticky-signup-card overlap (shared with legacy pages; separate UX fix).
- The editorial workspace UX pass (deferred by Sir Rulz 2026-11-28).
- The three already-submitted Pain Engine drafts (no re-submission, no production data change). The live Alternatives page picks up the new rendering on the next deploy — no re-publish needed, since the renderer is page code, not stored content.

## Notes

- `renderMarkdown` is also used by the admin previews (`components/admin/editorial/workspace/PreviewPane.tsx` with idPrefix `"preview"`, and `app/admin/editorial/releases/[releaseId]/preview/page.tsx` via `SafeEditorialBody`). Changing `render.tsx` changes those previews too — intended, they should match the public page. Footnote anchors still use `idPrefix`, so they keep working.
- The admin preview wraps the rendered node in `styles.article` (`components/admin/editorial/editorial.module.css`), which styles descendants — additive to the new classNames, not a conflict.
- `CopyablePre` is a `"use client"` component. Importing it from `render.tsx` (a plain module used by both server and client components) is the normal client-boundary pattern; `renderToStaticMarkup` in the tests renders its initial state fine, and `sonner`'s `toast` is only called from the click handler.
