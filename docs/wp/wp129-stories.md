# WP129 · Newsletter archive

Work Package on `codex/wp129-newsletter-archive`, registered in [Project Strategy](../PROJECT_STRATEGY.md). A public Beehiiv issue should appear on the next archive refresh without a Convex write or site deployment.

- [x] WP129-S1 · Read public issues from Beehiiv
  - Scope covers the server reader in `lib/newsletter-archive.ts` and tests in `tests/home`.
  - Use one bounded metadata request per refresh with the existing credentials. Only expose public Weekend MVP web issues whose publication time has passed. Return up to six newest issues. Check visibility, URLs, ordering, time boundaries, unavailable credentials and provider failures.
- [ ] WP129-S2 · Update the newsletter page and verify the reader journey
  - Scope covers `app/newsletter`, signup copy in `components/newsletter`, the obsolete seed reminder in `scripts/publish-newsletter.mjs`, focused tests and these docs.
  - Keep signup and old issue URLs. Serve the recent list and matching structured data from the hourly cache. Always link to the full Beehiiv archive. Remove the old count and unverified schedule. Verify rendered output, failure mode, responsive layout, local production build and standard checks.

No account, subscription, sending, deployment, backend or data changes. The public index needs no imports, background jobs or per-issue copies.
