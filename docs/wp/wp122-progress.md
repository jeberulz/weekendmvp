# WP122 · Reviewed articles

## 22 December 2026 · Setup

The release checkout starts from `2ded03b6`, matching the public reader. The original workspace contains unrelated changes. Use the existing Git-backed article workflow. Keep the release switch and idea catalogue unchanged. Check exact copies, page and card responses, article index, sitemap and hub links.

## 22 December 2026 · WP122-S1

The five article bodies match the approved copy exactly. Added dates and accessible descriptions of the final share cards. The manifest preserves all 106 prior entries. Added five hub references and recorded the December batch in the article queue.

The production dependency check failed on the existing parse5 7.3.0. A separate commit pins the [patched version](https://github.com/advisories/GHSA-wp8c-jm64-5g84) at 8.1.1. Only the parser and its nested entities package changed in the lockfile. A clean Node 22 install, Cheerio parsing, MDX rendering and the high severity production audit passed. The audit still reports seven moderate findings and one low finding.

## 22 December 2026 · WP122-S2 rehearsal

Backed up the live article inventory after matching the public reader to first-squirrel-244. All 106 rows were distinct from the new slugs. The article dry run prepared 111 entries. Use only the five approved records for the live update. An anonymous local deployment returned all five records unchanged after individual article upserts. A production build on loopback passed all five checks for article text, dates, image descriptions, canonical URLs, share cards, index links, audience or tool links and sitemap entries. The sitemap listed 111 article URLs. Server trace checks passed.

After deployment, check the exact public commit and backend, insert only the five missing article rows, compare existing records to the backup and verify the five canonical pages and cards. No managed editorial activation or newsletter send.

## Review checks

Both `require("jsdom")` and `require("cheerio")` failed with `ERR_REQUIRE_ESM` on Node 22.9.0 after the parser update. Both loaded and parsed HTML on 22.12.0 and 22.23.1. The application now declares Node 22.12.0 as its minimum. The CI and local Node 22 major version stays the same.

The Claude Code card shows a lined card, pencil and mug on a wooden desk. Its alt text describes the saved PNG. The five approved headlines are 51–60 characters before the site adds its brand suffix.

The documented payloads matched the five rehearsed records exactly. Read-only CLI checks confirmed the backup and both lookup outcomes. Clean installation, production audit at the high threshold, both type checks, lint, tests, prompt and tag checks, build, server traces and five loopback page checks passed. Lint reported 44 warnings.

## Production update for topics 24–28

Confirm that [reader health](https://www.weekendmvp.app/api/editorial/reader-health) reports the merged commit and `https://first-squirrel-244.eu-west-1.convex.cloud`. Check that the five article URLs serve their approved titles. Use the merged checkout and an authenticated Convex CLI with no deployment key or self-hosted overrides. Save `npx convex run articles:list '{}' --deployment first-squirrel-244` as a private JSON backup before writing. Confirm all 106 original rows still match the pre-release inventory.

Prepare one JSON payload per approved slug from the repository root. This step only prints payloads. It checks each publication date against the reviewed date.

```sh
node <<'NODE'
const assert = require('node:assert/strict')
const matter = require('gray-matter')
const { articles } = require('./articles/manifest.json')
const slugs = [
  'claude-code-projects-parallel-tasks',
  'saas-startup-ideas-small-business-spreadsheets',
  'vibe-coding-mvp-freelance-scope-creep',
  'prompt-regression-testing-support-emails',
  'vibe-coding-design-sprint-weekend',
]
const payloads = slugs.map(slug => {
  const matches = articles.filter(row => row.slug === slug)
  assert.equal(matches.length, 1)
  const { data } = matter.read('content/articles/' + slug + '.mdx')
  assert.equal(data.slug, slug)
  assert.equal(data.publishedAt, '2026-12-22')
  return { ...matches[0], publishedAt: Date.parse(data.publishedAt + 'T00:00:00Z') }
})
for (const payload of payloads) console.log(JSON.stringify(payload))
NODE
```

For each printed line, set `payload` to that complete JSON object. Derive the lookup with `lookup=$(node -e 'console.log(JSON.stringify({slug: JSON.parse(process.argv[1]).slug}))' "$payload")`. Run `npx convex run articles:bySlug "$lookup" --deployment first-squirrel-244` immediately before each write. Stop on any CLI error. If a row exists, ignore only `_id` and `_creationTime` when comparing it to the payload. Skip an exact match and stop on any difference.

Only for a missing row (successful lookup with no output), run `npx convex run articles:upsertBySlug "$payload" --deployment first-squirrel-244`. Repeat the lookup and compare the saved fields. After all five, rerun `articles:list`, verify 111 distinct slugs and compare every prior row including system fields to the backup. Check the public index, sitemap, five hub links, pages and PNGs. The full article seed would patch the previous rows.
