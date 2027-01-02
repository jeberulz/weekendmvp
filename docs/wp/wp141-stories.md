# WP141 · Dashboard ticket lookup

Work Package, owner 07, base `f2366f88fb03790296d317cfe6ab110279d4010a`. Scope is `convex/live/workshopQueries.ts`, its tests, these records and the [runbook](../live/STRIPE_SETUP.md).

**Problem.** `myStatus` reads a member's first 20 paid orders for the event, then skips the invalid ones. With 20 invalid historical orders ahead of it, a valid ticket is never read and the dashboard shows nothing. The pending lookup has the same window.

1. **Reproduce.** Synthetic records show a valid ticket, and a valid hold, hidden behind 20 invalid orders.
2. **Fix.** Every valid owned ticket or hold is found, whatever the number of invalid orders. Reads stay bounded. Paid still takes priority over pending, and the oldest valid order is still the one shown.
3. **Keep the guards.** Access still needs the member's own seat, a matching order in the right status, a November price and one unique session in the right mode. Refunded orders, lapsed holds and another member's order never show. Malformed inventory elsewhere does not hide a valid ticket.
4. **Gate.** Focused tests, membership and free-workshop isolation, type checks, lint, `npm test`, build and the production audit.

Out of scope: schema changes, repair or inspection of real orders, paid sales, free workshops, membership, live Stripe, merge and deployment. Stop and report to 01 if the fix needs any of them.
