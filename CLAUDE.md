# Weekend MVP — Claude Code guidelines

> **Active WP44 handoff:** Read `docs/wp/AGENT_HANDOFF.md` before coding.
> PR #81 uses remote branch `claude/wizardly-rubin-a6m2th`; the local repair
> branch is `codex/wp44-audit-fixes`. The handoff links the audit, review repairs,
> remaining release gates and isolated local environment. Site publishing
> remains paused; Builder's Hub activation is separate.
> `docs/wp/CLAUDE_HANDOFF.md` is superseded and kept only for history.

Next.js (App Router) + MDX + Convex site for startup idea validation and the
Weekend MVP Starter Kit. Pages are React Server Components; long-form content
(ideas, articles, newsletters) is MDX in `content/`; metadata lives in Convex
+ the `*/manifest.json` files.

## Local development

| Goal | Command |
|------|---------|
| App dev server | `npm run dev` — `next dev` (port **3000**) |
| Convex backend (run alongside) | `npm run convex:dev` — required for ideas grid, hubs, seeding |
| Type check | `npm run typecheck` |
| Production build | `npm run build` |

After clone: `npm ci`, then `npm run build` (+ `npm run convex:dev` in a
second terminal for backend-dependent pages).

**Styling:** Tailwind v4 via `@tailwindcss/postcss`; global styles in
`app/globals.css`; fonts are Geist (sans/mono); icons are `lucide-react`.
No hand-built CSS pipeline — never edit compiled output.

## Content pipeline — use the skills, don't author by hand

For new ideas, follow `.claude/skills/publish-idea/SKILL.md`. The default
Pain Engine uses free discovery and prepares a private editorial candidate.
Use the paid-provider Idea Engine only for explicit legacy work, following
`docs/plans/idea-engine/PIPELINE.md`. Articles and programmatic hubs use
`/publish-article` and `/publish-programmatic`.

An idea's four build prompts (Project Setup, Core Feature, Landing Page,
Branding Package) follow the weekend prompt standard v1 in `ideas/SECTIONS.md`:
no billing, one login, at most three outside services, a `Do not build:` line
and a `Done when:` line in each prompt. `npm run audit:prompts` lints them; an
idea listed in `ideas/prompt-standard.json` must keep passing, and the engine
compiler (`lib/engine/compile.ts`) emits compliant prompts.

## Accessibility

Every page and component must pass WCAG 2.1 AA — run the **`a11y-check`
skill** on any new or changed UI before calling it done. Project-specific:
logo divs use `role="img" aria-label="Weekend MVP"`. Reference
implementations to mirror: `app/(marketing)/starter-kit/CopyPromptButton.tsx`
(icon button), `app/articles/[slug]/page.tsx` (external-link sr-only hint),
the shared `app/**/layout.tsx` files (nav/footer — pages never re-author
them).

## SEO & AEO — mostly automatic, don't hand-edit

- `app/sitemap.ts` auto-discovers `content/**/*.mdx` and exported `*_SLUGS`;
  `app/robots.ts` allow-lists AI crawlers. There is **no** static
  `sitemap.xml`/`robots.txt` to edit. Exception: a new `/build-with/{tool}`
  needs its slug added to the inlined `BUILD_WITH_SLUGS` in `app/sitemap.ts`.
- Each route exports `generateMetadata` (title, description, canonical,
  `og:image`/`twitter:image`; OG images at `/image/og/{idea|article}/{slug}.png`).
- JSON-LD comes from the builders in `lib/seo.ts`. Index pages generate their
  `ItemList` dynamically from Convex/MDX — never hand-edit one.
- Person schema canonical URL is `/john-iseghohi` (not Cal.com). Cal stays in
  `sameAs` and UI booking CTAs only.
- Idea pages parse the MDX `**How it works:**` numbered list into `HowTo`
  schema — keep that section format intact.
- Keep primary content server-rendered; no client-only gates hiding it from
  crawlers.

## Analytics (GA4) — two different IDs, one build-time trap

GA is consent-gated (`components/consent/AnalyticsScripts.tsx`); events go
through `window.gtag` via `lib/track.ts`.

| ID | What | Where |
|----|------|-------|
| Measurement ID `G-Z1NYERTKRS` | client-side tracking | `NEXT_PUBLIC_GA_ID` (`.env.local` + Vercel prod) |
| Property ID `517826359` | GA4 Data API reads | service-account integrations (GA MCP) |

⚠️ `NEXT_PUBLIC_*` vars are inlined at **build** time. If `NEXT_PUBLIC_GA_ID`
is empty in Vercel production, the live site ships `GA_ID=undefined` and GA
silently collects nothing. After changing it, trigger a fresh build (empty
commit + push) — updating the env var alone does not re-inline it.

## Beehiiv subscriptions

Follow `BEEHIIV_CURSOR_RULES.md`: POST to
`https://api.beehiiv.com/v2/publications/{publication_id}/subscriptions`,
always include `form_id` + `automation_ids`, use Vercel Edge runtime, and
read the response as text before parsing JSON.

## Key paths

- `content/{ideas,articles,newsletter-pages}/*.mdx` — page bodies
- `ideas/manifest.json`, `articles/manifest.json` — metadata source of truth
- `ideas/SECTIONS.md` — the 7-section idea contract (gate for publish-idea)
- `app/{solve,build-with,ideas-for}/` — programmatic hubs (hardcoded TS
  config objects, see `/publish-programmatic`)
- `lib/mdx.tsx` (MDX loader), `lib/seo.ts` (JSON-LD), `scripts/` (seed + OG)
- `lib/home/*` + `components/home/*` — the ideas-first homepage (WP42). It reads
  `ideas/manifest.json` and idea MDX, caches for an hour, and rotates "Idea of
  the week" every Monday 00:00 UTC. The hero build window rotates weekly too
  (WP58): `pickHero` draws from ideas that pass `isHeroReady` (a first prompt of
  8+ lines, no art needed) and never repeats section 03 or 06. Each hero tool
  tab leads the prompt with its own line from `lib/home/hero-prompt.ts` (WP59),
  and Copy matches what is shown. Under it, one link goes to `/ideas/{slug}` for
  everyone, worded by `lib/home/hero-cta.ts` (WP60). The idea page, not the hero,
  decides gate versus research. Excerpts prefer
  a manifest `highlights` block (written by `/publish-idea`, checked by
  `npm run validate:idea-tags`)
- `components/public/*` + `lib/public/ideas.ts` — the research-desk kit every
  other public page uses (WP56): `PublicShell` (cream nav, paper, warm-ink
  footer), `PageHeader`, `LinkTabs`, `IdeaBrowser` (Cards/Rows toggle,
  `?view=rows`), `Sections`. Public pages use the `home-*` tokens only — the old
  `#050505` dark palette is retired. Headings keep their existing words first;
  only an italic `<Em>` tail may be appended (`scripts/seo-snapshot.mjs diff`
  enforces it). Anonymous idea detail pages use the same cream MegaNav;
  verified members keep their workspace menu. Desktop and mobile discovery
  links share `components/layout/site-navigation.ts` (WP63). On phones,
  signed-in members open the same drawer from the workspace header and the
  idea member header (`<MobileNav workspace />`, WP119). It has no auth block.
  Anonymous mobile idea pages place the single account card after the title
  and description, before the long public summary/teasers/prompts; desktop
  keeps the sticky account rail beside the reader column (WP63-S4).
- `lib/workspace/contracts/seeds.ts` + `convex/crew/seeds*.ts` — per-idea crew
  seeds (WP90, plan `docs/plans/launch-workspace/09-research-driven-seeds.md`).
  Each idea gets one `crew-idea-seed` precompute from its published page,
  operator-run with `npm run crew:seeds` (dry run by default; `--apply` spends
  money in live mode). The wizard (`wizardSeedFor`) reads the newest platform
  seed for defaults, reasons, quick confirms and the crew preview. The crew
  prompts v2 read its brand seeds and angles. `validated` comes from the idea
  row's research level, never the model. No seed → fixtures. WP92: the
  `Crew seeds` workflow (`.github/workflows/crew-seeds.yml`, `crew:seeds --auto`)
  re-seeds changed pages after each Production deploy, at `CREW_SEED_VERSION`,
  under a per-run cap and a founders' pool floor. Live spend stays off until
  `CREW_SEEDS_AUTO_APPLY=true` (plan `10-seed-freshness.md`)
- `app/admin/ai/**` + `lib/admin/ai-costs/*` + `convex/admin/aiCosts.ts` — the
  owner-only AI cost console (WP93). Every query checks `requireSuperAdmin`;
  totals use the meter's charge rule and must match `ai_usage` exactly
  (`convex/admin/aiCosts.test.ts`). Reads are bounded and the UI says when a
  range is cut off. The Controls tab (`convex/admin/aiControls.ts`) and the
  per-founder cap override are audited writes; risky ones need a recent sign-in
  and a typed confirm. The cap override writes the five C2 fields on the
  founder's `ai_budgets` row, which the meter reads; `CAP_OVERRIDE_LIVE` turns
  the live form off. Dev fixtures: `EDITORIAL_FIXTURE_MODE=local-demo`
- `app/(marketing)/guides/_shared/*` + `app/(marketing)/guides/{slug}/guide.spec.ts` — guide template (WP103).
  A guide is data (`guide.spec.ts`: sections, steps, skills, roles, weeks, FAQ, gate) plus a slotted copy deck
  (`guideCopy.ts`); layout, gate, checklist, prompt and SEO builders are shared. A missing copy slot throws at render
  time. Slot names live in `lib/guides/slots.ts` and the spec shape in `lib/guides/spec-schema.ts` (zod). The unlock
  state lives on the `.builder-guide` wrapper (`data-guide`), and `_shared/guide.css` is keyed to it.
  `npm run audit:guide -- --slug={slug}` checks schema, slots, placeholder text, internal labels, mixed currency and
  the hero asset. Add `--live --url={page}` to check the deployed unlock behaviour in a headless browser. It never
  submits a subscription unless `--email` is passed, and `--email` really subscribes that address.
  Upsell cards come from the offers registry `lib/guides/offers.ts`: a guide lists offers by id and placement, a paid
  offer's price and an offer's open or closed status are read from `lib/live/config.ts`, never typed. The audit fails
  a guide whose offer is closed. An offer can sit behind an on/off switch in `lib/live/config.ts`; the Build-Along
  cards, and the sprint line in the 5-to-9 founder note, follow `BUILD_ALONG_GUIDE_CARDS_ENABLED` (off while the sprint
  is not on sale). Check a flip first with `npm run audit:guide -- --slug=5-to-9-builder --offers-on`.
  Guides are written with the `/publish-guide` skill (`.claude/skills/publish-guide/SKILL.md`): brief, thesis, research,
  an independent Source Critic, owner evidence, draft, audit, local build. It never deploys or publishes, and it never
  invents first-hand evidence. A placeholder run is allowed for testing and cannot pass the audit.
  Claims are backed by a research record in `guides/records/{slug}.json` (`lib/guides/research-record.ts`) and a sealed
  Source Critic review next to it. `npm run guide:source-review -- draft|verify|seal|check --record=...` drives it:
  `verify` re-fetches cited pages with `--fetch` and reproduces first-hand evidence from this repo, and `check` is the
  gate before a guide is drafted. When a record exists, `audit:guide` requires a sealed PASS and that every figure in
  the copy traces to a claim. `recheck` fetches every cited page again on a cadence (30 days for a tool guide) and reports
  drift with the old excerpt and the page's own wording now. `--write` saves `guides/records/{slug}.recheck.json`.
  Plan: `docs/plans/publish-guide/PLAN.md`
- `convex/account/avatar.ts` + `components/platform/settings/SettingsAvatar.tsx` —
  member profile avatar (WP118). One `profile_avatars` row per account:
  `upload` (one Convex file, stored and bound by the `upload` action, never a
  client storage id), `google` (the photo from the last Google sign-in) or
  `none`. No row means the Google photo if there is one, else the placeholder.
  `CurrentAvatar` shows it in the workspace account controls; account deletion
  drains the row and file
- `convex/notifications/*` + `components/platform/notifications/*` +
  `lib/notifications/*` — the member inbox (WP119). The workspace header bell
  shows the unread count and an Updates panel; `/dashboard/notifications` has
  Unread and All views. Broadcasts (`audience: "everyone"`) are written once,
  never copied per member; read state is a per-member watermark
  (`inbox_state.clearedThrough`, moved by "Mark all as read") plus one
  `inbox_reads` row per item opened after it. Broadcasts from before an account
  existed count as read. The owner composes, previews, publishes and withdraws
  at `/admin/notifications` (`requireSuperAdmin`, audited). System events post
  personal messages with `internal.notifications.inbox.deliverToMember`; links
  are site paths or `https` only, bodies are plain text
- `components/home/motion/*` — homepage motion (WP43). The hero intro is CSS in
  `app/globals.css`; sections 02–10 load GSAP after idle and read `data-scene` /
  `data-m` markers. Keep new homepage content visible without it

<!-- convex-ai-start -->

This project uses [Convex](https://convex.dev) as its backend.

When working on Convex code, **always read
`convex/_generated/ai/guidelines.md` first** for important guidelines on
how to correctly use Convex APIs and patterns. The file contains rules that
override what you may have learned about Convex from training data.

Convex agent skills for common tasks can be installed by running
`npx convex ai-files install`.

<!-- convex-ai-end -->

<!-- BEGIN:agentic-delivery-workflow -->
This repo uses the agentic delivery workflow.

Before coding, read:
- `AGENTS.workflow.md`
- `.agentic-workflow.yml`
- `docs/wp/RULINGS.md`

Required defaults:
- Choose Program/Migration, Work Package, Small Fix, or Gate lane before editing.
- For large/risky programs, audit first, freeze `docs/wp/program-manifest.md`, sequence by risk, and gate every wave.
- Create/switch to a branch before story or code changes.
- For work packages, maintain `docs/wp/wpNN-stories.md` and `docs/wp/wpNN-progress.md`.
- Use Git worktrees only when needed, and only under `.worktrees/`.
- Never create sibling project folders for work packages.
- Use sub-agents only for parallel work packages, independent review, gate runs, or context isolation.
- Route model quality by risk: high for orchestration/security/architecture/data/AI/final review, mid for standard WPs, low for scaffolding/docs/checks/mechanical fixes.
- Run the configured checks and record docs updated/not needed.
<!-- END:agentic-delivery-workflow -->
