# WP113 Stories - Editable score fields in the panel metadata editor

Branch: `marley/panel-score-fields-wp113`
Lane: Work Package
Registry: `docs/PROJECT_STRATEGY.md`
Definition of done: An editor can set the four research scores on a revision from the admin panel's Details inspector, as structured metadata — not only as text in the article. Saving a revision with scores carries them into the published public row (so the listing card shows the score bars); saving with all four blank leaves the revision unscored; invalid input is rejected with a clear message and never saved. All required checks green; draft PR open for review.

## Background — the gap WP112 did not close

WP112 (PR #379, merged 2026-11-28) added an optional `scores` object to `editorialMetadataSchema` (`opportunity`, `pain`, `timing`, `builder_confidence` — each an integer 0–10) and made `activatePublicRelease` copy `metadata.scores` to the public `ideas` row. The Pain Engine submission path (`buildMetadata`) now carries scores, so FUTURE submissions round-trip them to the card.

The gap that remains is the panel: the admin editorial panel's metadata editor has NO score fields. Verified 2026-11-28 22:28 by a browser task on the Alternatives idea workspace (`idea_q6hfj2gbilhylr4i76gz`) — the Details, Quality, Evidence and Review inspector tabs contain no Opportunity/Pain/Timing/Builder-confidence fields. The v3 draft created that evening (`rev_x6gtlt5gonaxjv64pnjk`, "Live v1 · Editing v3", category set to SaaS, cleaned markdown) therefore carries NO structured scores — the scores exist only as text in its Scorecard section. Publishing v3 as-is fixes the category and the copy, but the listing card will still say "Not scored yet".

Root cause, verified in code: the panel's edit flow already accepts scores end to end — `saveDraftPatchSchema` (`lib/editorial/contracts/commands.ts`) validates the patch metadata with `editorialMetadataSchema` (which allows optional scores), `repository.saveDraft` (`lib/editorial/core/repository.ts:916`) stores `revision.metadata = cleanPatch.metadata` verbatim, and `draftCarrySchema` (for `createRevision`) uses the same schema. The ONLY missing piece is the UI: `MetadataForm` in `components/admin/editorial/workspace/DetailsPanel.tsx` renders Description, Category, Build time, Revenue goal, Tools, Audiences, Highlights and Social card inputs — but no scores. The form's `onMetadata` already flows into the autosave (`IdeaWorkspace.tsx:175` → `controller.edit({ metadata })` → `saveDraftAction`), which updates the current working draft IN PLACE (same revisionId, version bump) — so opening v3, setting the four scores and saving updates v3, it does not mint a v4.

## Stories

- [x] `WP113-S1` - Four score inputs in the metadata editor
  - Scope: `components/admin/editorial/workspace/DetailsPanel.tsx`
  - Acceptance criteria:
    - A "Scores" fieldset sits in the metadata form next to the category/build-time/revenue-goal fields, with four inputs: Opportunity, Pain, Timing, Builder confidence.
    - Each input is an integer 0–10; empty means "no score" (the field is omitted, never invented as 0).
    - Pre-filled from the revision's current metadata scores when present.
    - Client-side validation rejects non-integers and out-of-range values with a clear per-field message, and blocks the autosave while invalid (same pattern as the rest of the form: the error summary links to the field, `onMetadata` is not called).
    - A partial set (some scores filled, some blank) is rejected: "Enter all four scores, or leave them all blank." — the schema requires all four when `scores` is present, so a half-scored revision must never be stored.
    - The read-only metadata summary shows the scores ("Opportunity 8 · Pain 3 · Timing 3 · Builder confidence 4") or "None".
    - Existing fields (description, category, build time, revenue goal, tools, audiences, highlights, social card) untouched.
  - Verification:
    - Component tests (jsdom + @testing-library/react + user-event) proving pre-fill, save-with-scores, clear-all-omits, partial rejection, out-of-range rejection, non-integer rejection.
  - Done 2026-11-28: Scores fieldset added after the category/build-time/revenue-goal grid; `parseScoreTexts` derives the `scores` object from the four raw inputs (raw text kept apart from `draft.scores`, which holds the last valid derived scores, so an in-progress or invalid entry never reaches the autosave); `updateScores` merges score errors into the form's error map and only calls `onMetadata` when fully valid; `TextField` gained an optional `inputMode` prop (numeric for score inputs); read-only summary gained a Scores row.

- [x] `WP113-S2` - Panel-saved scores reach the published public row
  - Scope: tests only (no server change — the path already accepts scores; this story proves it)
  - Acceptance criteria:
    - A revision saved with scores through the panel path (`saveDraft` patch) carries them on the revision (`getRevision` returns `metadata.scores`).
    - Saving with scores does NOT mint a new revision: same revision id, version bumped by one (in place).
    - Clearing the scores (all four blank) omits them from the revision again.
    - The panel patch shape (`saveDraftPatchSchema`) parses with scores intact, and the projection (`projectPublicIdeaRow`) copies them to the public row; without scores the row stays unscored.
  - Verification:
    - Repository contract test (both adapters) + publication link tests.
  - Done 2026-11-28: contract test in `tests/editorial/contract/repository-contract.ts` (fork a draft from the submitted snapshot, `saveDraft` a metadata patch with scores 8/3/3/4, assert same revision id + version +1 + `metadata.scores`, then clear and assert `scores` absent); two link tests in `tests/editorial/publication.test.ts` (a `saveDraftPatchSchema` patch carrying scores parses intact and `projectPublicIdeaRow` copies them; a patch without scores leaves the row unscored). The publish half was already proven by WP112's `projectPublicIdeaRow` tests; these two halves plus the link test prove the full chain panel → revision → public row.

## Out of scope

- The "(simulated)" label on the Publish button, the editorial workspace UX pass, the 40+ ideas pipeline hold, the Product Hunt token — untouched.
- No change to the revision model: the autosave updates the working draft in place; `createRevision` ("Edit in a new revision") is unchanged.
- No live-browser verification against production: the panel change only exists after merge + deploy. Editor behaviour is verified by the repo's component tests (jsdom) and the contract tests; the live check (open v3 in the panel, set the scores, save, see them in Details) is a post-merge step for Sir Rulz, listed below.

## Post-merge steps for Sir Rulz (after this PR merges and deploys)

1. Open the Alternatives idea in the admin panel — v3 (`rev_x6gtlt5gonaxjv64pnjk`, "Live v1 · Editing v3").
2. Details tab → Scores: enter Opportunity 8, Pain 3, Timing 3, Builder confidence 4. The draft autosaves in place (still v3, no v4).
3. Confirm Details shows "Opportunity 8 · Pain 3 · Timing 3 · Builder confidence 4".
4. Review the v3 revision items and approve it in the panel (Review tab), then publish v3 (Prepare preview → Publish). `EDITORIAL_READER_COMMIT` is already `840faa8` in both Vercel and Convex (updated 2026-11-28 22:21–22:25), matching the live reader — no env change needed before this publish.
5. Verify live: the Alternatives listing card shows the score bars (Opportunity 8, Pain 3, Timing 3, Builder confidence 4) instead of "Not scored yet", and the detail page shows the SaaS category and the cleaned copy. The thumbnail (WP112 dynamic OG card) and the logged-out public preview are already live from the WP112 deploy.
