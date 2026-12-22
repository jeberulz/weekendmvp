# WP123 · Articles 6–10

## 22 December 2026 · Setup

The canonical site and `origin/main` both reported `a4482b4d`. The release checkout is isolated from unrelated local changes. The restore marker is `pre-wp123-articles-20261222`. The private inventory backup from `first-squirrel-244` matches all 111 rows after WP122 and the current manifest slugs.

## WP123-S1 · Approved copy and assets

All five bodies match the review copy. The only draft metadata changes are the publication date and the descriptions of the rendered 1200 × 630 cards. The launch guide includes a worksheet, the warranty guide a sales sheet, the ecommerce comparison six screenshots and the fintech guide five example CSVs. The hub links point to the matching guides from Weekend Builders, Small Business Owners, Marketers, Developers and Bolt.

## WP123-S2 · Rehearsal

The read-only seed preview enumerated 116 articles. The release uses five individual records. The first pass on an isolated anonymous deployment saved the five payloads and read them back. The second pass matched every stored field and skipped all five writes.

## Production update

Confirm that [reader health](https://www.weekendmvp.app/api/editorial/reader-health) reports the merged commit and `https://first-squirrel-244.eu-west-1.convex.cloud`. Check that the five article URLs serve their approved titles. Use the merged checkout and an authenticated Convex CLI with no deployment key or self-hosted overrides. Save `npx convex run articles:list '{}' --deployment first-squirrel-244` as a private JSON backup before writing. Confirm all 111 original rows still match the pre-release inventory.

Prepare one JSON payload per approved slug from the repository root. This step only prints payloads. It checks each publication date against the reviewed date.

```sh
node <<'NODE'
const assert = require('node:assert/strict')
const matter = require('gray-matter')
const { articles } = require('./articles/manifest.json')
const slugs = [
  'scale-weekend-app-traffic-spike',
  'low-code-mvp-warranty-lookup',
  'ecommerce-landing-page-maker-variants',
  'fintech-startup-ideas-csv',
  'bolt-landing-page-painter-quotes',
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

Only for a missing row (successful lookup with no output), run `npx convex run articles:insertBySlug "$payload" --deployment first-squirrel-244`. The mutation checks the slug again in the insert transaction. If another writer has taken it, stop and inspect the saved row. Skip only an exact match, and never fall back to an upsert. After a successful insert, repeat the lookup and compare the saved fields. After all five, rerun `articles:list`, verify 116 distinct slugs and compare every prior row including system fields to the backup. Check the public index, sitemap, five hub links, pages, five cards, six screenshots and seven CSV files. The full article seed would patch the previous rows.

## Verification before merge

Clean install, audit at the high threshold, application and Convex type checks, lint, tests, prompt versions, idea tags, build and server traces passed. The audit reports seven moderate findings and one low finding. Lint reports 44 warnings.

The production build on loopback returned all five canonical pages and cards. The checks confirmed article headings, dates, image descriptions, metadata, three library links per page, hub links and the index. All seven CSV downloads and six screenshot responses matched the approved files byte for byte. The sitemap contained 116 distinct article URLs. The documented payloads matched the five rehearsed records.

## WP123-S3 · Review

The original release procedure could overwrite another writer’s record between the lookup and the upsert. The new internal mutation checks and inserts in a single transaction. On the disposable deployment, two simultaneous writes to a fresh slug produced one success and one conflict. The stored record matched the successful request exactly. All five approved records passed a separate insert and retry rehearsal. Tests also cover cache revalidation and the existing editor upsert.

Each card prompt now describes one subject. The five regenerated cards retain the selected accents. Their alt text describes the final images. Article bodies and downloadable examples are unchanged.
