# WP139 · Historical paid Build-Along integrity

Work Package, owner 07, base 823f6b5f. 01 assigned the paid Next routes and signed bridge, workshop checkout, events and queries, tests and runbook together. No schema, generated files, UI, price, free registration, membership or legacy payment changes.

1. Reserve and retry. Two members race for the final seat. Only one succeeds. The same member retrying with another key keeps one hold. Reusing a retired key must never insert a duplicate, even with historical duplicate rows. Other dates cannot mask a valid reservation or purchase.
2. Attach. Only the authenticated owner of the exact live reservation may bind a session. Concurrent sessions cannot replace one another. Only a successfully bound open session can produce a redirect. Reject stolen signatures, wrong mode, expired holds and an already bound session on another order.
3. Settle. A signed paid event atomically takes the owned reserved seat and grants access once. A delayed payment after release or reassignment requires review. A full refund releases only the matching seat and bars replay. Partial refunds preserve access. Test failures, expiry, reordered delivery, unknown sessions and delivery before attachment.
4. Gate. Exercise the actual routes and signed bridge with synthetic identities and provider mocks. Check backend-first and rollback behavior, document recovery without financial actions, and run local CI and isolation checks. 01 coordinates independent reviews. Do not activate sales, invoke real providers, run operational jobs or deploy.

## Review follow-up at 464d9a24

5. A December lookup cannot grant November access, even if the stored order and signed metadata agree. The two November prices remain valid. Verify the Stripe expansion request.
6. A verified full refund must revoke access despite a historical price label change. Require an unambiguous match on the session, mode, event, order and seat. Never release another buyer's reservation.
7. Reproduce competing historical reservations for one owner and event. Neither may settle while ownership is ambiguous. A valid existing purchase must survive a conflicting pending order.
8. Reject malformed inventory before allocating or recounting. Never truncate extra rows into an apparently valid tally. Verify rollback and operator escalation.
9. Duplicate tally rows must hide availability and block allocation without blocking a verified refund or obscuring an unrelated valid ticket. Exercise the signed route and verify committed revocation after a retry response.
