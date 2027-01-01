# WP138 · Release reliability

## 1 January 2027 · Setup

03 Engineering started from `dcd100a443ed83c2ea2b7c1cd8a82c3937ee30d8` in `.worktrees/wp138-release-reliability` on `codex/wp138-release-reliability`. The shared checkout has unrelated work. Only the package manifest, lockfile and the three WP records are in scope. The [stories](wp138-stories.md) define the isolated checks.

[CI run 53133789498](https://github.com/jeberulz/weekendmvp/actions/runs/53133789498) stopped at the production audit. A local audit on Node 22.23.1 and npm 10.9.8 reproduced 14 high and six moderate findings, exit 1. A separate JSON report counted 13 high and six moderate. Inspect the actual dependency paths and repeat the gate after installation. Review the pins from #408 and WP122, especially CommonJS loading of ESM parsers, Satori font handling and Convex's exact WebSocket dependency. Keep the deployed data and API contracts compatible with an older frontend if the Next build fails after a backend rollout.

## 1 January 2027 · WP138-S1 scope amendment

The first override-only install passed the production audit but failed a real Cheerio selector with `TypeError: adapter.isTag is not a function`. The patched domutils line dropped the v3 re-export. Both cheerio-select 2.1.0 and css-select 5.2.2 still use it. Product Command Centre authorised one additional file, `patches/domutils+4.1.2.patch`. Restore only the runtime export from domutils' own domhandler dependency using the existing postinstall. Remove the patch when the selector stack no longer needs the re-export or a compatible upstream fix provides it. Require a clean install, audit and selector checks before removal.

## 1 January 2027 · WP138-S1 dependency repair

The production audit now reports zero findings. A clean `npm ci` applied both the existing Keystatic patch and the domutils patch. `npm ls --omit=dev --all` and `npm audit --omit=dev --audit-level=high` passed. No exclusions beyond the CI command, forced fixes or dependency reclassification.

- Kept Convex 1.49.0, authentication, Cheerio 1.2.0 and Satori 0.33.5. Updated the ws pin to 8.23.4 and scoped css-what 8.1.0 and domutils 4.1.2 to Cheerio. Satori now shares fflate 0.7.5 with its font reader.
- Updated gray-matter's js-yaml to 3.15.3 and locked the 4.x consumers to 4.3.3. The lock also selects minimatch 11.0.33 for Keystatic, its required glob and brace dependencies, and semver 7.8.6.
- The separate audit including development dependencies reported 21 findings (one critical in Vite, eight high and twelve moderate). Track development tooling separately. Keep the existing postinstall enabled. Skipping scripts bypasses both patches.

## 1 January 2027 · WP138-S2 isolated verification

The worktree used no service credentials or shared backend. The normal and slim Cheerio entry points passed ESM and CommonJS selector, traversal, mutation, serialization and synthetic scorecard checks on Node 22.23.1 and the declared floor 22.12.0. Additional checks covered XML, feeds, pseudo selectors, Keystatic glob matching, both YAML readers, semver and an in-memory 1200×630 workshop JPEG. A Convex client with the resolved ws transport sent Connect and ModifyQuerySet frames to an ephemeral loopback stub.

The full suite exercises real selectors in `tests/auth/auth-card.test.tsx`, `tests/editorial/card-ratings.test.ts` and `tests/live/delivery.test.ts`. After a clean install, reproduce the original failure case with this check.

```sh
node --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
for (const entry of ['cheerio', 'cheerio/slim']) {
  for (const { load } of [require(entry), await import(entry)]) {
    const $ = load('<section><p class="a" data-id="2">Example</p></section>');
    assert.equal($('section > p.a[data-id="2"]').text(), 'Example');
  }
}
JS
```

App and Convex type checks passed. Lint finished with 43 warnings and no errors. All 14 prompt versions matched the base lock and 231 of 231 ideas passed tag validation. `npm test` passed 7,846 tests with seven skipped. A separate run of nine auth, editorial, membership and Live files passed all 197 tests. The suite logs jsdom canvas warnings, so these checks do not establish visual contrast.

The local `npm run build` generated 548 static pages and `npm run check:server-traces` passed. Next reported existing middleware and partial prefetch configuration notices. The documented selector smoke and Git whitespace checks passed. No Vercel build, deployment, backend call, production data operation or provider send was performed.

### Review and rollback

GitHub CI, the independent 06 compatibility review and the 05 release gate remain outstanding. No schema, API or persisted data contract changed. An older frontend can keep using the same backend interfaces if a later frontend build fails. A live rollout was outside this rehearsal.

Before merge, close the PR to leave main untouched. After integration, revert the integration commit on a fresh branch (use `git revert -m 1 <merge-sha>` for a merge commit or `git revert <squash-sha>` for a squash). Revert the manifest, lock and patch together. Run `npm ci` and repeat the full gate, including the production audit. The original audit failure is expected to return, so hold release until a compatible fix passes. No data restore or migration is required.
