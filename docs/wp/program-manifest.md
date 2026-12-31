# Program Manifest

Source of truth for the Weekend MVP Build Platform Program/Migration Lane. This manifest supersedes the proposed WP identifiers and operational sequencing in `docs/wp/program-platform-plan.md`. Workers may not re-litigate scope; disagreement or an `UNKNOWN` means stop and escalate to the orchestrator.

## Program

- **Name:** Weekend MVP Build Platform
- **Owner:** John
- **Orchestrator:** Codex `/root`
- **Branch:** `codex/platform-wave0-manifest`
- **Baseline commit:** `f35ccfd`
- **Goal:** Turn the existing validation/content site into a validation-first build platform where a user can preview a repository idea, sign up, pay, publish a tenant landing page, and manage research, tasks, revisions, leads, and credits from a signed-in workspace.
- **Launch target:** 2026-08-16 for the v1 repository-idea journey is **superseded for scheduling** by `docs/wp/v1-scope-cut.md` (2026-08-12). Security, ownership, payment, preview-isolation, restore, and super-admin gates are not waived. Consolidation branch: `codex/wp28-tenant-hosts`.
- **Independence deadline:** all live Ideabrowser dependencies retired by 2026-09-05 after replacement quality gates pass.
- **Non-goals:** Tier 2 application scaffolds, arbitrary code execution, code export, custom domains, subscriptions, night shifts, outbound email/ads/social automation, teams, referrals, and a public live-activity feed.
- **Source docs:** `AGENTS.md`, `AGENTS.workflow.md`, `.agentic-workflow.yml`, `docs/wp/RULINGS.md`, `docs/wp/program-platform-plan.md`, `docs/wp/platform-ux-brief.md`, `docs/PROJECT_STRATEGY.md`, Convex AI guidelines, and the Program Lane templates.
- **Required gates:** configured checks; zero unwaived high production dependency vulnerabilities on auth/routing/data paths; WCAG 2.1 AA; anonymous/cross-user denial; super-admin denial/allow matrix and immutable privileged-action audit; canonical/SEO regression; Stripe replay and concurrency; workflow retry/refund; preview isolation; tenant host matrix; policy/abuse; backup/restore; owner-approved production activation; engine/compiler evals.

## Binding Product Contract

- Public `/ideas/{slug}` remains the only canonical, shareable research page for a published idea.
- Signed-in Explore uses the same idea records and adds personal and project state. `Saved` and `Interested` are independent flags; `Building` is derived from an active project.
- Repository path: research -> free anonymous preview -> signup to keep -> checkout -> policy gate -> publish -> project.
- Own-idea path: signup -> first free Validation Report -> preview -> checkout -> policy gate -> publish -> project.
- Marketing uses dollars; credits are an internal task currency.
- Previews are private capability/owner artifacts with `noindex`, `noarchive`, private/no-store caching, disabled production lead capture, watermarking, and expiry. A public wildcard URL alone is not “non-shareable.”
- Tenant pages render only structured, schema-validated content. No raw HTML, JSX, script, arbitrary CSS, or client-supplied protocol is accepted.
- The operator control plane, Idea Engine review queue, canonical content compilers, activation, and rollback are `super_admin`-only. Customers may trigger bounded owner-scoped research/site workflows but never access editorial engine state or Weekend MVP publishing controls.
- `super_admin` is an explicit server-side capability, not a generic ownership bypass: no impersonation, arbitrary private-artifact browsing, client-side email check, direct ledger editing, or hard deletion.

## Wave 0 Audit Findings

1. Existing WP15-WP18 files are unrelated live work. Platform numbering therefore starts at WP19.
2. `npm run typecheck`, `npm test` (113 configured tests), and `npm run build` pass; the build produces 299 pages.
3. `npm run lint` is missing. CI also calls missing `check:links`, `check:stylesheets`, and `check:all-nav` scripts.
4. `npm audit --omit=dev` reports seven high-severity production vulnerabilities, including Next.js middleware/proxy bypass and direct Next, Convex, Sharp, Undici, and `ws` findings.
5. Convex Auth is absent and beta. The reserved Clerk-era `users` table conflicts with Convex Auth's owned tables; it must be migrated compatibly, never dropped/recreated.
6. The current plain Convex provider, public mutations, email gates, and client inputs provide no private platform authorization.
7. Legacy ship·able Stripe fulfillment is unsuitable for credits: its Convex mutation is public, all Checkout purposes are conflated, Convex failure still returns 200, and no durable idempotent ledger exists.
8. `@convex-dev/workflow` is installed but not mounted. There is no workflow manager, task state machine, worker lease, engine contract, telemetry, or eval harness.
9. Tenant routing, wildcard project association, reserved host policy, preview authorization, tenant CSP/cookie policy, site versions, leads, and rollback are absent. The legacy fallback origin is not operational.
10. Current publishing skills still depend on Ideabrowser and contain branch/deploy instructions that conflict with this workflow. There is no machine-readable MCP backlog inventory.

## Waves

| Wave | Purpose | Entry Criteria | Parallel Work | Gate | Exit Criteria |
|---|---|---|---|---|---|
| 0 | Audit, rulings, UX contract, registry repair, manifest | Owner starts Wave 0 | Three read-only audits | Docs-only profile: YAML parse, diff check, independent manifest review | Manifest and gate artifacts committed; baseline runtime failures assigned to WP20 without waiver |
| 1 | Reversible security, CI, environment, dependency baseline, and read-only migration preflight | Wave 0 docs gate passed | Test/CI, dependency investigation, and read-only inventory may split by non-overlapping files | Full checks, audit, canonical-host suite, production row/env inventory | WP20 green; no unwaived high auth-path finding; Wave 2 inventory ready |
| 2 | Auth, authorization, schema, shell, Explore, billing, intake | Wave 1 passed; production inventory and restore plan ready | UI shell may run beside auth; after WP22, WP23-WP25 may run in parallel with serialized shared-file windows | Auth, ownership, schema, ledger, intake, SEO/a11y | Stable authenticated project and money contracts |
| 3 | Research, preview renderer, tenant publish code, project operations, operator control plane | Wave 2 passed | WP27 may start after the named WP26 report/site-input contract subgate while remaining M3 work continues | Workflow/refund, engine quality/cost, preview, tenant-code, lead, policy, super-admin authorization/audit gates | Complete staging journey and operator foundation with no production domain or live-charge activation |
| 4 | Production activation and launch surface | Wave 3 passed; backup, dry-run, owner approval | Marketing/case-study work may run beside gate rehearsal | Real payment smoke, wildcard/rollback, stranger journey, analytics | v1 live and verified; exact counts recorded |
| 5 | Idea Engine expansion and Ideabrowser retirement | M3 contract stable; provider/eval choices ruled | WP33-WP36 run in parallel after WP32 and compiler API freeze | Fixed-corpus quality gates per compiler; engine-only daily cycle | Live tool dependency removed before 2026-09-05 |
| 6 | Closeout and durable knowledge | Waves 4 and 5 complete | Independent final review and docs audit | Full checks, runbook review, recovery reconciliation | Program closed with no orphaned UNKNOWNs |

## Work Package Sequence

```text
WP19 Program freeze
  -> WP20 Security/tooling baseline
      -> WP21 Auth compatibility migration
          -> WP22 Platform schema + authorization contracts
              -> WP23 Shell/Explore -------+
              -> WP24 Credits/Stripe ------+-> WP26 Workflow + M3 reports --+
              -> WP25 Intake/projects -----+-> WP27 Renderer + preview -----+-> WP28 Tenant code/hosts/leads
                                                                                 -> WP29 Project cockpit/revisions
                                                                                 -> WP30 Trust/safety/observability
                                                                                 -> WP38 Super-admin/operator foundation
                                                                                 -> WP31 Launch activation/surface

WP26 + WP38 -> WP32 Admin-only signals + idea generation -> WP33/WP34/WP35/WP36 admin-only compilers -> WP37 Offboarding
WP31 + WP37 -> Wave 6 closeout
```

`convex/schema.ts`, `convex/convex.config.ts`, `middleware.ts`/`proxy.ts`, `package-lock.json`, generated Convex files, webhook routes, ledger mutations, MCP configs, and production migrations have one writer per merge window. Parallel work may prepare new files against frozen contracts, but the orchestrator serializes these seams.

## Manifest Entries

| ID | Area | Files | Verdict | Risk | Wave | Worker | Dependencies | Boundary | Gate | Unknowns | Irreversible | Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| WP19 | Program freeze and recovery inventory | Program docs, workflow config, registry | In scope | High | 0 | Orchestrator + high reviewers | None | Docs only | Unique WP IDs; contradictions resolved; independent review; commit | Production data/env counts remain inventory items | No | This package is Wave 0 |
| WP20 | Dependency, security, CI, test baseline, and migration preflight | `package*.json`, `.github/workflows/ci.yml`, security/redirect tests, `.env.example`, redacted inventory evidence | Required before auth | Critical | 1 | High security worker | WP19 | Dependencies, CI, tests, automated a11y tooling, and read-only production row/env inventory; no feature UX or mutation | `npm audit --omit=dev` has no unwaived high finding; runnable lint/CI; typecheck/test/build; host regression; `users`/`saved_ideas`/Stripe/env inventory complete | Exact compatible Next/Convex/Sharp upgrades; browser/a11y runner; credential availability | No | Do not use blind `npm audit fix --force`; never record PII or secret values |
| WP21 | Convex Auth compatibility migration | `convex/schema.ts`, new auth/config/http files, root provider, auth routes/tests | Migration required | Critical | 2 | High auth worker | WP20 inventory/security gate; backup plan | Sole owner of auth schema/provider; route protection must not take tenant routing | Development: credential-backed Resend session/dashboard plus deterministic Google/logout/callback/expiry/same-email/anonymous/canonical contracts. Go-live: credential-backed Google redirect/callback/session/logout | Convex Auth beta/Next 16 viability; account-linking policy; email provider | Production auth rows and key rotation only after separate owner-approved execution record | Owner deferred credential-backed Google E2E to go-live; keep user IDs and optional legacy fields |
| WP22 | Platform schema, state machines, and authorization | `convex/schema.ts`, `convex/platform/{validators,authz,transitions}.ts`, ownership/state tests | Required | Critical | 2 | High data/security worker | WP21 development gate | Sole schema writer; freeze tables/validators/generated API for parallel WPs | Two users/two projects denial matrix; bounded indexes; valid transitions; isolated deploy | Resolved: soft-delete/archive only; no generic admin bypass; no user uploads and 256 KiB generated document bodies | Additive only; later narrowing separately gated | Defines projects, briefs, submissions, intents, tasks/steps, documents/citations, sites/versions, leads, audit, credits, purchases, runs. WP38 may add only an explicit audited operator capability; it does not weaken owner authorization. WP23 gate authorized one additive active-source-project compound index amendment. |
| WP23 | Signed-in shell, dashboard, Explore, and idea intent | `app/dashboard/**`, `components/platform/{shell,explore}/**`, `convex/platform/ideas.ts` | Required | High | 2 | Mid UI worker + high auth review | WP22 | Dashboard shell/home/Explore and idea-intent functions; no marketing/global-nav rewrite | Responsive keyboard navigation, AA contrast, state persistence/ownership, pagination/search/filter | Resolved: deterministic canonical score/recency ranking plus bounded saved/interested category affinity | No | Reuses public records; no duplicate research corpus; existing authenticated route tree is retained to avoid parallel route ownership conflicts |
| WP24 | Credits, Checkout, ledger, refunds, and disputes | Platform billing Convex modules, new purpose-specific Stripe routes, billing UI/tests | Replace/segregate legacy path | Critical | 2 | High payments worker | WP22 | Platform billing namespace only; never extend legacy ship·able fulfillment | Concurrent spend, exact-once grant/debit/full-refund/dispute-created, forged-price denial, delayed/replayed/unordered event suite | Partial refunds and dispute resolution require an owner-approved contract; tax/VAT; portal value | Live Stripe objects and append-only ledger in Wave 4 | Test-mode code gate passed; unsupported partial/refund-resolution events fail before mutation and block live activation |
| WP25 | Repository/own-idea intake, briefs, projects, public CTA | Public idea CTA seam, `app/dashboard/new/**`, intake/project cards, project/brief functions | Required | High | 2 | Mid UI + high data review | WP22; CTA URL contract frozen | Own intake/project modules; public idea edit limited to CTA; preserve canonical/JSON-LD | Both paths create one owner-scoped, resumable, confirmed versioned brief; CTA on every idea; SEO/a11y | Resolved: editable draft until confirmation; immutable confirmed revisions; Cal.com deferred | No | Repository source snapshot is immutable/versioned; existing authenticated route tree is retained for parallel merge safety |
| WP26 | Durable task workflow and M3 Validation Reports | Workflow mount/manager, engine contracts/providers, tasks/runs, report compiler/renderer/evals | Ready to open (stories frozen 2026-08-06) | Critical | 3 | High AI/backend worker | WP24 and WP25 | Workflow/M3 only; first subgate freezes versioned report and site-input contracts; external steps use stable idempotency keys; no long Next request | Contract subgate; resume/retry/cancel/timeout/onComplete; exact refund; citations/competitors/scores; cost under owner cap; PII-redacted telemetry | Workflow execution runtime (candidate: Vercel Workflow DevKit) remains an implementation-time engineering choice, not an owner ruling | Live external jobs only in Wave 4 | WP27 may start after the contract subgate, not merely because WP26 opened. Model/search providers, cost cap, and retention are ruled 2026-08-06 (see Rulings Applied); real provider calls stay isolated-fixture-only until the WP26 worker's own test-mode gate passes, mirroring WP24's test-mode-first pattern. |
| WP27 | Structured site renderer and isolated preview | Site config/version functions, `app/build/[slug]/**`, `app/preview/[token]/**`, renderer/components, metadata/security tests, plus the one ruled additive `preview_capabilities` table | Stories frozen 2026-08-06 | Critical | 3 | High publishing worker + mid UI worker | WP25 (passed) and the WP26 report/site-input contract subgate (passed) | Structured renderer and preview path; no host cutover. One additive schema table only — `convex/schema.ts` stays a serialized one-writer seam | Owner/capability-only preview; noindex/noarchive/no-store; expiry/watermark; disabled leads; schema/XSS/CSP tests **per template** | Resolved 2026-08-06: 7-day reusable capability; three templates with a picker | No | Anonymous repository generation may occur, but resulting artifact must use a scoped capability. Frozen WP22 tables all require `ownerId`, so the anonymous artifact needs the ruled additive table; template choice lives in a WP27-owned `SiteRenderSpec` wrapper, not in the frozen `SiteInputPayload`. `/build/{slug}` currently 404s with four inbound links from merged code — WP27-S2 must land before the platform branch merges to `main`. |
| WP28 | Tenant publish code, host routing, versions, leads, and activation runbook | `proxy.ts`/`middleware.ts`, host resolver, `next.config.ts`, tenant route, site/lead APIs, Vercel runbook | Absent; current fallback unsafe | Critical | 3 | High publishing/security worker | WP21, WP22, WP27 | Sole owner of reversible host-routing code, tenant metadata, lead endpoint, and dry-run/runbook; no production wildcard/domain activation | Apex/www/tenant/reserved/unknown/preview matrix; atomic publish/rollback in staging; host-only cookies; self-canonical; host-derived synthetic leads; privacy/rate limits | Keep/remove legacy fallback; reserved names; staging environment; live lead retention | No; production activation and customer PII are excluded | Unknown tenant is 404; WP31 alone owns live wildcard/domain/payment activation |
| WP29 | Project cockpit, tasks, artifacts, revisions, and refunds | Project pages/components, task/document/revision functions | Required | High | 3 | Mid UI + high workflow/payments review | WP24, WP26, WP28 contracts | Project workspace and revision task types only | Owner isolation; live status a11y; revision changes staged/live version; debit/refund exact once | Launch task granularity | Live revision job in Wave 4 | Status derives from server workflow, never client claims |
| WP30 | Trust, safety, abuse controls, and observability | Policy validators/classifier, rate limits, kill switch, AUP/terms, alerts/ops queries | Required before public publish | Critical | 3 | High security/AI worker | WP26-WP29 | Policy transition and operational controls; no launch copy | Red-team corpus; manual review; project kill switch; free-preview/report abuse; audit event; stuck-job/reconciliation alerts | Prohibited content policy, escalation owner, classifier | Policy activation only | Generated structured content remains binding for v1 |
| WP38 | Super Admin and Operator Control Plane foundation | `app/admin/**`, `components/admin/**`, narrow admin/authz/audit Convex modules, admin security tests | Required before production activation | Critical | 3 | High security/auth worker + independent reviewer | WP21, WP22, WP24, WP26-WP30 | One explicit `super_admin`; admin shell, aggregate operations, controlled commands, immutable audit, and reusable editorial authorization seam; no subscription UI or generic private-data bypass | Anonymous/customer/admin denial matrix; bootstrap cannot self-elevate; every privileged mutation audited; re-auth/confirmation for dangerous actions; noindex/cache denial; responsive WCAG AA | Exact stronger-auth mechanism for dangerous production commands may be selected during WP38 implementation but must pass before activation | Admin role bootstrap and live commands only in owner-approved activation window | Foundation only: WP32 adds engine review, WP33-WP36 add compiler-specific surfaces. The owner bootstrap identifier stays in deployment configuration, never Git/client code. |
| WP31 | Production activation, launch surface, analytics, and case studies | Homepage composition, `/build`, pricing, cases, `lib/track.ts`, runbooks/gate report | Required | Critical | 4 | Mid marketing/UI worker + independent high gate runner | WP20-WP30 and WP38; owner approval | Public launch surface and production activation only | Full checks, real payment smoke, wildcard and prior-version rollback, stranger journey, super-admin command audit, truthful events/counters | Final copy; case-study candidates; target date feasibility | Charges, domain activation, public tenant sites | Dollars on marketing; no client-confirmed money events |
| WP32 | M1 signals plus M2 idea generation/scoring/review | `convex/engine/**`, crons, provider adapters, super-admin review UI, evals | Absent | High | 5 | High AI/data worker | WP26 contract and WP38 admin foundation | Signals/candidates/review only; `super_admin` access; no automatic publish | Idempotent harvest; provenance/licensing; dedupe; calibrated scores; explicit super-admin approval; anonymous/customer denial | Providers, cadence, locale, semantic dedupe, threshold | No | Customers can trigger bounded M3 reports but cannot browse signals, candidates, configuration, or editorial queues. |
| WP33 | Owned idea-page compiler | `.claude/skills/publish-idea/**`, associated scripts/evals and narrow admin content surface | Replace live MCP path | Critical | 5 | High content/AI worker | WP32 and WP38; compiler API/eval freeze | Idea compiler only; `super_admin` draft/review/publish; branch-first; no direct-main push or automatic publish | Fixed corpus vs baseline; seven-section completeness; citations; admin denial/approval audit; preview; deploy-health-check-then-activate ordering; rollback | Judge weights/corpus | Production content activation only after explicit super-admin approval | Historical Ideabrowser mentions may remain |
| WP34 | Owned article compiler | `.claude/skills/publish-article/**`, article keyword inputs/evals and narrow admin content surface | Replace stale sourcing | High | 5 | High content/AI worker | WP32 and WP38; compiler API/eval freeze | Article compiler only; `super_admin` draft/review/publish; no automatic publish | Fixed corpus, provenance, SEO/AEO, citations, admin denial/approval audit, branch-first preview and activation | Keyword provider and freshness | Production content activation only after explicit super-admin approval | Runs parallel with WP33/35/36 |
| WP35 | Owned programmatic compiler | `.claude/skills/publish-programmatic/**`, keyword/tag provenance/evals and narrow admin content surface | Replace stale sourcing | High | 5 | High content/AI worker | WP32 and WP38; compiler API/eval freeze | Programmatic compiler only; `super_admin` approval; no automatic publish | Source-dated keyword evidence, taxonomy, internal links, build, admin denial/approval audit | Volume provider | Production content activation only after explicit super-admin approval | Runs parallel with WP33/34/36 |
| WP36 | Owned newsletter compiler | `.claude/skills/newsletter/**`, newsletter docs/scripts/evals and narrow admin content surface | Replace MCP/legacy paths | High | 5 | High content/AI worker | WP32 and WP38; compiler API/eval freeze | Newsletter compiler only; `super_admin` approval; no automatic external send | Engine-only selection, current App Router/MDX paths, admin denial/approval audit, rendered/send dry run | Beehiiv send approval and cadence | External send requires explicit super-admin approval | Runs parallel with WP33/34/35 |
| WP37 | Ideabrowser backlog, default flip, and retirement | MCP configs, active skill defaults, agent docs, backlog ledger, closeout ruling | Blocked until replacement passes | Critical | 5 | High integration worker + independent reviewer | WP32-WP36 | Sole owner of configs/default flip/credential removal | Backlog count zero; all compiler gates pass; engine-only idea+newsletter cycle; scoped live-dependency grep; rollback tag | Exact expiry/cancellation time; backlog IDs/status | Subscription lapse and credential removal | Do not require zero historical textual mentions |

## Owner Rulings Required Before Their Gates

| Needed By | Question | Default Until Ruled |
|---|---|---|
| WP21 | When Google and magic-link produce the same email, may accounts link automatically? | Do not auto-link; require a verified signed-in linking flow |
| WP24 live mode | What happens after a pack refund/dispute when granted credits were spent? | Suspend paid actions and allow a negative balance; never silently delete ledger history |
| WP24 live mode | Are tax/VAT handling and a customer portal required for v1 credit packs? | Remain in Stripe test mode; no live sale until the owner/accountant approves tax treatment. Defer the portal unless it has a concrete pack/refund job. |
| WP28 | Is the dead legacy fallback removed or replaced, and which subdomains are permanently reserved? | Remove fallback from tenant hosts; unknown/reserved hosts return 404 |
| WP28/WP31 | Which staging host is approved, and what is the tenant-lead retention period? | Use isolated preview deployments with synthetic leads only. Store no production tenant leads until owner-approved retention/privacy text is recorded. |
| WP30 | Prohibited-content policy, regulated claims, manual escalation owner, and retention/deletion periods | No public publish without manual approval |
| WP31 | Is platform-first homepage positioning approved as the primary promise? | `/build` launches additively; homepage replacement waits |
| WP37 | Exact Ideabrowser expiry/cancellation time and authoritative backlog inventory | No config/key removal |

## Rulings Applied

| Date | Entry | Question | Ruling | Decider |
|---|---|---|---|---|
| 2026-08-05 | Domain | Brand and host model | Keep `weekendmvp.app`; platform at `/build`; customer sites at `{project}.weekendmvp.app` | Owner |
| 2026-08-05 | Auth | Provider | Convex Auth with magic link and Google; time-box beta integration and escalate if the security gate fails | Owner |
| 2026-08-05 | Auth | Google activation timing | Resend magic links gate development; credential-backed Google OAuth E2E is required at go-live and does not block WP22 | Owner |
| 2026-08-05 | WP22 | Data lifecycle | Archive/soft-delete only in v1; ledger/audit remain immutable; physical deletion waits for a later policy and gated migration | Owner |
| 2026-08-05 | WP22 | Private access | Owner-only; no support/admin bypass or impersonation path in v1 | Owner |
| 2026-08-05 | WP22 | Document storage | No user uploads; generated bodies are capped at 256 KiB, child rows hold unbounded collections, and large assets use storage references | Owner |
| 2026-08-05 | WP23 | Recommendation v1 | Deterministic canonical rank with bounded saved/interested category affinity; no LLM or duplicate corpus | Orchestrator |
| 2026-08-05 | WP25 | Brief lifecycle | Editable resumable drafts; immutable confirmed versions; later edits create a new revision; Cal.com deferred | Orchestrator |
| 2026-08-05 | WP23 | Active source-project lookup | Add exact owner/source-idea/archive index; no arbitrary window or unbounded filter | Orchestrator |
| 2026-08-05 | WP24 | Refund/dispute boundary | Full refund and dispute-created only in current test-mode contract; partial and resolution paths blocked pending owner-approved live extension | Orchestrator; owner required before live mode |
| 2026-08-05 | Free hook | What is free? | Repository idea gets anonymous preview; own idea gets first report after signup | Owner |
| 2026-08-05 | UX | Signed-in model | Hilos-inspired workspace plus Explore over the canonical public idea corpus | Owner |
| 2026-08-05 | Billing | Launch prices | Pricing in plan §5 approved; exact Stripe objects wait for test-mode WP24 | Owner |
| 2026-08-05 | Idea Engine | Renew or replace Ideabrowser | Do not renew; replace M1-M4 and quality-gate every compiler before removal | Owner |
| 2026-08-05 | Numbering | Resolve collisions | Platform begins WP19 and manifest owns remapping | Orchestrator |
| 2026-08-06 | WP26 | Model/search providers, cost cap, retention | OpenAI GPT for synthesis; Perplexity API for market/community research (citation-only, no republishing); $4.00/report hard cost cap with retry-once-then-refund; cached research retained indefinitely as an owned asset | Owner |
| 2026-08-06 | WP27 | Anonymous preview storage, capability lifetime, template set | Add one additive `preview_capabilities` table (frozen tables cannot hold an ownerless artifact); 7-day reusable capability with server-side expiry; three templates with a picker, with per-template XSS/a11y matrices as the accepted cost | Owner |
| 2026-08-06 | WP26 | Exact model pin and keyword-data provider | `gpt-5.6-sol` for synthesis/scoring (pin the dated snapshot at implementation); DataForSEO for keyword volume/CPC/competition. Full run prices at ~$0.52, ~$1.04 with retries — well inside the $4.00 cap. No LLM may synthesize keyword metrics. | Owner |
| 2026-08-06 | WP38 | Super-admin and editorial control | One server-verified super-admin controls the operator plane, Idea Engine/editorial queues, canonical content compilation, activation, and rollback. Customers keep owner-scoped product workflows only; no generic bypass or impersonation. | Owner |

## Dispatch Rules

- The orchestrator creates each WP's `wpNN-stories.md` and `wpNN-progress.md`, assigns one bounded worker, and records the session before implementation.
- High-tier workers own auth, security, architecture, schema, payments, publishing, AI behavior, migrations, and final review. Mid-tier workers own bounded UI work after contracts freeze.
- Workers may create new files inside their boundary. Shared seams require an explicit integration window from the orchestrator.
- A worker stops on an unknown, file-boundary expansion, missing owner ruling, dependency-risk increase, production target, or destructive step.
- Gate runners are read-only and findings-first. The worker that built a WP does not provide its only review.
- Production changes, external sends, charges, DNS/domain mutation, key rotation/removal, and data backfills require the recorded approval and restore steps in `backup-restore.md`.
- Canonical Weekend MVP content compilation, production activation, rollback, and Idea Engine/editorial access additionally require a server-verified `super_admin` and an immutable privileged-action audit record.


## WP44 audit repairs — frozen 2026-09-26

Owner authorized implementation and UX recommendations on PR #81. Lane: Program/Migration; candidate `6891d86d03289c3c57603b6424f5d7b03ce61a50`, base `90859fb2`; audit `7cf31dea`. Implementation branch `codex/wp44-audit-fixes` in the existing isolated audit worktree. Audit report and repair plan are in `docs/reviews/`. This scope supersedes proposal-only status, not the separate subscription/production gates.

| Slice | Scope / writer | Acceptance / wave |
|---|---|---|
| R-backend | Backend worker: `convex/**` (sole schema/generated writer), `app/api/subscribe/route.ts`, backend tests; optional new pure helpers in `lib/dashboard/` by coordination | Complete paginated discovery/search/saves with truthful counts; old API compatibility; exact plan invariants and stale-confirmation contract; archive/restore; soft-delete collections/notes; normalized subscription claims. Runtime boundary tests. Reversible additive code wave. |
| R-ux | UX worker: `components/platform/**`, `components/ideas/SaveIdeaButton.tsx`, `lib/pending-save.ts`, UI helpers/tests | Wire backend pagination/contracts; no lost draft pages; clear optional setup; reliable save retries; visible errors; explicit plan action; honest Finished copy; archive/restore; safe focus, short viewport/zoom, score context. Reversible code wave. |
| R-runtime | Runtime worker: `app/api/**` except subscribe, `lib/mdx.tsx`, `lib/sitemap-data.ts`, canonical prompt resolver, `next.config.ts`, package/lock, scripts and route/build tests | Verified auth and honest outages; narrow file traces; canonical content/export; real guard assertions; scoped dependency fixes; disposable real-backend setup and repeatable browser harness. Reversible code wave. |
| R-gate | Independent review and orchestration | Typecheck, lint, full tests, production build, production/full audits, trace inventory, actual local schema/codegen and browser journeys where environment permits. Record unavailable credential-backed gates honestly; do not deploy to production. |

No production mutation, paid activation, publishing activation, merge or deployment. Existing data preserved. Legacy adapters remain through frontend rollback and retire only in a later gated cleanup. Subscription implementation remains a separate WP. Workers may not broaden shared file boundaries.

## WP104 · Landing-page editor migration

Base 43721c0f includes the nine routes inventoried at a3ae45f6. The additional proof-of-work page is outside this migration. Copy is currently coupled to layouts, offers, clocks, subscription gates and structured data. Moving these behaviours into editable fields would break their existing contracts.

| Wave | Scope | Gate |
| --- | --- | --- |
| 0 | Isolated Keystatic spike, bound operator access, JSON singletons, GitHub branch workflow and full-page visual baselines from main | Prove routing, local saving, GitHub sign-in surface, production refusal without configuration, reproducible screenshots and repository checks. Record any incompatible mount or unverified mode before migrating. |
| 1–9 | Guide, 5-to-9 starter, starter kit, Shipable, Dare on owner opt-in, live hub, 48 hours, Build-Along, home. One review per page. | Reader/section parity, exact visual and JSON-LD comparison, existing behaviour and full quality checks on each step. |
| A–C | After the first migrated guide, review the separate AI proposal UI, generation and approved branch writes in three steps. | Validate schema and locked values, owner-only access, cost and rate controls, no persistence before approval, branch-only writes. |

The operator controls merges, repository branch protection and deployment credentials. Production filesystem writes would contradict the storage rule, so the production-without-GitHub case must demonstrate refusal. A standalone integration test can separately exercise upstream local storage under an optimized build.

## Owned Pain Engine replacement audit (29 November 2026)

Base 0a2f9e92. The editor needs a recurring queue of defensible startup ideas, one human review session and a public WeekendMVP page. Public releases and the held idea backlog are outside this change.

| Wave | Risk and boundary | Exit gate |
| --- | --- | --- |
| 1, input integrity | Isolate fixture reviews, persist live/fixture provenance and enforce it at the private import boundary. Retain readable historical decisions, refuse unknown provenance for new imports. | Real fixture CLI cannot create a live candidate. Approved live round-trip and negative server validation tests pass. |
| 1, discovery and skill entry | Close Reddit per owner decision, limit discovery to public GitHub information, make the repository skill default to free discovery, document supported requests and unmet parity. | No paid-provider fallback or private repository source in default discovery. Focused tests and repository checks. |
| 2, evidence quality | Replace generic factual prose with claim-level receipts, independent-report counting, distinct source and finding identities, corpus dedupe and a title/draft intake. | Blind review of representative drafts, repeated-source and single-report negative cases, comparison to prior skill contract. |
| 3, editorial operations | Private recurring run queue, scheduler, signed-in review, revision-bound approvals, health-aware releases, retry reconciliation and operating metrics. | Nontechnical editor completes a staged run from intake to verified reader URL, with retry, reject, pause and stale-release drills. |
| 4, cutover | Shadow batches, owner review and explicit production activation. Paid critics and commissioned images are optional future decisions. | Owner accepts throughput, evidence and recovery results before enabling a schedule or releasing any backlog. |

Wave 1 is the implementation boundary of this audit. Hosting, schedule, release enablement and migration of historical reviews require separate verification. See docs/reviews/pain-engine-ownership.md for findings and operator acceptance criteria.

Audit amendment before implementing the evidence repair: a tracked one-review, zero-engagement example reproduces false claims of independent demand. Pull forward the bounded writer correction from wave 2: generate factual summaries from actual counts, remove unsupported cross-source/workaround assertions and stop awarding deep research solely for word count. Gate with singleton, multi-report and normal publishing tests. The broader claim graph, intake and scheduling work retains its sequence.

The local extraction check on "I lost $1200 this week" emitted a $120 price. The bridge audit also demonstrated a source-URL collision discarding distinct observations. Pull these two bounded wave 2 corrections into the current repair: qualify monetary observations before labeling prices and preserve one claim per distinct finding while deduplicating source documents. Gate the full bridge round-trip and the specific negative examples. A general claim-level article compiler remains future work.

Release packaging gate: after a successful build, the sitemap server trace included the editorial OG image corpus and failed the repository's existing trace check. Correct the sitemap packaging boundary, retaining its canonical URL set and the listing/detail art behavior. Rebuild, run sitemap tests, and verify the existing trace guard without relaxing it.

## Supplied idea publishing program (29 November 2026)

Freeze the owner-approved scope and exit criteria in docs/plans/idea-engine/publish-idea-build-design.md. Audit found a discovery-only skill, a cache-backed broad collector, and an approved-record private import. Retain those entry points. Deliver A contracts and evaluations, B targeted intake, C composition and fresh critique, D private ingest and review, E managed staging and rollback in order. Gate F1 on a benchmarked authorized runtime, F2 on F1, and recurring preparation on two accepted shadow weeks. Candidate content stays outside Git. The owner merges, deploys and makes activation decisions.

## Catalogue research scorecards (29 November 2026)

Program/Migration lane. The production member inventory found 231 eligible ideas, 180 complete numeric score sets and 51 incomplete sets. Only one row carried the new editorial method. Two older MDX articles include verbatim score summaries. Legacy manifest inputs and managed revision inputs have different ownership.

Freeze three implementation slices: an evidence assessment and reproducible inventory, a revision-bound reversible catalogue update, and shared reader output. Preserve reviewed editorial ratings. Withhold numeric estimates when evidence cannot support a dimension and show the evidence gap. Gate production waves on read-only inventory, source validation, a representative canary, published-reader agreement, retry and rollback tests. Exclude unreleased and withdrawn ideas. Preserve the article release controls. Run recurring reassessment for eligible changed or due inputs.

## WP126 · Q1 Live registration (31 December 2026)

One coordinated feature branch with isolated story boundaries. The two Claude Starter commits from #407 are applied locally on f669f55e. The remote PR remains John's. The old WP125 waitlist sketch is superseded. John confirmed the free January 23 slot replaces the paid proposal. No production writes, sends, campaign activation or deployments in this work.

| Wave | Boundary | Risk and gate |
| --- | --- | --- |
| 0 | Audit, register scope, freeze contracts | Config assumes Luma and a linked idea. Both editor validators encode past offers. Legacy paid checkout is authenticated and November-specific. New jobs must not use the tenant sender. |
| 1A | Public Live UI, editorial contract, sessions, availability display and confirmation | Preserve HydroTrail. Test exact boundaries, themed rollover, no-open and inaccessible states. |
| 1B | Guest registration API, Convex schema, private operations, delivery queue | Authoritative transactional counts, replay-safe writes, fail closed without operator open. Isolated concurrency and lifecycle tests. |
| 1C | Site links, Starter, archives and attribution | Preserved Starter hero and end, consent, no stale event markup. |
| 2 | Transactional delivery, opt-in Beehiiv segmentation and attendance follow-up | Test doubles only, verified identities and idempotence. No credentials in public output. |
| 3 | Integration, QA and operating notes | Full quality checks, isolated clock and mobile journeys, reconciliation and rollback. External activation stays separate. |

Scope amendment before the multi-date extension. John chose a date checklist and “Select all open workshops”. Preserve each approved revision, return per-date outcomes, send a single summary for new seats and retain separate reminders and attendance for each workshop. Gate on mixed availability, duplicate retries, cancelled seats, local dates and one calendar file.

## WP127 · Workshop administration (31 December 2026)

John requested signup management and insights inside the existing admin dashboard. Audit found the public booking and queue in WP126, protected internal operations only, a shared /admin navigation and a super-admin binding checked by Convex. A requested newsletter preference or a successful delivery job cannot prove a confirmed subscription. No public access to the roster, rooms, or provider data. No production deployment or sending.

1. Freeze shared types for bounded, current roster and performance reporting. Keep sensitive operations in Convex behind verified super-admin checks.
2. Record Beehiiv status at sync time. Provide a refresh that reads the provider without subscribing, tagging, reactivating or sending. Retain an explicit unknown state and timestamp.
3. Add /admin/workshops with the existing admin navigation, signup and attendance insights, session controls, searchable roster, email status and recovery.
4. Gate anonymous and ordinary member denial, correctness of aggregates and changes, private data boundaries, accessibility, production build and full tests.

## WP128 · Luma acquisition reporting · 31 December 2026

John identified Weekend MVP Live as an additional acquisition channel. The existing site only links to Luma. The public calendar identifies cal-4uocICaFyJvslvM, and the current Luma API requires a calendar-scoped key. No calendar credentials were present in local configuration or the Vercel environment listing. A full guest CSV export can support accounts without API access.

1. Add a GET-only, calendar-bound, paginated reader and guest CSV fallback to protected Workshop administration. Keep Luma registrations distinct from site seat inventory and email jobs.
2. Compare approved people by normalized, keyed email fingerprint across Luma and site registrations. Keep waitlist and pending counts, ticket check-ins and online join clicks distinct. Discard raw guest data and private event fields.
3. Schedule bounded refreshes, preserve the previous complete result on failure and provide explicit freshness and operator controls. Gate anonymous denial, malformed and partial results, cross-channel and ticket deduplication, dashboard states, build and documentation. No production deployment or Luma mutations.

### WP128 owner amendment · Free Luma only

John ruled out Luma Plus. This supersedes the API key, scheduled pulls, and manual provider refresh above. Use built-in CSV downloads for Luma guest reporting and a tracked website link in Admin for signups originating on Luma. Preserve consent, first-touch credit, deduplication, inventory isolation and separate attendance signals. No new provider credentials, paid plan, browser scraping, or public listing changes.
