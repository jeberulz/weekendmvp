# Pain Engine — Phase 1

The repository-owned Pain Engine collects public reports and produces private
startup-idea drafts. The `publish-idea` skill operates the engine for the editor.
Live drafts use the local queue in `engine/pain/review/`. A local decision
precedes private import. A signed-in editor verifies evidence and approves
the current revision in the editorial panel before release.

The operating target is ten editor-acceptable ideas per week with one review
session per idea. See [the engineering review](../../docs/reviews/pain-engine-ownership.md)
for the remaining work and staging acceptance criteria.

## How it works

```
listen (up to 5 sources, isolated) -> cluster -> score -> write -> review queue
```

1. **Listen.** Each listener runs on its own (`Promise.allSettled`), with
   retries, timeouts, and an on-disk cache (`engine/pain/cache/`, git-ignored)
   to reuse fresh cached GET responses. One source failing is reported in the run
   report; it can never kill the batch.
2. **Cluster.** Near-duplicate pains are grouped by token-overlap
   coefficient (≥ 0.3, deterministic, no LLM).
3. **Score.** Each cluster scores 0–100 on frequency (×4), pain intensity
   (×3), workaround spend (×2) and weekend-buildability (×1), plus a
   verdict scorecard (composite + four dials + BUILD / PIVOT / PASS).
4. **Write.** Only top-scored clusters reach the writer. The writer is
   deterministic and makes **no LLM calls** — cost is $0 per draft.
5. **Review.** Drafts wait in `engine/pain/review/{slug}.json` as `pending`.
   `decideReview` approves or rejects once; approving does **not** publish.

## Sources and keys (Phase 1 — all free)

| Source | Access | Key / env |
|---|---|---|
| Hacker News | Algolia search API | none |
| Product Hunt | GraphQL API, free developer token | `PRODUCT_HUNT_TOKEN` — skipped, not failed, when unset |
| GitHub issues | Anonymous public issue search | none |
| App Store reviews | Apple RSS review feeds, no key | `PAIN_ENGINE_APP_STORE_IDS` (comma-separated App Store ids) — skipped when unset |
| Idea 4 requests/votes | Read-only consumer of `convex/ideaRequests.ts` `listForSuggest` rows, supplied as a JSON file | `--idea-requests-file rows.json` — this engine never calls Convex and never modifies that file |

Reddit collection is closed. Historical reports and offline test fixtures can contain Reddit findings.

Out of scope in Phase 1: **X** (official API ~$200/mo) and **Facebook
groups** (no clean public API; permissions + login). Both are later phases.

## MDX spec the writer follows

Studied from the published pages before writing the writer
(`content/ideas/prompt-regression-tests-indie-ai-builders.mdx`,
`content/ideas/dmarc-monitor-agencies-small-business.mdx`,
`ideas/manifest.json`, `app/ideas/[slug]/page.tsx`,
`scripts/audit-idea-mdx.mjs`, `scripts/validate-idea-tags.mjs`):

- **Frontmatter:** `slug` + `title` only. Deliberately **no `engine: true`**:
  that marker routes a page through the old engine's sealed Source Critic
  artifact audit, which needs an old-engine research record this engine
  never produces. Drafts carry `source: "pain-engine:{slug}"` instead.
- **Eight H2 sections, in order:** The Problem, The Solution, Market
  Research, Competitive Landscape, Business Model, Recommended Tech Stack,
  AI Prompts to Build This, Sources.
- **`**How it works:**` numbered list** under The Solution (feeds HowTo JSON-LD).
- Source accounts link to the source URL. A shared document URL can support multiple separately reviewed findings. The writer reports the number
  of collected reports, platforms and recorded interactions. Designers can
  use these observations to propose a workflow and test it with a buyer.
- The writer records actual word count for editing. All generated drafts
  start with standard research depth. A long article can still have one source.
- **Manifest row** in the exact `ideas/manifest.json` shape: `slug`, `title`,
  `category` (allowlist), `description`, `buildTime` (allowlist), `revenueGoal`
  (allowlist), `applicationCategory`, `tools` (≥2, allowlist), `audiences`
  (≥2, allowlist), `source: "pain-engine:{slug}"`, `scores` (opportunity /
  pain / timing / builder_confidence, 1–10), `og` (`subject`, `accent`,
  `status: "draft"`), `researchLevel` (`standard`), `provenance` (`researchCalls`, `citations`, `wordCount`,
  `auditPassed: false`, `publishNotes`, `researchMode: "pain-engine"`),
  `highlights.problemQuote` (≤ 190 chars, only when a real quote exists).
- **Page rendering:** `app/ideas/[slug]/page.tsx` renders the MDX file plus
  the manifest row; `scores` is optional in the render, so a draft with
  scores renders the same as a published page.

## Ideabrowser-inspired additions (8 Nov 2026 — structure only, no copied text)

Sir Rulz had ideabrowser.com studied (its idea-page structure, research and
validation signals). The applicable bits were folded into the writer and the
review queue — its **structure and validation discipline, not its copy**,
and **not** its paywall/gating. The house MDX format stays the primary
output; every element below maps onto the existing eight H2 sections as an
H3 subsection, or onto fields in the review record.

| Ideabrowser element | Adopted as |
|---|---|
| IB Index composite + four score dials (Opportunity / Problem / Feasibility / Why Now, /10 with word labels) | `Scorecard` on the cluster and draft (`lib/pain-engine/cluster.ts` `scorecardForCluster`): composite = cluster total / 10; Opportunity = frequency, Problem = intensity, Feasibility = buildability, Why Now = report recency + workaround spend; labels Strong / Good / Weak / Poor. Rendered as `### Scorecard` under Market Research; reasoning visible in the review record. Manifest `timing` now maps to the Why Now dial. |
| Keyword trend chart (volume + growth %, "data usually lags 1-2 months") + dated market figures | Market Research shows the available report dates. The editor receives gaps for unverified market and search estimates. |
| Value ladder with real prices (free lead magnet → $500 setup → $79/mo) | `### Value ladder` under Business Model, lists reported payments and prices with explicit price language in a source. Unstated cadence is marked unspecified. Losses, budgets and hypothetical offers are excluded. When no price qualifies, the article omits the value ladder. |
| "What it demands" (time to first revenue, capital, difficulty) + named status-quo competitor + Biggest Risk | `### What it demands` under Business Model: time to first revenue, capital, difficulty (inverted from buildability) — all labelled planning assumptions — plus the status-quo competitor named in the evidence (`alternative to X` / `switching from X`, otherwise ask users about their current alternative) and the single biggest risk, picked deterministically from the evidence (unproven willingness to pay / thin evidence / single source / distribution). |
| "What is NOT proven" caveat (e.g. no paid pilot / renewal evidence) | The review record lists: paid-pilot evidence, keyword volume/growth, market size, competitor pricing, plus breadth and value-ladder gaps when they apply. Each item names the test that would close it. |
| Community Signals counts by platform | `### Community signals` under Sources, and `communitySignals` on the draft: reports + total agreement per source platform. Counts are reports found, not audience sizes. |
| Verdict that CAN be no (BUILD / PIVOT / PASS); Roast = four critics | `Scorecard.verdict`: BUILD (composite ≥ 7, ≥ 3 reports, real quote), PASS (composite < 5, or a single report with no quote), PIVOT otherwise. The verdict and its rationale are in the review record and the draft; a PASS draft still lands in the queue for the human to confirm — the verdict advises, the human decides. The four-critic roast was **not** adopted (no LLM in Phase 1; the reviewer plays that role). |

**Where a new frontmatter / section field would be needed:** if the
published page should *render* the scorecard and verdict (rather than
keeping them in the draft MDX as H3 subsections and in the review record),
the page would need either new frontmatter fields (e.g. `verdict`,
`scorecard: {composite, opportunity, problem, feasibility, whyNow}`) or a
new H2 section (e.g. `## Verdict`) — both would need the page renderer
(`app/ideas/[slug]/page.tsx`) and the manifest shape updated, and the
eight-heading audit contract extended. That is a separate decision, not
part of Phase 1: drafts already carry everything in MDX + review record.

## Evidence rule (hard)

Every fact in a draft traces to a finding. Market stats, competitor pricing
and search demand are **omitted when the evidence does not contain them** —
the omission is listed in the draft's `gaps` for the reviewer. Pricing
tiers, unit economics and year-one math are labelled planning assumptions,
exactly as published engine pages label them. If a required field cannot be
filled from real evidence, the writer leaves it out / flags it rather than
inventing it.

## Operating cost

Discovery and deterministic drafting require zero paid research or model calls.
Running the worker, hosting WeekendMVP and reviewing evidence still take
resources. The publish-idea skill uses brand-style Recraft art for each
idea prepared for editorial; this incurs a separate image-generation cost.

## Run it

```sh
npm run pain-engine:fixture   # offline replay in a fresh temporary queue
npm run pain-engine:run -- --live [--top 3] [--idea-requests-file rows.json]
npm run pain-engine:run -- --list
npm run pain-engine:run -- --approve <slug>
npm run pain-engine:run -- --reject <slug> [--reason "..."]
npm run pain-engine:supplied -- from-review --slug <approved-live-slug>
```

The last command starts a private research packet containing the selected
discovery’s original links. Check the evidence, compose the article, run
independent critique, and import the reviewed revision using the repository
[publish-idea skill](../../.claude/skills/publish-idea/SKILL.md). Previously
prepared discovery artifacts can resume through `pain-engine:submit-editorial`.

## What is explicitly out of scope

X, Facebook groups, the old engine (`lib/engine/`, `scripts/publish-ideas-batch.mjs`,
`engine/records/`, `engine/briefs/`), the
Source Critic gate, the E7 release gate, WP75 crew, WP77 Wren, WP78
publishing/leads, WP79 tenant email, WP74 wizard, checkout/credits, and the
Idea 4 widget/panel/Convex files.
