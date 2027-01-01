# WP139 · Historical paid Build-Along integrity

Work Package, owner 07, base 823f6b5f. 01 assigned the paid Next routes and signed bridge, workshop checkout, events and queries, tests and runbook together. No schema, generated files, UI, price, free registration, membership or legacy payment changes.

1. Reserve and retry. Two members race for the final seat. Only one succeeds. The same member retrying with another key keeps one hold. Reusing a retired key must never insert a duplicate, even with historical duplicate rows. Other dates cannot mask a valid reservation or purchase.
2. Attach. Only the authenticated owner of the exact live reservation may bind a session. Concurrent sessions cannot replace one another. Only a successfully bound open session can produce a redirect. Reject stolen signatures, wrong mode, expired holds and an already bound session on another order.
3. Settle. A signed paid event atomically takes the owned reserved seat and grants access once. A delayed payment after release or reassignment requires review. A full refund releases only the matching seat and bars replay. Partial refunds preserve access. Test failures, expiry, reordered delivery, unknown sessions and delivery before attachment.
4. Gate. Exercise the actual routes and signed bridge with synthetic identities and provider mocks. Check backend-first and rollback behavior, document recovery without financial actions, and run local CI and isolation checks. 01 coordinates independent reviews. Do not activate sales, invoke real providers, run operational jobs or deploy.
