# WP140 · Development-tooling audit

## 2 January 2027 · Setup

03 Engineering started from `4e75cc85cc8f589b461f27d2d3f11f1b20986480` in `.worktrees/wp140-dev-audit` on `codex/wp140-dev-audit`. The shared checkout has unrelated work and stays untouched. The [stories](wp140-stories.md) define the scope.

## 2 January 2027 · WP140-S1 dependency repair

On Node 22.23.1 and npm 10.9.8 the baseline reproduced zero production findings and 21 in the full `npm audit` (1 critical, 8 high, 12 moderate). Both audits now report zero, without waivers or reclassified packages.

| Package | Before | After | Note |
|---|---|---|---|
| vite | 8.3.1 | 8.3.8 | Patch. Cleared the critical finding |
| vitest and `@vitest/*` | 4.1.11 | 4.1.12 | Patch |
| typescript-eslint stack | 8.66.0 | 8.73.0 | First release outside the affected range |
| brace-expansion 1.x | 1.1.18 | 1.1.22 | Patch, under ESLint |
| semver 6.x | 6.3.1 | 6.3.2 | Patch, under Babel and ESLint plugins |
| puppeteer-core | 24.43.1 | 25.19.0 | Major. Removes extract-zip, proxy-agent, get-uri, basic-ftp, ip-address and zod 3 |
| glob | 13.0.0 | 15.0.21 | Major. Every 13.x and 14.x release is affected |

**puppeteer-core.** extract-zip has no fixed release, so the chain needs a major version. 25.19.0 is one major from the old version. npm suggested 26.3.0, which also changes click and keyboard behaviour. Version 25 needs Node 22.12 or later, which matches `engines`. Its `executablePath()` returns a Promise, so `npm run test:visual` failed to launch without `CHROME_PATH` until the approved `await`. `scripts/keystatic-smoke/run.mjs` passes a string path and needs no change.

**glob.** No tracked file imports glob. ESM and CommonJS loading both work. Removing the unused dependency is a possible follow-up.

**Production tree.** The lockfile changes two entries that production also uses. source-map-js moves from 1.2.2 to 1.3.0 because postcss 8.5.35 needs it. Next and Tailwind share that copy. Keystatic keeps minimatch 11.0.33, now hoisted to the top level. All WP138 pins are unchanged.

**npm 10 resolver crash.** Resolving vitest 4.1.12 makes npm 10.9.8 fail with `Cannot read properties of null (reading 'edgesOut')` in its peer resolver. The vitest entries were resolved with `npm install --package-lock-only --legacy-peer-deps`, followed by a plain `npm install`, which restored the peer entries. A later plain install leaves the lockfile unchanged and `npm ci` is unaffected. Expect the same crash when vitest is next updated with npm 10.

## 2 January 2027 · domutils patch defect from WP138

The WP138 patch inserted its line at the top of the file. Running `npm install` twice in one tree applied it twice and reported success. Every Cheerio import then failed with `Duplicate export of 'isTag'`. This reproduced on the `4e75cc85` manifest, lock and patches. `npm ci` was always correct, so CI did not show it. The line now sits between two existing exports and repeated runs keep exactly one copy.

**After pulling this change, run `npm ci` once in every existing tree.** A plain `npm install` over the old patch still leaves two exports and reports success. The WP138 removal conditions still apply. `vercel.json` sets no install command, and whether Vercel reuses a cached `node_modules` was not checked. No app route, component or Convex function imports Cheerio.

## 2 January 2027 · WP140-S2 Convex WebSocket

No compatible release removes the bundled copy. Convex 1.49.0 bundles ws 8.21.0. The latest release, 1.52.0, still bundles 8.23.1, below the 8.23.4 needed for the two ws advisories published on 31 December 2026. Overrides cannot reach a bundled copy and `npm audit` does not see it. From 1.50.0 Convex also changes what happens when a scheduled mutation cancels itself, so an upgrade needs its own review. Convex stays at 1.49.0.

The copy lives only in the Node entry for `ConvexClient`. A loopback test on Node 22.23.1 used Node's own WebSocket by default and reached the bundled copy only after the global was deleted. No tracked code constructs `ConvexClient`. Server code uses `ConvexHttpClient` and the browser uses `ConvexReactClient`. The dormant code is present in some built server chunks. The remaining risk is low. It needs a runtime without a global WebSocket, new code that opens a `ConvexClient`, and a malicious or compromised Convex endpoint. Recheck when Convex bundles ws 8.23.4 or later.

## 2 January 2027 · WP140-S3 verification

Checks ran on the final tree after a clean `npm ci`, with no environment file, credentials or shared backend.

| Check | Result |
|---|---|
| `npm audit` and `npm audit --omit=dev --audit-level=high` | Zero findings |
| `npm ls --all` | Exit 0 |
| App and Convex type checks | Passed |
| Lint | 0 errors, 43 warnings, same as WP138 |
| All 17 groups in `npm test` | 7,876 passed, 7 skipped, 0 failed |
| Prompt versions and idea tags | 14 match, 231 of 231 pass |
| Build and server traces | 548 pages, passed |
| WP138 Cheerio selector smoke | Passed on Node 22.23.1 and 22.12.0 |
| Visual script with `CHROME_PATH` unset | Launches Chrome 159 |

The test groups ran in two parallel lanes instead of one serial `npm test`. An earlier run with three lanes failed for two reasons: the double patch above, and timeouts while other work used the machine. Every group passed on the clean tree.

**Visual references have drifted.** A single run of `/dare` captured both widths but did not match the references. The pages are 30 pixels taller. Puppeteer 24.43.1 and 25.19.0 gave pixel-identical captures with the same Chrome, so this update did not cause it. The other routes and the Keystatic smoke were not run.

### Review and rollback

GitHub CI, the 06 compatibility review and the 05 release gate remain outstanding. No app source, schema, API or stored data changed. No production access, merge or deployment took place.

Before merge, close the PR. After merge, revert the integration commit on a fresh branch, keeping the manifest, lockfile, patch and visual script together, then run `npm ci` and the gate. The 21 development findings and the double-patch defect would return. Production audit results would not change.
