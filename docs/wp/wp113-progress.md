# WP113 Progress - Editable score fields in the panel metadata editor

Branch: `marley/panel-score-fields-wp113`
Lane: Work Package
Status: Implemented and verified — draft PR #381 open (https://github.com/jeberulz/weekendmvp/pull/381), commit `dc15177`. 6 files changed (+443/−1). No `engine/pain/review/` records in the push. Do NOT merge, deploy, or create a preview deployment. Note: main moved during the work (PR #380, Codex WP104, merged — main is now `9e9a181`); WP104 touched none of these files (landing-AI area only), so the branch was created from current main and the diff is exactly the WP113 change.

## 2026-11-28 - Scoping (coordinator)

- Main re-checked: `840faa8` (WP112 merged, PR #379). Branch `marley/panel-score-fields-wp113` created from it. Local checkout had WP112 changes as uncommitted (push-files does not update the local git index); reset the tracked files to origin/main to get a clean branch. The untracked `engine/pain/review/*.json` records were left untouched and are never in any push manifest.
- Root cause verified by reading the code (not re-investigated from scratch): the panel already accepts scores end to end — `saveDraftPatchSchema` validates the patch metadata with `editorialMetadataSchema` (which allows optional `scores` since WP112), `repository.saveDraft` stores `revision.metadata = cleanPatch.metadata` verbatim, and `draftCarrySchema` (for `createRevision`) uses the same schema. The ONLY missing piece is the UI: `MetadataForm` in `DetailsPanel.tsx` renders Description, Category, Build time, Revenue goal, Tools, Audiences, Highlights and Social card inputs — but no scores.
- Save path verified: `IdeaWorkspace.tsx:175` wires the form's `onMetadata` into `controller.edit({ metadata })`, which autosaves via `saveDraftAction` with a patch containing `metadata`. `repository.saveDraft` guards that the revision is a non-discarded draft AND `idea.workingRevisionId === revision.id`, then stores the metadata and bumps the version. So editing the current working draft (v3) updates it IN PLACE (same revision id, version +1) — it does NOT mint a v4. `createRevision` ("Edit in a new revision") is only used when the current draft is frozen/approved. No redesign of the revision model needed.

## 2026-11-28 - Implementation

### WP113-S1 — Four score inputs in the metadata editor (done)
- `components/admin/editorial/workspace/DetailsPanel.tsx`:
  - New `SCORE_FIELDS` (opportunity / pain / timing / builder_confidence with labels), `ScoreTexts` (raw input per field; empty string = no score), `toScoreTexts` (metadata scores → input text) and `parseScoreTexts` (raw texts → `{ scores?, errors }`).
  - `parseScoreTexts` rules: each non-empty value must match `/^\d+$/` (whole number) and be 0–10; all four filled or all four blank — a partial set is an error on each blank field ("Enter all four scores, or leave them all blank."), so a half-scored revision is never stored. Empty means the `scores` key is omitted (deleted), never invented as 0.
  - `MetadataForm` holds `scoreTexts` apart from `draft.scores` (which keeps the last valid derived scores), so an in-progress or invalid entry never reaches the autosave. `updateScores` merges score errors into the form's error map (same `Errors` map, paths `scores.<key>`, so the error summary links to the field) and only calls `onMetadata` when fully valid. The existing `update` also merges score errors, so a score error blocks saving other fields too.
  - New "Scores" fieldset after the category/build-time/revenue-goal grid: four inputs in a 2-column grid, hint "Four research scores, 0–10 each. Enter all four, or leave them all blank for no score. They appear on the listing card once published."
  - `TextField` gained an optional `inputMode` prop (`"numeric"` for score inputs; `maxLength={3}` so "8.5" and "100" can be typed fully and the validation — not silent truncation — rejects them).
  - `MetadataSummary` (read-only) gained a Scores row: "Opportunity 8 · Pain 3 · Timing 3 · Builder confidence 4" or "None".
  - Existing fields untouched.

### WP113-S2 — Panel-saved scores reach the published public row (done, tests only)
- Contract test in `tests/editorial/contract/repository-contract.ts` ("a metadata patch with scores stores them on the working draft, in place"): fork a draft from the submitted snapshot (the imported revision is kind "submitted", read-only for `saveDraft`), `saveDraft` a metadata patch with scores 8/3/3/4, assert same revision id + version +1 + `metadata.scores` equal; then clear (all four blank) and assert `scores` is absent from the metadata. Runs on both adapters.
- Link tests in `tests/editorial/publication.test.ts`: a `saveDraftPatchSchema` patch carrying scores parses intact and `projectPublicIdeaRow` copies them to the public row; a patch without scores leaves the row unscored. (The publish half was already proven by WP112's `projectPublicIdeaRow` tests; these two halves plus the link test prove the full chain panel → revision → public row.)

## Stories

- [x] WP113-S1 - Four score inputs in the metadata editor
- [x] WP113-S2 - Panel-saved scores reach the published public row (tests only)

## Verification

- `npx tsc --noEmit`: 0 errors.
- eslint on changed files: clean (exit 0). Two `_scores` unused-var warnings from the first draft of the tests were fixed by replacing the destructure-omit pattern with an explicit `delete` (`const unscored = { ...metadata }; delete unscored.scores;`).
- Tests (all green, per-story): details-panel 8 (new, jsdom + @testing-library/react + user-event — pre-fill, read-only summary with/without scores, save-with-scores, clear-all-omits, partial rejection, out-of-range rejection, non-integer rejection), publication 4 (2 WP112 + 2 new link tests), contract fixture-adapter 43, contract partitioned-adapter 43. The four affected files together: 98 passed.
- Test-debugging note (worth recording): the first run of the new UI tests failed 6/8 — NOT a component bug. @testing-library/react does not auto-cleanup in this vitest setup (globals off), so renders accumulated across tests in the same file and later tests queried stale elements (one input showed the previous test's "8.5"). Fixed by adding explicit `afterEach(() => cleanup())` to the test file. Also: jest-dom matchers (`toHaveValue`) are NOT set up in this repo — assert on the input's `.value` directly; and `user.type("")` throws in user-event v14, so the fill helper skips empty values. The error text for a score field appears twice (per-field `<p>` + error summary `<ul>`), so the tests assert on the field error by id (`meta-scores-<key>-error`).
- Full editorial suite (`npm run test:editorial`): two runs — 326 passed / 1 failed (27 skipped) then 349 passed / 1 failed (4 skipped). The single failure in both runs is the known CPU-contention timeout flake: `tests/editorial/private-engine-cli.test.ts` ("deep-audits ignored private files with a standalone manifest row", ~7s timeout) and, in the second run, `tests/editorial/runtime/workflow-actions.test.ts` ("the review, approval and release journey") — both in the WP110/WP111/WP112 known-flake list, both unrelated to this change (neither touches DetailsPanel or scores). Both files pass alone (8/8). Zero assertion failures.
- `npm run build`: GREEN (exit 0, "Compiled successfully in 79s", 504/504 static pages).
- Live-browser verification: NOT done and NOT claimable — the panel change only exists after merge + deploy. Editor behaviour is verified by the component tests (jsdom) and the contract tests. The live check is a post-merge step for Sir Rulz (open v3, set the four scores, save, see them in Details) — see `docs/wp/wp113-stories.md` "Post-merge steps".
