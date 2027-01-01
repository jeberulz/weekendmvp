# WP138 · Release reliability

Branch `codex/wp138-release-reliability` · Work Package · [Registry](../PROJECT_STRATEGY.md)

- [x] **WP138-S1** Repair the production dependency audit. Limit runtime changes to `package.json`, `package-lock.json` and a single `isTag` re-export in `patches/domutils+4.1.2.patch`. Keep Node 22, npm 10, the existing Convex and authentication contracts and the Keystatic patch. Use compatible targeted resolutions. Check a clean `npm ci`, the dependency tree and `npm audit --omit=dev --audit-level=high` without waivers.
- [x] **WP138-S2** Verify compatibility in isolation. Exercise affected parsers, WebSockets and image generation with synthetic input. Run app and Convex type checks, lint, the full test suite including Live, auth, membership and editorial, prompt and tag checks, the local Next build, server traces and whitespace checks. Record results, remaining risks and rollback for independent review.

Exclude source, schema, product, billing, CI and Node changes. No production access, service activation, publishing, merge or deployment.
