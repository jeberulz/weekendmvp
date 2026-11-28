# WP110 Stories - Checks not required for non-engine ideas

Branch: `marley/pain-engine-checks-manual-origin`
Lane: Work Package
Registry: `docs/PROJECT_STRATEGY.md`
Definition of done: A manual-origin (Pain Engine) editorial idea with no checks has no "Checks have not run" blocker and can be approved when everything else is met; engine-origin ideas are unchanged (checks must run and be current); the Quality panel disables "Run checks" with the reason and shows checks as not applicable instead of "not run"; all required checks green; draft PR open for Codex review.

## Background — the catch-22

The three Pain Engine ideas submitted 2026-11-28 (`idea_smgigzcnudylhj3z2cfg`, `idea_gtej7sq3kjkh23zdufbp`, `idea_q6hfj2gbilhylr4i76gz`) landed as private candidates with origin `"manual"` and verificationAuthority `"none"` (see `convex/editorial/ingest.ts` ~line 42; `lib/editorial/core/repository.ts:657`: origin is `"manual"` unless the producer is `"engine"`). The engine-artifact policy checks (`engine-artifact-v2-2026-10-03`) cannot run on them: `convex/editorial/checkInputs.ts` `load` fails `PRECONDITION_FAILED` ("Only a validated engine idea can run this policy.") unless `idea.origin === "engine"` AND an `editorial_engine_records` row exists. Pain Engine submissions write to `editorial_pain_engine_records`, not `editorial_engine_records`. So the in-panel "Run checks" button silently does nothing, and the "Checks have not run on this revision yet." blocker (`lib/editorial/domain/eligibility.ts` ~line 63, via `checksCurrent` in `lib/editorial/core/derive.ts` ~line 258) can never clear. Approval AND release both gate on `derived.checksCurrent` (`lib/editorial/core/rules.ts:42`, `worker.ts:180`, `repository.ts:1831`), so the three ideas could never be approved or published without this fix.

## Stories

- [ ] `WP110-S1` - Checks applicability in deriveRevision
  - Scope: `lib/editorial/core/derive.ts`, `lib/editorial/contracts/views.ts`
  - Acceptance criteria:
    - `deriveRevision` computes `checksApplicable = idea.origin === "engine"` (the same origin test `convex/editorial/checkInputs.ts` uses).
    - `checksCurrent` is true when checks do not apply (`!checksApplicable`), otherwise it still requires checks to have run and be current (`checkViews.length > 0 && every check current`).
    - The single `checksCurrent` value flows to every gate that reads `derived.checksCurrent` (approval eligibility via `deriveIssues`, `approvalValidity` in `rules.ts`, the release worker, the repository rollback precondition) — no gate is changed individually.
    - The derived view exposes `checksApplicable` on `view.policy` so the UI can render "not applicable" honestly instead of "current".
    - A code comment records the rationale: Pain Engine ideas are already validated by the fail-closed server-side submission (`validateAndImportPainEngine`) plus the human review (verify claims, attest, approve); the engine-artifact policy checks are an engine-origin validation that does not apply to them. This is a scope fix, not a weakening of the engine path.
  - Verification:
    - Contract tests: (a) manual-origin idea with no checks → `checksCurrent` true, no "Checks have not run" blocker, `canApprove` when everything else is met; (b) engine-origin idea with no checks → blocker present, cannot approve; (c) engine-origin idea with stale checks → blocker present.
    - `npm run typecheck`

- [ ] `WP110-S2` - Quality panel: disable Run checks, show not applicable
  - Scope: `components/admin/editorial/workspace/QualityPanel.tsx`, `components/admin/editorial/workspace/IdeaWorkspace.tsx`, `components/admin/editorial/workspace/ReleasePanel.tsx`, `components/admin/editorial/workspace/ReviewControls.tsx`
  - Acceptance criteria:
    - When checks do not apply (`origin !== "engine"`), the "Run checks" button in the Quality panel is disabled with the reason (the existing "Only a validated engine idea can run this policy." text) instead of silently doing nothing.
    - The Quality panel shows checks as not applicable rather than "not run" / "out of date" for a non-engine idea.
    - The Release panel and the approve dialog's Checks line show "Not applicable" instead of "Current" for a non-engine idea, so the UI never claims checks ran when they did not.
    - Engine-origin ideas render exactly as before.
    - No emoji or text-symbol icons; reuses existing UI patterns and classes.
  - Verification:
    - Existing workspace UI tests pass (`tests/editorial/ui/`).
    - `npm run build`
    - `npm run lint`

## Out Of Scope

- E7 activation, releases, publishing, or any change to the release switch or reader commit.
- The checks policy itself (`engine-artifact-v2-2026-10-03`) and how engine-origin ideas are checked.
- The three already-submitted Pain Engine drafts (no re-submission, no production data change).
- The verify-claim code (WP108 / PR #356, already merged) except where this fix genuinely intersects it.
- Rollback of a non-engine idea still requires a fresh engine audit run within 10 minutes (`worker.ts`, `repository.ts` rollback preconditions read `checksRunAt`, which stays null when checks never ran). That is a known follow-up, not this WP: rollback is unreachable until an idea is live, and no idea is live yet.

## Notes

- `IdeaOrigin` is `"engine" | "legacy" | "manual"` (`lib/editorial/contracts/views.ts:21`). Legacy ideas are also non-engine, so they get the same not-applicable treatment — consistent, since the policy cannot run on them either.
- `RevisionRecord.origin` is also `"manual"` for a Pain Engine submission (`lib/editorial/core/repository.ts`: `origin: legacy ? "legacy" : submission.producer === "engine" ? "engine" : "manual"`), but applicability is keyed on `idea.origin` to match `checkInputs.ts` exactly, including for later editor revisions (origin `"editor"`) of a manual-origin idea.
