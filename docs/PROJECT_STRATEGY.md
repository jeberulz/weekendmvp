# Project Strategy

This registry tracks reserved, active, and completed Weekend MVP work packages. Individual story and progress files remain the detailed status source for historical packages; `docs/wp/program-manifest.md` controls the Build Platform program.

## Existing Work Packages

| WP | Title | Lane | Branch | Status | Definition of done |
|---|---|---|---|---|---|
| WP01 | Social video link hub | Work Package | `feat/wp01-links-hub` | Complete | `/links` serves the current campaign destination and passes configured checks. |
| WP02 | Released ideas archive | Work Package | `feat/wp02-links-archive` | Gate pending | Searchable, filterable, future-safe released-ideas archive passes visual and configured gates. |
| WP03 | Five AEO/SEO articles | Work Package | `cursor/publish-5-articles-aeo-seo-f2aa` | Complete | Five researched MDX articles are seeded, illustrated, linked, and verified. |
| WP04 | Five programmatic SEO hubs | Work Package | `cursor/publish-5-programmatic-hubs-8e5e` | PR ready | Five audience/problem hubs, tags, links, and checks are complete; production seed remains owner-side. |
| WP05 | Five automation ideas | Work Package | `content/automation-ideas-batch-5` | Complete — live | Five automation idea pages, records, and OG assets are live. |
| WP06 | Marketplace and B2B idea batch | Work Package | `content/marketplace-b2b-batch-10` | Complete — live | Ten marketplace/B2B ideas are published and return 200. |
| WP07 | About and author pages | Work Package | `feat/about-author-pages` | Complete; merge pending in log | `/about` and canonical person page, structured data, links, and sitemap are verified. |
| WP08 | Five thin-category ideas | Work Package | See progress log | Ready to deploy | MDX, manifest, Convex seeds, and OG assets are complete; commit/push remains. |
| WP09 | Five automation and AI-tool ideas | Work Package | See progress log | Seeded; OG/PR pending | Five ideas are researched and seeded; OG/PR/deploy closeout remains. |
| WP10 | Host canonicalization | Work Package | `fix/wp10-host-canonicalization` | Infra live; code closeout pending | Canonical www host, apex redirect, sitemap/robots, and internal emitters are consistent. |
| WP11 | Convex database I/O audit and safe fixes | Work Package | `cursor/deploy-wp11-convex-perf-d2d5` | Vercel live; Convex deploy pending | Indexed/bounded reads are live in web code; production Convex functions require owner deploy. |
| WP12 | Reserved / no package | — | — | Unused | Identifier is intentionally recorded as unused; no WP12 story/progress files exist. |
| WP13 | One-hop redirect chains | Work Package | See progress log | Complete — live | Host and dirty-path canonicalization resolve in one permanent hop. |
| WP14 | GSC www URL-prefix property | Work Package | See progress log | Complete | The www URL-prefix property is verified and sitemap submitted through the API. |
| WP15 | Build-with growth push | Work Package | `cursor/wp15-build-with-growth` | Complete; live smoke pending | Build-with hub copy, featured rails, Claude Code hub, and navigation changes pass checks. |
| WP16 | Bolt and Windsurf hub enrichment | Work Package | `cursor/wp16-bolt-windsurf-enrichment` | Complete | Both hubs have improved search copy and featured idea rails. |
| WP17 | Sitemap indexing signals | Work Package | `cursor/wp17-sitemap-indexing` | Complete — merged (#42) | Stable idea lastmod, apex system-file redirects, and indexing runbook/check script are present. |
| WP18 | Five research-backed startup ideas | Work Package | `feat/publish-five-ideas` | Complete — merged (#44) | Five pages pass research/section gates, are seeded, and have OG assets live on `main`. |
| WP44 | Ideas-first dashboard (free and paid) | Work Package | `claude/wizardly-rubin-a6m2th` (PRD and plan) | Rulings complete; audit repairs WP44-R1–R4 implemented and Claude review follow-up WP44-R5–R8 completed for PR #81 (remote `claude/wizardly-rubin-a6m2th`, local `codex/wp44-audit-fixes`). See `docs/reviews/2026-09-26-dashboard-implementation.md` for actual checks and remaining release gates; Builder's Hub hidden until the subscription WP | `/dashboard` is the light ideas-first home in `docs/wp/wp44-dashboard-prd.md`; free Home, Ideas, Saved and one weekend plan ship; Builder's Hub ($29/mo, monthly only) UI and entitlements sit behind a flag; no site preview, publish or credit entry points (parked for v1.1); standard checks and WCAG 2.1 AA pass. |
| WP54 | PR #71 idea-engine remediation | Work Package | `claude/wp54-pr71-remediation` (local; not pushed) | In progress: fixes review findings F1–F7 for PR #71 per `docs/plans/idea-engine/pr71-remediation-plan.md`; contract in `docs/plans/idea-engine/pr71-evidence-contract.md`. WP45 is reserved by PR #83 (`codex/wp45-idea-engine-completion`) and is not part of this package | Every finding has a regression that failed on the reviewed code and passes now, the configured gate passes, three live briefs are run and source-checked or the live gate is reported open, and the results report is ready for an independent Codex review. No merge, push, publication, seed, deploy or production activation. |
| WP57 | Verified-account ideas access and Beehiiv onboarding | Work Package | `codex/wp57-ideas-account-gate` | In progress — owner approved 2026-10-06 | Anonymous visitors see public teasers only; verified members reach the library and canonical idea research, embedded sign-up/login returns to the requested URL, and newly verified accounts sync to Beehiiv with double opt-in and no reactivation of unsubscribed contacts. See `docs/wp/wp57-stories.md`. |
| WP58 | Weekly rotating homepage hero | Work Package | `codex/wp58-weekly-hero` | In progress — owner approved 2026-10-07 | The hero build window shows a different idea each week, drawn from ideas with a structured first prompt, and never doubles as Idea of the week. See `docs/wp/wp58-stories.md`. |
| WP59 | Hero tabs that change the prompt | Work Package | `codex/wp59-hero-tabs` (stacked on `codex/wp58-weekly-hero`) | In progress — owner asked 2026-10-07 | Each hero tab leads the prompt with a line written for that tool, Copy matches what is shown, and tab use is tracked. See `docs/wp/wp59-stories.md`. |
| WP60 | Hero idea link as a conversion funnel | Work Package | `codex/wp60-hero-idea-cta` (stacked on `codex/wp59-hero-tabs`) | In progress — owner asked 2026-10-07 | The hero build window links to `/ideas/{slug}` for everyone, worded for visitors and members, and the click is tracked. See `docs/wp/wp60-stories.md`. |
| WP61 | Weekend prompt standard and backfill of 176 legacy ideas | Program/Migration | `codex/wp61-prompt-backfill` | Merged in PR #118. A human read of the sensitive pages is still owed (see `docs/wp/wp61-progress.md`) | Standard v1 for the four build prompts (structured, no billing, one login, a `Done when` line), a lint and ratchet list, and a wave-by-wave rewrite of the 176 `ideabrowser` ideas. See `docs/wp/wp61-program-manifest.md`. |
| WP62 | Public idea SEO summary above EmailGate | Work Package | `cursor/idea-public-seo-summary-f0a8` | In progress — owner requested 2026-10-08 | Logged-out `/ideas/{slug}` serves a server-rendered public summary (SEO title/meta, H1, summary, research H2 teasers, ungated prompts, Article + BreadcrumbList) without deep research or cloaking. See `docs/wp/wp62-stories.md`. |
| WP63 | Public navigation consistency and mobile account placement | Work Package | `codex/wp63-navigation-consistency` | Complete locally — checks and browser smoke passed 2026-10-09; not deployed | Anonymous idea pages use the shared cream floating menu; desktop/mobile discovery destinations stay in sync; the mobile account card appears after the title and description; desktop/member layouts and configured checks pass. See `docs/wp/wp63-stories.md`. |
| WP64 | Builder's Hub billing (subscriptions, annual, Founding Lifetime) | Work Package (high-risk payments) | `claude/tender-heisenberg-bf94ku` (not merged) | In progress 2026-10-09 (renumbered from WP55 on 2026-10-07, from WP62 on 2026-10-08 and from WP63 on 2026-10-09): stories S0–S12 in `docs/wp/wp64-stories.md`; S0 done; S1, S2, S6, S7 and S8 built on the branch behind the flag; S9 (Terms) built as drafts that 404 in production until reviewed; S10 (Stripe setup) in progress, with the test-mode catalog and portal in the Stripe sandbox; S3 (checkout), S4 (webhooks, daily reconcile) and S5 (Billing Portal) built dormant; S11 and S12 open; O1 (Managed Payments), O2 (Rulz&Co), O3, O4, O5 and O9 ruled 2026-10-09, O6–O8 open; test-mode Stripe objects only, no live object, no deploy. Supersedes the "monthly only" clause of the WP44 Builder's Hub ruling (see the price ladder ruling dated 2026-10-04 in `docs/wp/RULINGS.md`) | In Stripe test mode, and then live after owner approval, a signed-in member upgrades from the dashboard to Builder's Hub monthly ($29), annual ($199) or a Founding Lifetime seat (50 seats, $249 then $349). Verified webhooks grant and revoke access exactly once. Legacy ship·able and credit billing stay untouched and namespaced. Merging ships everything dormant, because a merge deploys the live Convex backend. Activation is a separate owner-approved gate. |

| WP65 | Preliminary thin-category idea publication | Work Package | `codex/wp65-manual-thin-ideas` | Complete — PR #132 merged; four pages and exact-slug catalogue inserts verified live 2026-10-09 | Four accurate, editable concept pages pass content/technical checks and are published and catalogue-seeded with exact targets. See `docs/wp/wp65-stories.md`. |

| WP88 | Source Critic gate + Ideabrowser Phase 9 cleanup | Work Package | `cursor/source-critic-gate-p0p2-53d8` | Merged (#233) 2026-11-06 | Live compile/editorial submit refuse without sealed Source Critic PASS; Ideabrowser MCP wiring removed from repo configs/docs; `docs/plans/idea-engine/PIPELINE.md` is the runtime truth. No publish/deploy. See `docs/wp/wp88-stories.md`. |
| WP89 | Engine runtime gate + batch research path | Work Package | `cursor/publish-ideas-batch-adapters-5637` | In progress 2026-11-06 | Node >= 22.6 resolver (Node 20 → exit 3 + install steps); `engine-replay.sh`; semantic-dedupe-before-spend; Source Critic draft CLI; E7 remains NO-GO. See `docs/wp/wp89-stories.md`. |
| WP90 | Research-driven idea seeds | Work Package | `claude/wp90-idea-seeds` | In progress 2026-11-07 | Every public idea can carry an audited seed built from its page; the wizard suggestions, reasons and crew preview and the blueprint, brand kit, email and social steps read it. See `docs/wp/wp90-stories.md`. |
| WP92 | Keep crew seeds current | Work Package | `claude/wp91-seed-freshness` | In review 2026-11-08 | A guarded GitHub workflow re-seeds changed idea pages after each Production deploy, at a fixed seed version, under a per-run cap and a founders' share of the free pool. Live spend stays off until the owner switches it on. See `docs/wp/wp92-stories.md` and plan `10-seed-freshness.md`. |
| WP93 | AI cost console | Work Package | `claude/wp93-ai-cost-console`, Phase 2 `claude/wp93-phase2-ops-controls` | Phase 1 merged (#290); Phase 2 in progress 2026-11-20 | Owner-only, read-only console at `/admin/ai`: pool spend against budgets, unit economics against the $0.75 launch target, spend by prompt and model, per-founder spend and call timeline (metadata only), efficiency signals, a what-if model swap and a forecast, with CSV export. Totals match the meter to the micro-dollar. Phase 2 adds audited ops controls (cohort, pool budgets, kill switches); the per-founder cap raise waits on Codex. See `docs/wp/wp93-stories.md`. |
| WP94 | Collaborative crew assignments | Work Package | `codex/crew-collaboration` | Local verification | Durable artifact revisions, lead chat assignments, shared team activity and a versioned Iris-to-Elle handoff. See [WP94 stories](wp/wp94-stories.md). |
| WP96 | Privacy and deletion basics for the beta | Work Package | `claude/wp96-privacy-deletion-af66c4` | In progress 2026-11-20 | A founder can delete their account and data from Settings with a typed confirmation, in bounded batches; the meter and audit totals stay intact. A data map and draft privacy and terms text go to the owner for review; the live legal pages are not changed. See `docs/wp/wp96-stories.md`. |
| WP97 | Crew reliability and collaboration | Work Package | `codex/crew-audit-fixes` | Live gate pending | Source-backed approval answers, retriable Brand-to-Email delivery, Social output validation, and quoted specialist answers in lead chat. See [WP97 progress](wp/wp97-progress.md) for the production audit follow-ups and acceptance. |
| WP99 | Own-idea example chips from the library | Work Package | `claude/step1-idea-suggestions` | In review 2026-11-24 | The "Try one of these" chips on `/start/own` are three live library ideas drawn per visit from a cached pool, with no AI spend and no schema change. A tap still fills the field, and a chip left as tapped offers its researched version (`/start/{slug}`). A static list remains as the last-resort fallback. See `docs/wp/wp99-stories.md` and `docs/design/wizard-step1-own-idea-suggestions.md`. |
| WP100 | Improve your idea with AI (wizard Step 1) | Work Package | `claude/wp100-idea-ai-improve` (backend), `claude/wp100-idea-ai-improve-ui` (UI) | Backend merged (#311); UI in review 2026-11-24 | On `/start/own` a founder can ask Haiku 5.5 (`fast` tier, metered, about $0.0001 a call, 20 a day) to sharpen their idea sentence or a selected part of it. Code checks reject any invented number, name, market claim or hype before a suggestion is shown; the founder uses, edits, retries or keeps their own, and undo returns their words. The field works unchanged when AI is off or failing. See `docs/wp/wp100-stories.md` and `docs/design/wizard-idea-ai-improve.md`. |
| WP101 | Leo’s private landing page | Work Package | `codex/leo-private-landing` | In progress | Approved blueprint and Brand Kit, a recorded Iris-to-Leo handoff, and a private page with a synthetic test waitlist. See [WP101 stories](wp/wp101-stories.md). |
| WP102 | 5-to-9 Starter redesign | Work Package | `cursor/5-to-9-starter-redesign` | Implemented | Paper redesign and Starter signup presentation. See [WP102 stories](wp/wp102-stories.md). |
| WP103 | Guide template and /publish-guide skill | Work Package | `claude/wp103-s1-guide-shared-blocks` (S1) | In progress | Pulls the shared blocks and a per-guide spec out of `/guides/5-to-9-builder` so new guides render from data, then adds the `/publish-guide` skill with a sourced-claims gate. S1 changes no visible output. See [WP103 stories](wp/wp103-stories.md) and `docs/plans/publish-guide/PLAN.md`. |
| WP104 | Landing page editor | Program / spike | `codex/wp104-keystatic-spike` | Compatibility gate | The operator edits staged page copy in Keystatic. Each public page moves after visual and content parity checks. See [WP104 stories](wp/wp104-stories.md). |
| WP106 | Owner dashboard and member activity | Work Package | `codex/admin-member-analytics` | Local implementation | [Stories](wp/wp106-stories.md) |

| WP105 | Next.js 16.4.6 security upgrade | Work Package | `codex/wp93-next-security-16-4-6` | See [WP105 progress](wp/wp105-progress.md) | Install Next.js 16.4.6, align the Next.js ESLint package, enable the security upgrade policy, and verify the app. |

| WP107 | Beehiiv account audience | Work Package | `codex/wp107-beehiiv-account-audience` | Implementation | [Stories](wp/wp107-stories.md) |

## Launch Workspace Program (WP67)

Reserved 2026-11-05 by owner ruling D14 (`docs/wp/RULINGS.md`). Manifest: `docs/wp/wp67-program-manifest.md`. Plan: `docs/plans/launch-workspace/`. Status board: `docs/wp/wp67-progress.md`. No other work may use WP67–WP87.

| WP | Title | Phase | Lane | Branch | Status | Definition of done |
|---|---|---|---|---|---|---|
| WP67 | Program setup, rulings and status board | 0–7 | Claude (orchestrator) | `claude/wp67-launch-crew-plan` | In progress: rulings recorded and manifest frozen 2026-11-05 | Numbers reserved on `main`; rulings recorded; manifest frozen; every gate result recorded in `docs/wp/wp67-progress.md`. |
| WP68 | Data contract and ops switches | 0 | Codex | `codex/wp68-data-contract` | Reserved | Every new table and the WP22 union amendments added additively; `requireBusinessAccess`; ops switches default off; known dependencies added; dev deploy succeeds. |
| WP69 | Crew contracts and the cost spike | 0 | Claude | `claude/wp69-crew-contracts` | Reserved | Artifact, job, prompt and metering contracts merged as types only; role rules tested; spike costs measured and recorded. |
| WP70 | Metering, budgets and runtime plumbing | 1 | Codex | `codex/wp70-metering` | Reserved | Components mounted; reserve, settle and fail enforced and idempotent; limits; sweeper and spend alarms. |
| WP71 | AI gateway, prompt registry and evals | 1 | Claude | `claude/wp71-ai-gateway` | Reserved | A fixture-mode gateway call writes a settled usage row; CI graders run; no live call is possible with the kill switch on. |
| WP72 | Workspace shell and component kit | 1 | Claude | `claude/wp72-workspace-shell` | Reserved | The kit renders behind the flag with fixture data; a11y-check passes; existing dashboard pages unchanged. |
| WP73 | Ledger v2 and plan catalogue | 1 | Codex | `codex/wp73-ledger-v2` | Reserved | Buckets, grants and refunds exactly once; `PLAN_LIMITS` rows; property tests; existing billing tests unchanged and green. |
| WP74 | Wizard and business creation | 2 | Claude | `claude/wp74-wizard` | Reserved | A member goes idea → Meet your co-founder in under three minutes on fixture data; signals recorded; idea pages unchanged with the flag off. |
| WP75 | Crew engine: roster, launch workflow, brand, landing, build pack | 2 | Claude | `claude/wp75-crew-engine` | Reserved | A fixture launch for HydroTrail produces every artifact with its approval; a live run on 5 ideas stays within the spike's cost. |
| WP76 | Growth drafts: email, social, SEO, launch plan, ads | 2 | Claude | `claude/wp76-growth-drafts` | Reserved | Every growth artifact exists as an approvable draft; nothing sends or posts. |
| WP77 | Wren chat and the approvals loop | 2 | Claude | `claude/wp77-wren-approvals` | Reserved | A founder runs the weekend from chat and cards; prompt-injection cases cannot trigger a side effect. |
| WP78 | Publishing un-park (WP29/30/31 slices) | 2 | Codex | `codex/wp78-publishing` | Reserved | An approved page is live on `{slug}.weekendmvp.app` on a test deployment; takedown works in under a minute. |
| WP79 | Tenant email engine | 2 | Codex | `codex/wp79-tenant-email` | Reserved | An approved four-email sequence sends to a test inbox on schedule; unsubscribe stops the next step. |
| WP80 | Credits live and the Growth plan | 3 | Codex | `codex/wp80-credits-growth` | Reserved | In Stripe test mode a Builder's Hub renewal grants 500 credits exactly once; Growth checkout works end to end. |
| WP81 | Paywall and upgrade UX | 3 | Claude | `claude/wp81-paywall` | Reserved | A Free founder who runs out mid-action upgrades and lands back on the same action, which runs once. |
| WP82 | Studio: images and video | 4 | Claude | `claude/wp82-studio` | Reserved | 20 image and 5 video test renders: every failure refunds once; cost per credit within the rule. |
| WP83 | Connectors: native social, ads, outbound sends | 5 | Codex | `codex/wp83-connectors` | Reserved | Approved posts publish to Instagram and Facebook Pages; ads launch only on an approved, ready campaign; all behind flags. |
| WP84 | Autopilot and growth UI | 5 | Claude | `claude/wp84-autopilot` | Reserved | Autopilot does only what D13 allows, per employee, off by default; every action audited. |
| WP85 | Members, multiple businesses, custom domains | 6 | Codex | `codex/wp85-members-domains` | Reserved | Editors see only invited businesses; Growth gets three businesses; custom domains verify with a subdomain fallback. |
| WP86 | Hire skipped roles, team variants, members UI | 6 | Claude | `claude/wp86-team-variants` | Reserved | Skipped roles can be hired; the course-idea team works; Members and Danger zone UI pass a11y-check. |
| WP87 | Program gate and launch review | 7 | Gate (Claude runs, Codex reviews) | `claude/wp87-program-gate` | Reserved | Full regression, load, cost, security and accessibility review pass; the owner gives go or no-go. |

## Build Platform Program

**Consolidation:** `codex/wp28-tenant-hosts` is the integration tip for Waves 0–3 platform work (WP19–28). Draft PR targets `main`. Revised v1 launch scope: `docs/wp/v1-scope-cut.md` (2026-08-12).

| WP | Title | Wave | Branch | Status | Definition of done |
|---|---|---|---|---|---|
| WP19 | Program freeze and recovery inventory | 0 | `codex/platform-wave0-manifest` | Complete — Wave 0 passed | Audits, rulings, UX brief, manifest, registry, session ledger, gate report, and restore plan pass independent review and are committed. |
| WP20 | Dependency, security, CI, test baseline, and read-only migration preflight | 1 | `codex/wp20-security-baseline` | Complete — Wave 1 passed | Both audits are clean; CI/lint/security/a11y gates run; routing regressions are covered; auth/environment inventory is complete. |
| WP21 | Convex Auth compatibility migration | 2 | `codex/wp21-convex-auth` | Development complete — Google/go-live activation deferred | Compatibility foundation and credential-backed Resend flow are green. Deterministic Google contracts pass; real Google E2E plus backup, dry run, production secrets, independent review, and approval remain go-live gates. |
| WP22 | Platform schema, state, and authorization | 2 | `codex/wp22-platform-contracts` | Complete — contract gate plus additive index amendment passed | Additive indexed contracts and two-user ownership/state-machine tests are frozen; WP23's exact active source-project lookup amendment passed independent review. |
| WP23 | Signed-in shell, dashboard, Explore, and intent | 2 | `codex/wp23-platform-explore` | Complete — code gate plus authenticated browser/a11y gate passed 2026-08-06 | Shell/dashboard/Explore and owner-scoped intent pass independent code review; safe signed-in desktop/mobile visual, keyboard, focus, and a11y evidence gathered live and recorded in `docs/wp/wp23-progress.md`. |
| WP24 | Credits and Stripe | 2 | `codex/wp24-credits-stripe` | Complete — test-mode code gate passed; activation pending | Exact-once Checkout/ledger/full-refund/dispute-created paths and legacy separation pass independent review. Credential-backed E2E plus partial-refund/dispute-resolution owner policy remain live blockers. |
| WP25 | Intake, briefs, projects, and public idea bridge | 2 | `codex/wp25-intake-projects` | Complete — code gate plus authenticated browser/a11y gate passed 2026-08-06 | Repository/own-idea intake, versioned briefs/projects, and public CTA pass code review; safe signed-in desktop/mobile autosave/conflict/focus/a11y evidence gathered live and recorded in `docs/wp/wp25-progress.md`. |
| WP26 | Durable workflow and Validation Reports | 3 | `codex/wp26-research-workflow` (integrated in consolidation branch) | `S1` complete 2026-08-06; `S2`–`S6` **deferred to v1.1** per `docs/wp/v1-scope-cut.md` | Contract subgate passed; full workflow/reports not required for repository-only v1.0. |
| WP27 | Structured renderer and isolated preview | 3 | `codex/wp27-site-preview` → `codex/wp28-tenant-hosts` | **Complete** — package gate passed 2026-08-06 | Preview is capability-scoped, expiring, non-indexable; `/build` and claim flow verified. Retention cron still required before public preview at scale. |
| WP28 | Tenant publish code, host routing, versions, leads, and runbook | 3 | `codex/wp28-tenant-hosts` | **Complete** — package gate passed 2026-08-07; **consolidation PR open** | Host matrix, publish/rollback, synthetic leads, activation runbook; no live wildcard until WP31. |
| WP29 | Project cockpit, revisions, and task refunds | 3 | `codex/wp29-project-cockpit` | **Paused** — site publishing parked for v1.1 (ruling 2026-09-25) | Cockpit + publish UX for repository path; full revision/refund UX deferred to v1.1. |
| WP30 | Trust, safety, abuse controls, and observability | 3 | `codex/wp30-trust-safety` | **Paused** — site publishing parked for v1.1 (ruling 2026-09-25) | v1.0 minimum: manual policy gate, kill switch, rate limits; full classifier corpus deferred. |
| WP38 | Super Admin and Operator Control Plane foundation | 3 | `codex/wp38-admin-plan` | Planned — v1.0 minimum slice parallel with WP29 | Bootstrap super-admin, audit, activation/rollback; full editorial/compiler UI deferred to Wave 5. |
| WP46 | Editorial admin and engine integration | 5 | `codex/wp46-admin-login-fix` (draft PR #94) | E0–E4 private workspace complete; E5 engine/check bridge in progress; E6 release bridge and E7 launch gate pending | Contract-v2 engine records enter a private, super-admin-only queue with verified checks and explicit human approval; release and public visibility require separate E6/E7 gates. |
| WP31 | Production activation, launch surface, and analytics | 4 | `codex/wp31-platform-launch` | **Paused** — site publishing parked for v1.1 (ruling 2026-09-25) | Owner-approved live payment, wildcard, rollback, stranger journey; see revised scope cut for launch bar. |
| WP32 | Signal ingestion and idea generation/scoring | 5 | `codex/wp32-idea-engine` | Pending WP26 contract + WP38 | Provenanced signals produce deduplicated, scored candidates in a super-admin-only review queue; no automatic publication exists. |
| WP33 | Owned idea-page compiler | 5 | `codex/wp33-idea-compiler` | Pending WP32 + WP38 | Engine-to-idea output meets fixed-corpus quality and a super-admin-only staged preview, approval, deploy-health-check, activation, audit, and rollback gate. |
| WP34 | Owned article compiler | 5 | `codex/wp34-article-compiler` | Pending WP32 + WP38 | Engine-backed article research meets provenance/SEO gates and a super-admin-only branch-first approval and activation gate. |
| WP35 | Owned programmatic compiler | 5 | `codex/wp35-programmatic-compiler` | Pending WP32 + WP38 | Engine taxonomy/keyword evidence meets provenance/build gates and requires audited super-admin approval before activation. |
| WP36 | Owned newsletter compiler | 5 | `codex/wp36-newsletter-compiler` | Pending WP32 + WP38 | Newsletter selects current engine signals and requires audited super-admin approval before any external send. |
| WP37 | Ideabrowser backlog and retirement | 5 | `codex/wp37-ideabrowser-offboarding` | Pending WP32-WP36 | Backlog is zero, all replacement gates pass, engine-only daily cycle works, defaults flip, and live credentials/config are retired by 2026-09-05. |

## Program Sequencing Rules

- **Consolidation first:** merge `codex/wp28-tenant-hosts` to `main` as one unit before opening new platform feature branches off `main`.
- WP20 is the implementation entry gate. No auth or dashboard merge starts while the production dependency audit remains red.
- WP23, WP24, and WP25 may proceed in parallel only after WP22 freezes schema/authz contracts and the orchestrator serializes shared-file changes.
- WP27 may begin only after WP26's named report/site-input contract subgate. WP28 owns host-routing code and the activation runbook; WP31 alone owns live wildcard/domain/payment activation.
- **Paused 2026-09-25:** site publishing (preview, publish, hosting, tenant sites, credits) is parked for v1.1, so WP29, WP30 and WP31 are paused. Product work leads with ideas (WP42 homepage, WP44 dashboard). The critical path below is kept for when publishing resumes.
- **v1.0 critical path (2026-08-12 scope cut):** WP29-min → WP30-min → WP38-min → WP31. WP26 S2–S6 is **not** on the v1.0 path (repository ideas only).
- WP38-min gates WP31 production activation. Full WP38 editorial/compiler surfaces remain required for Wave 5 (WP32–WP36).
- WP33-WP36 may proceed in parallel after WP32 freezes the engine record/eval API and WP38's admin seam is available. WP37 alone owns MCP configs and the final default/credential switch.
- The detailed risk, file boundaries, owner rulings, and gates in `docs/wp/program-manifest.md` are binding unless the owner adopts `docs/wp/v1-scope-cut.md` via a ruling.

### Supplied idea publishing

WP115 implements the dependency-ordered slices in docs/plans/idea-engine/publish-idea-build-design.md. See docs/wp/wp115-stories.md and docs/wp/wp115-progress.md.

### WP116 · Catalogue research scorecards

The catalogue migration preserves reviewed editorial ratings and evaluates published legacy ideas against research evidence. Scope and gates are recorded in the program manifest and WP116 progress log.

### WP117 · Public resource library

`codex/wp117-resources-library` builds the approved `/resources` hub and first-party reading routes. [Stories](wp/wp117-stories.md) and [progress](wp/wp117-progress.md) track the work. The [resource plan](plans/2026-11-30-resources-library-plan.md) covers the next-phase editorial skills.

### WP118 · Profile avatar

`codex/wp118-profile-avatar` lets a signed-in member upload a profile photo, use their Google photo, or show a blank placeholder from Settings, and shows it in the workspace account controls. [Stories](wp/wp118-stories.md) and [progress](wp/wp118-progress.md) track the work.

### WP119 · Member site menu on phones

`t3/mobile-dashboard-navigation` gives signed-in members the landing page's site menu on phones, in the workspace header and the idea reader's member header. [Stories](wp/wp119-stories.md) and [progress](wp/wp119-progress.md) track the work.

### WP120 · Member notifications inbox

`codex/wp120-notifications-inbox` adds a bell to the signed-in workspace header, an Updates panel, the `/dashboard/notifications` inbox, and an owner-only broadcast console at `/admin/notifications`. [Stories](wp/wp120-stories.md) and [progress](wp/wp120-progress.md) track the work.

### WP121 · Instagram IDEA guide enrolment

`codex/wp121-idea-guide-enrolment` connects opted-in Instagram followers to the 5-to-9 Starter through an authenticated Blotato webhook. [Stories](wp/wp121-stories.md) and [progress](wp/wp121-progress.md) cover checks and activation.

### WP122 · Five reviewed articles

`codex/wp122-reviewed-articles` publishes five guides on parallel work, spreadsheet ideas, freelance scope, prompt testing and design sprints. [Stories](wp/wp122-stories.md) and [progress](wp/wp122-progress.md) cover the release.

### WP123 · Second December article batch

`codex/wp123-reviewed-articles` publishes the reviewed launch, warranty, ecommerce, fintech and quote form guides with their downloadable examples. [Stories](wp/wp123-stories.md) and [progress](wp/wp123-progress.md) cover the release.

### WP124 · Evergreen Weekend MVP Live

`codex/wp124-evergreen-live` makes the public events hub follow actual session availability and keeps past builds useful between dates. [Stories](wp/wp124-stories.md) and [progress](wp/wp124-progress.md) cover the work.

### WP126 · Saturday workshop registration
Branch `codex/wp126-q1-live`. [Stories](wp/wp126-stories.md) and [progress](wp/wp126-progress.md) track the evergreen free calendar and consent-aware Beehiiv workflow.

### WP127 · Workshop administration
The [stories](wp/wp127-stories.md) and [progress](wp/wp127-progress.md) track free workshop management and Beehiiv reporting on `codex/wp126-q1-live`.

### WP128 · Luma workshop acquisition
[Stories](wp/wp128-stories.md) and [progress](wp/wp128-progress.md) cover read-only calendar tracking alongside direct signups on the Q1 branch.

### WP129 · Newsletter archive

`codex/wp129-newsletter-archive` shows recent public Beehiiv issues on the newsletter signup page and sends readers to Beehiiv for the full archive. [Stories](wp/wp129-stories.md) and [progress](wp/wp129-progress.md) cover the change.

### WP130 · Workshop launch readiness
[Stories](wp/wp130-stories.md) and [progress](wp/wp130-progress.md) cover the live calendar and website setup diagnostics after #418.

### WP131 · Workshop confirmations

[Stories](wp/wp131-stories.md) and [progress](wp/wp131-progress.md) cover branded single and multi-date confirmations and inbox verification.

### WP132 · Workshop calendar and direct landing pages

[Stories](wp/wp132-stories.md) and [progress](wp/wp132-progress.md) for the free workshop pages on `codex/wp132-workshop-pages`.

### WP133 · Workshop newsletter default

[Stories](wp/wp133-stories.md) and [progress](wp/wp133-progress.md) cover the initial selection and guest opt-out on free workshop forms.

### WP134 · Workshop registration analytics

[Stories](wp/wp134-stories.md) and [progress](wp/wp134-progress.md) cover the website funnel, campaign attribution, capacity and attendance in Admin → Workshops.

### WP135 · My workshops

[Stories](wp/wp135-stories.md) and [progress](wp/wp135-progress.md) cover passwordless self-service for free Saturday workshop guests.

### WP136 · Workshop emails

[Stories](wp/wp136-stories.md) and [progress](wp/wp136-progress.md) cover branded Resend reminders, changes, cancellations, postponements and replays.

### WP137 · Workshop illustrations

[Stories](wp/wp137-stories.md) and [progress](wp/wp137-progress.md) cover session-specific illustrations on the free calendar, workshop pages, social cards and single-workshop confirmation emails.

### WP138 · Release reliability

[Stories](wp/wp138-stories.md) and [progress](wp/wp138-progress.md) track the production dependency audit repair and isolated compatibility checks on Node 22.

### WP139 · Paid Build-Along settlement

[Stories](wp/wp139-stories.md) and [progress](wp/wp139-progress.md) track historical paid ticket ownership, retry safety and refund handling. Free registration and membership are separate.

### WP140 · Development-tooling audit

[Stories](wp/wp140-stories.md) and [progress](wp/wp140-progress.md) track the development dependency audit repair and the Convex client's bundled WebSocket fallback on Node 22.

### WP141 · Dashboard ticket lookup

Keep a valid paid Build-Along ticket visible on the member dashboard however many invalid historical orders that member has. Owned by 07. Settlement, refund, session, price and inventory rules from WP139 stay as they are. No schema change, data repair or reopening of sales. See the [stories](wp/wp141-stories.md) and [progress](wp/wp141-progress.md).
