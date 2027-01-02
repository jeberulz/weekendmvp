# WP141 · Dashboard ticket lookup

## 2 January 2027 · Setup

07 started from `f2366f88fb03790296d317cfe6ab110279d4010a` in `.worktrees/wp141-dashboard-ticket-lookup` on `codex/wp141-dashboard-ticket-lookup`. The shared checkout has unrelated work and stays untouched. The [stories](wp141-stories.md) define the scope.

The 20-order window exists only in `myStatus`. Checkout and settlement in `workshopCheckout.ts` and `workshopEvents.ts` look for any conflicting order without a fixed window, so they are unaffected.

## 2 January 2027 · S1 reproduction

Against the original code, a valid paid ticket showed with 19 invalid paid orders ahead of it and disappeared with 20 and with 75. A valid pending hold disappeared behind 20 invalid pending orders. All records were synthetic, in an isolated Convex store.

## 2 January 2027 · S2 and S3 fix

A valid ticket needs the member's own seat, and an event has only 20 seat numbers. `myStatus` now reads those seat numbers and then the order behind each seat the member holds. It no longer reads a window of the member's orders, so invalid orders cannot hide a valid one. The existing indexes cover this.

**Reads.** A member without a paid or pending order costs two order lookups and no seat lookups, as before. Otherwise each status costs at most 20 indexed lookups of up to two rows, one order per seat the member holds and up to two rows per session check. The number of orders no longer matters.

**Access rules.** Unchanged from WP139. The order status was previously guaranteed by the index and is now checked directly, so a refunded order whose seat is still marked taken stays hidden. The member's ownership of the seat is checked before its order is read.

Each of the ten conditions in the lookup was removed in turn, and at least one test failed every time. That check first exposed missing tests for seat ownership and seat status, which were added.

## 2 January 2027 · S4 gate

On Node 22.23.1 after a clean `npm ci`:

- 38 tests passed in `convex/liveWorkshopCheckout.test.ts`, 14 of them new. Three of the new ones failed on the original code. The other 11 pin existing access rules and passed on both versions.
- `CI=true npm test` passed 7,894 tests. Its six skipped built-page tests passed separately after the build.
- 383 membership isolation tests passed. For workshop isolation, `vitest run convex/live` passed 75 tests, including the free booking, admin and subscriber suites. `npm run test:live` passed 95 Vitest tests and both Stripe isolation tests, which use Node's own runner.
- App and Convex type checks passed. Lint reported the 43 existing warnings, none in the changed files.
- The build generated 548 pages and the server trace check passed. The production audit reported zero findings. Prompt versions, idea tags and whitespace checks passed.

**Not checked.** How many real orders are affected is unknown. No production data, live Stripe, customer contact, merge or deployment was involved. Hosted CI and independent review by 06 and 05 are pending.

**Limits.** A member whose own order or seat record is inconsistent still sees no ticket and needs operator review. The [runbook](../live/STRIPE_SETUP.md#historical-order-conflicts) covers what to check.

**Rollback.** Revert the commit and deploy Convex through the normal process. The query keeps the same arguments and result, so the frontend works with either version. There is no data to roll back.
