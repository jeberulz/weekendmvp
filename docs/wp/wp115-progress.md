# WP115 progress

Program lane. Existing discovery and approved-record imports are compatibility requirements. Research artifacts are private. No production release, customer messaging, schedule or charge authorized.

## Interactive pilot

A supplied brief produced a persisted evidence decision, structured draft and four build prompts. A fresh critic requested one repair. The repaired revision passed the critic and the deterministic writer gate. A second live intake ended in a specific evidence hold. Private working records, sources, drafts, critiques, receipts and test logs stay in ignored local storage.

An isolated anonymous Convex deployment on loopback port 3580 and Next on 3582 served the real private panel. Initial import exposed a digest difference after source text normalization. Hashing the parsed editorial envelope fixed the import. Immediate retry returned the same candidate, revision and artifact. A synthetic slug collision and repeat recovered their conflict receipt. Real authenticated requests served the draft and anonymous requests received 404. Chrome at 390 × 844 and 1440 × 1000 displayed the preview, prompts, original wording and research details with no horizontal overflow.

## Outstanding gates

The private review workspace reports protocol 1, the expected loopback backend and a null commit. A separate pinned loopback deployment exercised the release worker as recorded below. Protected hosted staging still needs an owner deployment and its matching isolated backend. Human blind judgments and actual editor minutes also remain open.

The owner explicitly kept the unattended inference worker gated. F1, the F2 selected-file execution path and G recurring preparation await that decision and subsequent dependency gates. No runtime benchmark or shadow weeks were claimed.

Independent review found that a second excerpt from a previously cited document was missing from the panel, retrieval failures were hidden and the independence check could accept duplicate opening excerpts. The panel now exposes each archived finding with its context, location and URL plus outcomes for every attempted page. The opening checks its actual cited pair. URL validation rejects credential-bearing or unsupported addresses before collection. The original pilot receipt still identifies the same revision.

## Verification on this branch

The root and Convex TypeScript checks passed. ESLint finished with zero errors and 44 warnings. The production build generated 506 static pages and the three server trace checks passed. All configured test suites passed across runs. During the initial concurrent run two Convex tests hit the five-second timeout. Both affected files passed on retry, then the complete single-worker Convex suite passed. The source, composition, review, ingest and receipt coverage includes real command and panel entry points.

Local reader probes for the private pilot returned 404 on both the detail and direct image routes. The listing and sitemap each returned 200 and excluded the candidate. Protected managed publication, positive image fallback after release and rollback still require the separate staging gate.

The owner retained the pilot after reviewing its private revision. An additional real route probe found the dynamic social image generated a card from the URL slug for a private draft. The earlier direct-image probe did not exercise this handler.

### Repeatable reader check

Run with Node 22 against loopback or the immutable protected staging reader. The read-only command verifies the reader identity before probing the supplied slug. It checks anonymous detail, the anonymous Convex editorial listing, sitemap and generated PNG. For a protected Vercel reader, supply its bypass through the local EDITORIAL_STAGING_BYPASS_SECRET environment variable.

    node --experimental-strip-types scripts/editorial-check-staging.mjs --origin READER_ORIGIN --backend EXACT_CONVEX_ORIGIN --commit FULL_GIT_SHA --slug IDEA_SLUG --phase private

After staging release, replace the final option with `--phase released --hash APPROVED_REVISION_SHA256`. Repeat after rollback with the restored revision’s hash. The private editorial preview and the visible signed-in library are separate checks.

### Local release and rollback rehearsal

A disposable Convex backend and Next reader ran the managed release worker at code commit `1909496e`. A synthetic supplied brief went through import, authenticated claim verification, review, approval and private staged preview. Anonymous callers could not read the staged preview. The original owner-reviewed candidate stayed in its private workspace.

| Operation | Observed on loopback |
| --- | --- |
| Incorrect reader commit | The worker refused activation. Anonymous detail and generated image returned 404. Listing and sitemap excluded the slug. |
| Publish and revise | Two distinct approved revisions reached succeeded. Each anonymous detail rendered its own artifact hash and each generated image returned PNG. Listing and sitemap included the slug. |
| Restore the earlier revision | The command refused rollback before a fresh audit. The authenticated audit checked the saved source receipts, claim excerpts and markup. The worker then restored the first revision and the public reader returned its exact previous hash. |
| Withdraw | The worker verified removal. The detail and generated image returned 404 and the listing and sitemap excluded the slug. |

The first local run exposed the missing supplied-idea audit. During the repeat, the worker retried after reader startup and recovered after a cold route compilation. Private logs retain the actual worker outcomes. The disposable release switch was turned off after withdrawal.

The hosted staging gate remains open. Its operator must deploy the reader and matching backend and run the same probes against that immutable build. Production publication and the unattended preparation worker require separate owner decisions.

Both TypeScript projects passed. ESLint reported zero errors and 44 warnings. The production build generated 506 static pages and all three server trace checks passed. The configured test groups passed across runs. Two timing-sensitive cases in the engine and home suites passed on retry. Regression tests cover anonymous reader identity, image visibility, archive integrity, stale hashes, changed source excerpts and authenticated audit access.
