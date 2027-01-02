# WP140 · Development-tooling audit

Branch `codex/wp140-dev-audit` · Work Package · [Registry](../PROJECT_STRATEGY.md)

- [ ] **WP140-S1** Repair the findings that only the development-inclusive `npm audit` reports. Limit runtime changes to `package.json` and `package-lock.json`. Prefer patch and minor updates. A major version needs a compatibility note and working scripts. Keep the WP138 production pins, the domutils patch and the postinstall.
- [ ] **WP140-S2** Establish whether a compatible Convex or ws change removes the WebSocket copy bundled in the Convex Node client. If not, document the remaining risk. Patching or vendoring Convex needs approval from 01.
- [ ] **WP140-S3** Verify from a clean `npm ci` on Node 22. The production audit stays at zero. Run type checks, lint, the full test suite, prompt and tag checks, the build, server traces, whitespace checks and the WP138 selector smoke. Record remaining findings, risks and rollback for independent review.

Exclude app source, schema, CI, Node changes, test changes, audit waivers and moving production packages to development. No production access, merge or deployment.
