# WP139 · Paid Build-Along integrity

## 1 January 2027 · Intake

Isolated branch `codex/wp139-paid-workshop-integrity` at `823f6b5f913a553bdd238be09f9bac48c04e61ce`. The root checkout has unrelated edits. WP138 is the baseline. WP126–137 free workshops remain separate.

Inspection found unconditional payment after failed seat acquisition, nonterminal refunds, replaceable attachment, discarded attachment results, unscoped first-row status reads and reuse of nonunique retired keys. The existing order, seat and count indexes support transactional checks without a migration. The old Next routes ignore negative bridge results, so a mixed-version deployment must fail closed for unsafe calls.

## 1 January 2027 · Implementation

- S1. Event-scoped order checks, immutable original key, bounded duplicate detection and transactional hold reuse. A retired key returns INVALID_REQUEST. A fresh key can start a new order after release. No retry cuts short the 30-minute delivery grace.
- S2. Only an authenticated, verified owner can bind the exact pending reservation. One session wins and cannot move between orders. Next retrieves the winner on retry, checks the provider response and requires positive attachment before returning a URL. The configured November window is over and the optional next date has no separate inventory. Both reject new checkout.
- S3. Payment needs the unique bound session, matching metadata, price, owned seat and a valid settlement window. The dashboard checks the actual seat and unique session. Failure and expiry release only pending holds. Partial refunds preserve access. A full refund is terminal. Unknown, ambiguous or late payments return a redacted retry error for operator review. No automatic financial action.
- S4. The [paid runbook](../live/STRIPE_SETUP.md) covers the booking trace, release conditions, manual review and rollback. Old checkout and webhook calls fail closed during backend-first rollout. A new frontend cannot invoke the versioned action on an old backend. Plan for failed deliveries during a mixed-version interval and verify provider retries after recovery. No migration, schema edit or repair of historical data.

## Local evidence

On Node 22.23.1, npm ci applied both locked patches. Before implementation, the four new defect regressions failed and both original hold tests passed. After implementation, 25 focused tests passed across convex/liveWorkshopCheckout.test.ts and tests/live/webhook-route.test.ts. They include a final-seat race, overlapping attachments, cross-event status, delayed and duplicate delivery, pre-attachment payment and refund, and a signed route-to-Convex round trip. Synthetic identities, Stripe SDK test signatures, mocked provider calls and convex-test were used. No operational reconciliation or external transaction.

App and Convex type checks passed. Lint reported 43 existing warnings and no errors. The production dependency audit reported zero findings. All 14 prompts matched and 231 ideas passed tag validation. The full npm test gate passed 7,862 tests including security and Live, with seven skipped. The CI-only prompt check and six built HTML tests passed separately with CI=true and CHECK_BUILT_GUIDE=1 respectively. The membership isolation run passed 383 tests. The local Next build generated 548 pages and server traces passed. Git whitespace checks passed. Existing jsdom canvas and Next middleware notices remain.

Independent 06 and 05 reviews and hosted CI are pending. No provider, deployed-backend or historical-data verification. The dashboard guard cannot revoke an already shared meeting URL. The provider delivery history is the recovery record, so persistent failures need owner attention before retries end. No preview, merge or deployment is part of this work.

## 1 January 2027 · Independent review intake

06 reported four additional historical data cases at 464d9a24. 01 assigned S5–S8 in the existing paid paths, plus Stripe expansion verification. No data changes or additional storage authorized.

## 1 January 2027 · Review repairs

- S5. The isolated catalogue permits only the November early and regular lookups for November. Checkout, attachment, settlement and dashboard access enforce this. The paid webhook requests `line_items` and `payment_intent.latest_charge`. The SDK exposes the price on the line item. A mock checks both expansion paths.
- S6. A verified full refund requires the unique session, order, seat number, event and mode. A changed price label cannot prevent revocation. The mutation frees a seat only when its order and owner still match. Conflicting immutable identifiers require urgent review because access may remain active.
- S7. Settlement checks other pending and paid orders belonging to the same member and event within the payment transaction. Competing holds cannot both settle. A previously valid ticket remains visible during a conflict.
- S8–S9. Allocation and recount validate the numbered pool before using it. Availability reads check up to 21 seat rows and two tally rows instead of trusting a single cached document. Duplicate numbers, extra or missing seats and duplicate counters block allocation. An unverifiable count returns unknown. Existing valid tickets are checked independently. A verified refund against ambiguous inventory commits revocation, preserves the seat rows and counts, invalidates the Next cache and requests retry. The [runbook](../live/STRIPE_SETUP.md#historical-order-conflicts) describes escalation and recovery after an independently approved repair.

Ten new checks failed against 464d9a24 before S5–S8. The additional duplicate-counter test reproduced a rolled-back revocation during S9. Both duplicate-counter and duplicate-seat tests now confirm the persisted refunded state after two HTTP 500 deliveries. All 39 focused tests passed with isolated Convex data and provider mocks. No historical rows were examined or repaired.

### Revised local gate

Both type checks passed. Lint finished with 43 existing warnings, none in the changed paths. CI=true npm test passed 7,877 tests including 353 security checks and the Live suite. The six skipped built-page cases passed separately with CHECK_BUILT_GUIDE=1 after the local build generated 548 pages. Server traces, 383 membership isolation tests, the production audit (zero findings), 14 prompt versions, all 231 idea tags and Git whitespace checks passed.

Both GitHub reviewers had no actionable findings at 464d9a24. The revised commit still requires hosted checks and independent re-review. No live Stripe requests, historical repair, sends, reconciliation jobs or releases were performed.
