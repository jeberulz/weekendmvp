# WP138 · Release reliability

## 1 January 2027 · Setup

03 Engineering started from `dcd100a443ed83c2ea2b7c1cd8a82c3937ee30d8` in `.worktrees/wp138-release-reliability` on `codex/wp138-release-reliability`. The shared checkout has unrelated work. Only the package manifest, lockfile and the three WP records are in scope. The [stories](wp138-stories.md) define the isolated checks.

[CI run 53133789498](https://github.com/jeberulz/weekendmvp/actions/runs/53133789498) stopped at the production audit. A local audit on Node 22.23.1 and npm 10.9.8 reproduced 14 high and six moderate findings, exit 1. A separate JSON report counted 13 high and six moderate. Inspect the actual dependency paths and repeat the gate after installation. Review the pins from #408 and WP122, especially CommonJS loading of ESM parsers, Satori font handling and Convex's exact WebSocket dependency. Keep the deployed data and API contracts compatible with an older frontend if the Next build fails after a backend rollout.
