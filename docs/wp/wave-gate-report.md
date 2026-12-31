# Wave Gate Report

A later wave cannot start until the prior gate is green or the owner records an explicit exception. Wave 0 uses the configured docs-only gate profile; baseline runtime failures are not waived and become WP20's blocking acceptance criteria.

## Wave 0 - 2026-08-05

- **Wave:** Audit, rulings, UX contract, registry repair, and manifest freeze
- **Gate runner:** `/root/audit_publishing_ai` follow-up review; orchestrator remediation
- **Branch/worktree:** `codex/platform-wave0-manifest`, primary checkout
- **Baseline commit:** `f35ccfd`
- **Artifact commit:** The Wave 0 freeze commit containing this report; resolve from git history
- **Environment:** Local macOS/zsh; repository synchronized with `origin/main`; no production mutation
- **Database/data isolation:** Read-only code/schema audit; no Convex functions or data migrations executed
- **Checks run:**
  - `npm run typecheck` — pass
  - `npm test` — pass, 113 configured tests
  - `npm run build` — pass, 299 pages
  - `npm run lint` — unavailable; no script
  - `npm audit --omit=dev` — fail, seven high-severity production findings
  - `git diff --check` — pass in independent review and after remediation
  - `.agentic-workflow.yml` YAML parse — pass
- **Critical flows run:** None; platform runtime does not exist. Public build/redirect/sitemap tests passed through the configured suites.
- **Result:** Pass for the docs-only Wave 0 profile after remediation and commit. Only WP20 may begin; auth/dashboard implementation remains blocked until WP20 clears its runtime/security gate.
- **Independent review:** Initial fail. Fixed the Wave 0/WP20 deadlock, removed the WP28/WP30 cycle, gave WP31 sole live activation ownership, introduced the WP26 contract subgate, moved read-only migration inventory and a11y tooling to WP20, and marked stale source-plan rulings historical.
- **Failures/gaps carried into WP20/later gates:** Missing lint and CI scripts; dependency audit red; auth/ownership/billing/workflow/tenant/engine tests absent; dead legacy fallback; no production inventory or restore marker. These are explicit blockers, not exceptions.
- **Scoped fix assignments:** WP20 owns dependency, CI, lint, and security harness. Later packages own feature-specific gates; see manifest.
- **Evidence links/paths:** `docs/wp/program-manifest.md`, `docs/wp/platform-ux-brief.md`, `docs/wp/backup-restore.md`, `.agentic-workflow.yml`
- **Owner exception:** None. No vulnerability or missing-check waiver is inferred; Wave 0 passes because its gate is documentation-only.

## Wave 1 - 2026-08-05

- **Wave:** Reversible security, CI, environment, dependency baseline, and read-only migration preflight
- **Work package:** WP20
- **Gate runner:** `/root/audit_publishing_ai` follow-up; independent security reviewer `/root/audit_convex_billing`
- **Branch/worktree:** `codex/wp20-security-baseline`, primary checkout
- **Commit:** WP20 reviewed closeout commit containing this report; resolve from git history
- **Environment:** Local Node plus locked npm dependency graph; authenticated read-only Convex/Vercel CLI inventory; no production mutation
- **Database/data isolation:** Production aggregate/key-name reads only. No raw rows, values, schema, functions, environment variables, deployments, domains, or Stripe objects changed.
- **Checks run:**
  - `npm run typecheck` — pass
  - `npm run lint` — pass, 0 errors and 35 pre-existing warnings
  - `npm run test:security` — pass, 4/4
  - `npm test` — pass, 136/136
  - `npm run build` — pass, 299 pages
  - `npm audit` — pass, 0 vulnerabilities
  - `npm audit --omit=dev --audit-level=high` — pass, 0 vulnerabilities
  - `git diff --cached --check` — pass
  - staged secret/PII scan — pass
- **Critical flows run:** Existing one-hop canonical redirects through the actual middleware plus exported matcher inclusion/exclusion; deterministic blocking JSX accessibility probe; deterministic static environment-key documentation coverage.
- **Result:** Pass after two scoped review remediations.
- **Review history:** Initial security review found four issues in auth-key exactness, accessibility severity, environment completeness, and matcher activation. After those fixes, security review passed. Gate review then required deterministic environment coverage; the final re-run passed with no remaining failure.
- **Non-blocking warnings:** Deprecated `middleware.ts` convention; five Turbopack filesystem-tracing warnings; two Node module-type reparsing warnings; 35 allowlisted/pre-existing lint warnings. These are recorded debt and not hidden failures.
- **Evidence links/paths:** `docs/wp/wp20-stories.md`, `docs/wp/wp20-progress.md`, `docs/wp/evidence/wp20-auth-environment-inventory.md`, `docs/wp/backup-restore.md`, `.env.example`, `eslint.config.mjs`, `tests/security/`, `tests/redirects/middleware.test.ts`
- **Next-wave authorization:** WP21 isolated local/dev auth work may start. Production auth activation may not.
- **Production blockers:** Magic-link provider/key owner ruling, interactive key provisioning, fresh production inventory, Convex backup, Git restore marker, exact dry run, and owner approval.
- **Owner exception:** None.

## Wave 2 / WP21 Compatibility Checkpoint - 2026-08-05

- **Work package:** WP21 Convex Auth compatibility migration
- **Gate runner:** Independent reviewer `/root/audit_convex_billing`; orchestrator and `/root/wp21_auth_worker` remediation
- **Branch/worktree:** `codex/wp21-convex-auth`, primary checkout
- **Environment:** Isolated anonymous/local Convex backend and local Next.js app; no cloud development or production deployment
- **Database/data isolation:** The initializer set local-only auth keys and the additive auth schema was pushed only to the isolated local backend. No production row, schema, index, environment, deployment, cookie, domain, or key changed.
- **Passed foundation checks:** typecheck; lint with 0 errors/35 inherited warnings; auth 29/29; Convex 41/41; redirects 32/32; full configured suite; 303-page build; full and production npm audits with 0 vulnerabilities; diff check; secret scan with 0 hits.
- **Passed critical contracts:** Existing `users._id` and `saved_ideas.userId` compatibility; verification-only same-email non-linking; canonical email account keys before persistence; server-derived user/session ownership and deleted-session denial; one-hour single-use Resend tokens; explicit confirmation; sensitive-route analytics/referrer/cache suppression; bounded callback/return targets; strict shared site origin; canonical-before-auth routing; host-only auth cookies; asset-like `/dashboard/**` paths cannot bypass middleware; canonical public idea pages remain prerendered.
- **Independent review:** Foundation review passed after four medium remediations. The later Resend review initially blocked on two high and two medium identity/privacy findings; server-bound normalization, verification-only ownership, uniform initiation, sensitive-route headers, and shared origin validation were added. Final re-review reports no remaining critical/high/medium finding.
- **Result:** **Development pass by owner sequencing ruling.** The credential-backed Resend inbox/session/dashboard flow passed locally. Google configuration and lifecycle contracts pass deterministically; the owner deferred credential-backed Google OAuth E2E to go-live rather than waiving it.
- **Go-live blockers:** Configure Google OAuth credentials securely and pass real redirect/callback/session/logout. Production also remains blocked on fresh inventory, full backup, restore tag, exact dry run, production secrets, independent review, and owner approval.
- **Evidence:** `docs/wp/evidence/wp21-auth-gate.md`, `docs/wp/wp21-progress.md`, `docs/wp/wp21-stories.md`, `docs/wp/backup-restore.md`.
- **Next-wave authorization:** WP22 may start. This authorization applies to isolated development only and does not authorize production auth activation.

## Wave 2 / WP22 Contract Subgate - 2026-08-05

- **Work package:** WP22 platform schema, state machines, and authorization
- **Gate runner:** Independent reviewer `/root/audit_convex_billing`; worker `/root/wp22_contract_worker`; orchestrator closeout
- **Branch/worktree:** `codex/wp22-platform-contracts`, primary checkout
- **Environment:** Existing isolated local Convex backend plus local Next.js build; no cloud development or production deployment
- **Database/data isolation:** Sixteen new empty platform tables were applied to the isolated `local:` backend. No production/cloud schema, row, environment, deployment, domain, Stripe object, or secret changed; no backfill, deletion, or schema narrowing ran.
- **Passed checks:** typecheck; lint with 0 errors/35 inherited warnings; full configured tests including 77 Convex tests; 303-page build; production dependency audit with 0 vulnerabilities; diff check; value-suppressing secret scan; no registered platform endpoints; no new `.collect()` path.
- **Passed contracts:** additive compatibility for users/auth/public content/saved ideas; exact 16-table/index inventory; centralized validators and fail-closed state transitions; UTF-8 256 KiB generated-document guard; server-derived owner identity; anonymous and two-user/two-project denial; every nested parent chain; projectless and project-linked ledger/audit ownership; bounded index seams; append-only ledger/audit declaration; integer money/credits; no admin bypass or user upload.
- **Review history:** Initial gate failed on two HIGH findings: direct owner/project checks did not validate nested task/document/site/account/purchase relationships, and projectless ledger/audit rows lacked an owner-only authorization path. Scoped remediation added typed parent-chain checks and adversarial fixtures. Final re-review passed with no findings and no unresolved critical/high/medium issue.
- **Result:** **Pass.** WP22-S1 through WP22-S6 are complete and the shared schema/authz/generated contract is frozen.
- **Non-blocking warnings:** The unchanged middleware deprecation, five Turbopack filesystem-tracing warnings, two Node module-type warnings, and 35 inherited lint warnings remain outside WP22.
- **Evidence:** `docs/wp/wp22-stories.md`, `docs/wp/wp22-progress.md`, `convex/schema.ts`, `convex/platform/`, generated Convex API types.
- **Next-wave authorization:** WP23, WP24, and WP25 may start in parallel with serialized ownership of shared files. This does not authorize cloud/production deployment, live Stripe objects/charges, tenant publishing, or customer-data collection.

## Wave 2 / WP23-WP25 Integration Checkpoint - 2026-08-05

- **Work packages:** WP23 signed-in shell/dashboard/Explore; WP24 credits/Stripe; WP25 intake/briefs/projects/public CTA
- **Gate runners:** Independent reviewers `/root/wp23_gate_reviewer`, `/root/wp24_gate_reviewer`, and `/root/wp25_gate_reviewer`; orchestrator integration
- **Branch/worktrees:** `codex/wave2-platform-integration` plus the three isolated WP worktrees
- **Environment:** Local Next.js app and repository `local:` Convex deployment only. Serialized `convex codegen` refreshed the local function bundle and combined generated declarations; it changed no rows and contacted no cloud/production deployment.
- **Integrated checks:** typecheck pass; lint pass with 0 errors/35 inherited warnings; full `npm test` pass including 91 OG, 6 links, 107 redirect, 134 auth, 10 security, 4 sitemap, and 364 Convex tests; production build pass with 310 generated pages; production dependency audit 0 vulnerabilities; diff and secret scans pass.
- **WP23 result:** Code gate pass after Medium remediations. The additive `projects.by_ownerId_and_sourceIdeaId_and_archivedAt` contract amendment is exact, bounded, minimal, additive, and independently reviewed. S6 remains pending a safe authenticated desktop/mobile visual, keyboard, focus, responsive, and automated-a11y journey.
- **WP24 result:** Test-mode payment/security gate pass after two High and two Medium remediations. Full refunds and dispute-created reversals are exact-once; partial refunds and dispute resolution fail before mutation and remain hard live blockers pending owner-approved policy/contract. Credential-backed Checkout/browser/webhook E2E remains an activation gate.
- **WP25 result:** Code gate pass after two rounds of concurrent autosave remediation. Owner isolation, authoritative concurrent creation, stale-conflict behavior, immutable revisions, repository snapshots, bounded resume, CTA/SEO, and code-level accessibility pass. S6 remains pending a safe authenticated desktop/mobile autosave/resume/two-tab/focus/confirmation/a11y journey.
- **Browser attempt:** The existing in-app local tab was signed out at `/signin?returnTo=/dashboard`. The orchestrator stopped without sending a magic link, fabricating a session, or creating synthetic project data; the tab remains ready for owner sign-in and a later safe authenticated pass.
- **Production/external state:** No production/cloud deployment, production row, environment value, domain, Stripe object, charge/refund, webhook, email, lead, publish, or customer-data mutation. No live activation is authorized.
- **Result:** Integration code gate passes. Wave 2 is not fully closed because WP23/WP25 authenticated browser evidence and WP24 activation evidence/policies remain open.
- **Next-wave authorization:** None yet. WP26 remains blocked on the completed WP25 package gate or an explicit owner exception; WP27 and production activation remain blocked by their manifest dependencies.

## Wave 2 / WP23 & WP25 Authenticated Browser Gate - 2026-08-06

- **Work packages:** WP23 signed-in shell/dashboard/Explore (S6 closeout); WP25 intake/briefs/projects/public CTA (S6 closeout)
- **Gate runner:** Orchestrator, driving gstack `browse` connected to the owner's real local Chrome (never `mcp__claude-in-chrome__*`, per this machine's CLAUDE.md routing rule); owner performed the one step only they could — clicking the Resend magic-link email
- **Branch/checkout:** `codex/wave2-platform-integration`, primary checkout, no worktree
- **Environment:** Local Next.js dev server (`:3000`) and local Convex backend (`:3210`) only. No cloud/production deployment, credential rotation, or environment mutation.
- **Session mechanics:** `cookie-import-browser` (Keychain-backed Chrome cookie import) failed after 3 attempts (macOS Keychain prompt did not resolve for the locally-built browse binary), so the gate used the skill's documented `handoff`/`connect` fallback instead: the owner completed a fresh, real magic-link sign-in in a gstack-controlled visible Chrome window. No session was fabricated and no magic link was sent without the owner directing the flow.
- **WP23-S6 evidence:** Desktop (1440x900) and mobile (390x844) `/dashboard` and `/dashboard/explore` loaded with zero console/network errors; skip link is the first Tab stop and moves focus to `#workspace-main`; Explore rail carries `aria-current="page"`; the mobile "More" sheet is focus-trapped, and `Escape` closes it with focus verified back on the trigger button; Saved and Interested toggled independently via the real `setIntent` mutation and were reverted after; private routes carry `noindex, nofollow, noarchive, nocache`; live `axe-core` scans returned zero violations on every page/viewport checked. Building correctly stays empty for own-idea projects (no canonical `sourceIdeaId`); the positive Building case has no live UI path until WP27 ships repository-idea project creation, so that branch remains Convex-test-verified only — recorded as a scope boundary, not a defect. Full evidence: `docs/wp/wp23-progress.md` ("2026-08-06 - WP23-S6 authenticated browser gate: pass").
- **WP25-S6 evidence:** Own-idea intake autosave, refresh/resume, review-heading focus, keyboard tab order, and server-confirmed navigation to a real project all verified live end to end. The two-tab conflicting-first-save path was exercised with two fresh tabs racing differing input under a shared idempotency key: exactly one project resulted, no duplicate, and no tab displayed "Draft saved" against text that didn't match the server's canonical value — the true sub-millisecond simultaneous-creation interleaving remains covered by the existing Convex `Promise.all` test rather than this live pass, and that distinction is recorded rather than overstated. Mobile responsive layout and live `axe-core` scans (zero violations) confirmed. Project cards show only real, truthful server state. Full evidence: `docs/wp/wp25-progress.md` ("2026-08-06 - WP25-S6 authenticated browser gate: pass").
- **Standard gate re-run (no code changed in this session):** `npm run typecheck` pass; `npm run lint` pass, 0 errors, 35 pre-existing warnings; `npm test` pass (91 OG, 6 links, 32 redirects/middleware, 364 Convex, plus auth/security/sitemap groups); `npm run build` pass, 310 pages, only the five pre-existing dynamic-filesystem tracing warnings and the middleware deprecation notice; `npm audit --omit=dev --audit-level=high` 0 vulnerabilities; `git diff --check` clean. `git status --short --branch` showed no file changes — this gate closeout involved zero code edits, only live interaction against local dev data. `./scripts/workflow_status.sh` referenced in the standard checklist does not exist in this repository; this is a pre-existing gap, not introduced here.
- **Byproduct data:** Two local-dev-only test projects ("Wave 2 QA Gate Test Idea", confirmed; a race-test draft) remain in the local Convex deployment. No archive/delete UI exists yet in v1 (consistent with the WP22 no-destructive-deletion ruling); this is local dev data only, not production.
- **Result:** **Pass.** WP23-S6 and WP25-S6 are both complete. WP23 and WP25 are fully closed.
- **Owner exception:** None required — both S6 gates closed on genuine evidence, no waiver.
- **Next-wave authorization:** WP24 activation evidence/policies remain the only open Wave 2 item (live Stripe/credential-backed E2E, deferred to a later owner-gated activation window per existing WP24 rulings) — this does not block WP26. **WP26 may now open** on the completed WP25 package gate. The WP26 provider-contract ruling (model provider, search/community sources, source licensing, per-report cost cap, retention policy) was decided by the owner the same day — see `docs/wp/RULINGS.md` (2026-08-06, four WP26 rows) — and `docs/wp/wp26-stories.md`/`docs/wp/wp26-progress.md` are frozen on branch `codex/wp26-research-workflow`. Implementation still may not start until `WP26-S1` (the named report/site-input contract subgate) is delivered and independently gated. WP27 and production activation remain blocked by their existing manifest dependencies.

## WP26-S1 Contract Subgate - 2026-08-06

- **Work package:** WP26 durable task workflow and M3 Validation Reports — `S1` only (versioned Validation Report and site-input contracts). `S2`-`S6` are not in scope of this gate.
- **Branch:** `codex/wp26-research-workflow`
- **Environment:** Local repo only; no Convex deployment beyond the local `convex dev` process auto-regenerating `convex/_generated/api.d.ts` to register the new module. No cloud/production deployment, provider credential, or environment mutation.
- **Key finding that shaped the implementation:** WP22 already froze `tasks`, `task_steps`, `documents`, `document_citations`, and `workflow_runs` tables, with `"validation_report"` already present in `TASK_TYPE_VALUES`/`WORKFLOW_TYPE_VALUES`/`DOCUMENT_KIND_VALUES` and `MAX_GENERATED_DOCUMENT_BODY_BYTES`/`assertGeneratedDocumentBody` already enforcing the 256 KiB generated-document cap. `S1` therefore required **zero `convex/schema.ts` changes** — only new application-level contract code at `convex/platform/engine/contracts.ts`, following the existing `briefPayload.ts` JSON-in-`documents.body` convention. The independent reviewer separately re-confirmed this premise against the frozen schema/validators rather than taking the claim on trust.
- **What shipped:** `ValidationReportPayload` (v1 engine scope per program-platform-plan.md §4.5) and `SiteInputPayload` (the decoupled shape WP27 will consume), both versioned via an embedded `contractVersion`, both with fail-closed `parse`/`serialize` pairs, plus `assertValidationReportCitationsInRange`/`assertSiteInputCitationsInRange` cross-checks against the real `document_citations` row count. Citations are stored as `position` references into `document_citations`, never duplicated into the JSON body.
- **Independent review:** A separate fresh subagent (not the implementing session) reviewed for correctness, findings-first, per this program's orchestration rules. Found one Medium bug (keyword `volume`/`cpc` accepted `Infinity` via a raw `1e400` JSON literal — not reachable through the normal serialize path, but reachable if a later story parses raw provider output directly) and one minor asymmetry (no citation-range check existed for `SiteInputPayload`). Both fixed; a design note about the `document_citations.position` bigint vs. `CitationRef` number type was recorded in `docs/wp/wp26-progress.md` for `S5` (the first story that will actually write/compare these) rather than fixed now, since `S1` never touches `ctx.db`. Re-review of the fixes confirmed no remaining issue and no regression.
- **Checks run:** `npx vitest run convex/platform/engine/contracts.test.ts` — 24 passed; `npm run typecheck` pass; `npx eslint convex/platform/engine/` pass, 0 findings; full `npm test` pass (45 test files, 490 tests, 0 failures); `npm run build` pass, 310 pages; `npm audit --omit=dev --audit-level=high` 0 vulnerabilities; `git diff --check` clean; scoped secret-pattern scan on the new files, no matches.
- **Result:** **Pass.** `WP26-S1` is complete and independently reviewed.
- **Next-wave authorization:** Per the manifest, WP27 may now begin in parallel with WP26's remaining `S2`-`S6` work, once WP27's own dependency (WP25, already passed) and any WP27-specific preconditions are otherwise satisfied. This does not authorize `S2`-`S6` implementation to skip their own stories, tests, or review; it only unblocks WP27 specifically. **Update, same day:** the two remaining WP26 provider ruling gaps (exact OpenAI model ID, keyword-data provider) were closed by the owner — `gpt-5.6-sol` and DataForSEO, see `docs/wp/RULINGS.md`. `S2` through `S6` are now unblocked as well.

## WP27 Package Gate - 2026-08-06

- **Work package:** WP27 structured site renderer and isolated preview (`S1`–`S6`)
- **Branch:** `codex/wp27-site-preview`
- **Environment:** Local Next.js (`:3000` for auth journey matching Convex `SITE_URL`; production `next build` + `next start` on `:3100` for header/cache evidence) and local Convex (`:3210`) only. No cloud/production deploy, host cutover, publish, live lead capture, payment, or credential rotation.
- **Owner rulings closed during gate:** claim-only read exclusivity after claim (2026-08-06); decorative preview watermark WCAG 1.4.3 exemption (earlier same day). Both in `docs/wp/RULINGS.md`.
- **Standard checks (recorded at S6 pre-closeout):** `npm run typecheck` pass; `npm run lint` 0 errors / 35 pre-existing warnings; `npm test` pass — node groups 91/6/7/46/4, vitest groups 125/172/57/567; `npm run build` pass, 312 pages; `npm audit --omit=dev --audit-level=high` 0 vulnerabilities; `git diff --check` clean; secret scan clean across the branch diff. `convex/schema.ts` remains **31 insertions / 0 deletions** (one additive `preview_capabilities` table).
- **Anonymous journey + abuse/XSS/a11y:** previously recorded live against production build — generate all three templates, preview render, rate-limit/content-type/origin gates, six XSS payloads clean, axe per-template desktop+mobile with only the owner-exempted watermark and pre-existing ConsentBanner contrast, keyboard-only pass. Soft-404 (HTTP 200 with not-found body) under Cache Components PPR documented and accepted as non-oracle.
- **Authenticated journey (closeout evidence):** preview → Keep this site → `/signin?claimPreview=…` (sessionStorage stash confirmed) → owner magic-link → `/dashboard`. Server: `platform/preview/read:view` → `claimed: true`; `npx convex data projects` → exactly **1** `wp27:preview:` idempotency key (`Verify any collectible in under a minute`, `repository_idea`, `draft`). Dashboard reload still shows that single claimed project plus pre-existing own-idea rows — no duplicate claim.
- **Independent review:** prior high-risk review findings either fixed in-package or explicitly recorded (retention cron MEDIUM — required before public free-preview exposure, new scope; bridge nonce/expiry LOW; ConsentBanner contrast out of WP27). No unresolved critical/high/medium in capability security, XSS/injection, caching/indexing, ownership, or claim idempotency.
- **Result:** **Pass.** WP27-S1 through WP27-S6 complete. Package gate closed.
- **Next-wave authorization:** WP28 (host routing, publish, live leads) may open per manifest sequencing. WP26-S2..S6 remain independently unblocked on `codex/wp26-research-workflow`. Do not merge WP27 to `main` without the platform program merge plan — `/build/{slug}` is required for already-merged CTAs. Pending follow-up before public free-preview: `preview_capabilities` retention job. WP38 admin plan must still merge before production activation.

## WP28 Package Gate - 2026-08-07

- **Work package:** WP28 tenant publish, host routing, versions, and leads (`S1`–`S6`)
- **Branch:** `codex/wp28-tenant-hosts`, branched from `codex/wp27-site-preview` @ `0a13b2b`. Not merged to `main`; the platform program remains unmerged.
- **Environment:** Local Next.js production builds (`next build` + `next start -p 3100`/`:3105`) and a local `local:` Convex deployment only. No cloud or production deploy, no DNS or domain change, no wildcard, no certificate, no live customer site, no payment, no external send, no credential rotation.
- **What shipped:** a pure host classifier with a frozen 40-name reserved list (`lib/tenant-host.ts`); host classification in `middleware.ts` ahead of every other hop, with unknown and reserved hosts answering a genuine 404 issued from middleware rather than `notFound()`; the tenant route `app/site/[slug]` reusing the WP27 renderer with `showPreviewChrome={false}`; `platform/sites/read` (public host→site resolution), `platform/sites/publish` (publish/rollback/unpublish), and `platform/sites/leads` (synthetic-only capture); `lib/tenant-publish-check.ts`; and `docs/wp/wp28-activation-runbook.md`.
- **Schema:** `git diff 0a13b2b..HEAD -- convex/schema.ts` is **empty**. WP28 is a zero-diff package for the serialized one-writer schema seam, as planned at the story freeze and confirmed independently.
- **Owner rulings applied (7, all 2026-08-07, `docs/wp/RULINGS.md`):** legacy fallback removed (bare 404); the 40-name reserved list frozen; tenant leads synthetic-only; Vercel preview deployments as the staging host; fail-open retained with a bare tenant not-found boundary; and the `S4` concurrency/idempotency ACs re-scoped to what a `convex-test` harness can prove.
- **Independent review:** commissioned 2026-08-07 as a separate agent with no authorship of the code. Returned **0 CRITICAL, 3 HIGH, 3 MEDIUM, 8 LOW**. It falsified three claims recorded in `docs/wp/wp28-progress.md` — the fail-open failure mode, the tenant route's "no platform navigation" contract, and a concurrency test comment claiming contention the harness cannot create. All three HIGH and two of three MEDIUM were remediated and re-verified live (`6e588e8`); the third MEDIUM was closed by the AC re-scoping ruling. No unresolved critical, high, or medium finding remains.
- **Reviewer-verified clean, by execution:** host confusion and header spoofing across 15 combinations (`X-Forwarded-Host` in both directions, `Forwarded`, duplicate `Host`, embedded credentials, trailing dot, empty, uppercase, non-standard port, lookalike parent) — Next 16's `getHostname` reads `headers.host` only; tenant→platform isolation with identical 9-byte 404s and no `location` or `set-cookie`; cookie scope including forged auth cookies presented to a tenant host; self-canonical tenant head with zero `www.weekendmvp.app`; `showPreviewChrome` required (mutation-tested twice); lead ownership including forged owner/project bodies; and all five new suites confirmed running in the **full** `npm test`. Test-quality pass found no vacuous `api`-proxy assertions and no escaped-`onerror` false positives.
- **Standard checks (post-remediation):** `npm run typecheck` exit 0; `npm run lint` exit 0, 0 errors and 35 pre-existing warnings (unchanged, none in WP28 files); `npm test` exit 0 — node groups 91/6/29/80/4, vitest groups 159/172/84/624; `npm run build` exit 0, 315 pages; `npm audit --omit=dev --audit-level=high` 0 vulnerabilities; `git diff --check` clean.
- **Result:** **Pass.** WP28-S1 through WP28-S6 complete. Package gate closed.
- **Accepted residuals, recorded not hidden:** during a Convex outage a tenant host answers 200 with a bare, unbranded, `noindex` 458-byte document rather than a 404 (owner ruling; failing closed would dark every customer site on one blip); the RSC flight payload still carries ~25 KB of root not-found markup, which is neither visible nor rendered and would need multiple root layouts to remove; `/_next/static/*` answers 200 on any host because the middleware matcher excludes it (reviewer independently concurred, LOW); the publish check adds one uncached backend round trip per tenant request; and lead rate limiting is keyed per IP and therefore shared across tenants (harmless while leads are synthetic).
- **Dry run:** the activation runbook's host matrix, tenant page assertions, lead endpoint matrix, publish/rollback/unpublish, and pre-flight check were all executed against a local production build with real Convex data. **Deploying the branch to a Vercel preview was not executed** — it requires pushing a currently local-only branch, which is an owner decision — and is recorded in the runbook as an explicit gap, because Vercel's edge sets both `Host` and `X-Forwarded-Host` while middleware reads `Host`.
- **Next-wave authorization:** WP29 (project cockpit) may open per manifest sequencing; WP26-S2..S6 remain independently unblocked on `codex/wp26-research-workflow`. This does **not** authorize production activation. WP31 alone owns wildcard DNS, domains, certificates, and live customer sites, and must not activate a wildcard against any deployment that fails the runbook's §5 pre-flight check. WP38 must still merge before production activation. Still required before the anonymous free preview is public: the WP27 `preview_capabilities` retention job (no `convex/crons.ts` exists yet). Real tenant lead capture remains a WP31 item gated on privacy and retention text.
- **Evidence:** `docs/wp/wp28-stories.md`, `docs/wp/wp28-progress.md`, `docs/wp/wp28-activation-runbook.md`, `docs/wp/RULINGS.md` (7 WP28 rows).

## WP44 Package Gate - 2026-09-26

- **Work package:** WP44 ideas-first dashboard, free and paid (`S2`–`S12` delivered, `S13` this gate). `S1` stays open for two evidence items only (IdeaBrowser logged-in screenshots and the canvas PNG export); every ruling (R1–R9) is recorded
- **Branch:** `claude/wizardly-rubin-a6m2th`, merge base `origin/main` @ `90859fb`. Not merged to `main`
- **Gate runner:** the WP44 session in gate mode (verification, then scoped fixes). **Independent review:** a separate agent with no authorship of the code, read-only, over `origin/main...HEAD`
- **Environment:** local only. Production builds (`next build` + `next start`) of the branch and of `origin/main` in a temporary `.worktrees/` checkout (removed after the gate); `next dev` with a local-only auth bypass in `middleware.ts` and a fake Convex websocket for signed-in views. The bypass was removed and `middleware.ts` verified clean before commit. No Convex deploy, no schema push, no production data, no external send
- **Standard checks (final code):** `npm run typecheck` exit 0; `npm run lint` exit 0, 0 errors and 35 pre-existing warnings; `npm test` exit 0, node groups 91/6/38/82/4, vitest groups 76/73/84/350/62/34/140; `npm run build` exit 0, 428 pages, the same 5 Turbopack warnings; `npm audit --omit=dev --audit-level=high` 0 vulnerabilities; `git diff --check` clean; secret scan of the branch diff clean. `convex/schema.ts` is additive only (73 insertions; the 1 deletion is a trailing comma moved to chain a search index)
- **Accessibility, every `/dashboard/**` route at 390px and 1440px:** axe 4 with wcag2a/aa and wcag21a/aa, and best-practice reported apart. Flag off (production config): **28/28 views, 0 violations**. Flag on: **30/30 views, 0 violations**. Every view has one `main`, an `h1`, `noindex`, and no horizontal scroll. Routes: Home (building and new member), Ideas (All and For you), Saved, a collection (flag on), Builds, the start page, a plan, compare, Plan and billing, Settings, and the parked intake, projects and project pages
- **Keyboard pass (no mouse after load):** skip link lands on `main`; `/` focuses search; sidebar order Home, Ideas, Saved, Builds, Starter Kit with 2px focus rings; Save toggles with Space and announces; setup answers with Space and arrow keys, submits with Enter, and focus moves to the next card's heading; a plan step checks with Space and announces "3 of 8 steps done"; the offer card's Dismiss moves focus to the rail's Saved heading; the upgrade sheet traps Tab and Escape returns focus to the button that asked; the phone Account sheet opens and closes by keyboard
- **Screen reader:** accessibility-tree snapshots of the nav, an idea card, the setup form, a plan stage, the offer card and the upgrade sheet are in `docs/wp/evidence/wp44-s13-aria-trees.txt`. No real screen reader (VoiceOver or NVDA) was available in this environment. Recorded as a pre-launch step, not a pass
- **R5 and R9 link audit:** no link to `/build/**`, `/preview/**`, `/dashboard/projects/**` or credit checkout from any live dashboard route (every `href` collected in both flag states) or from any of the 249 prerendered `/ideas/*` pages (`origin/main` had `/build/{slug}` on 228 of them; the branch has none). `BillingWorkspace` is not rendered anywhere. Only the parked projects pages, reachable by URL alone, link within `/dashboard/projects/**`
- **Idea pages unchanged:** the `/ideas/[slug]` build rows are identical to `origin/main` (◐ route, ○ prerendered paths, 1d/1w). Canonical link, JSON-LD, robots and title are byte-identical on all 249 prerendered pages
- **Private routes:** `sitemap.xml` (384 URLs) and `robots.txt` are identical to `origin/main`; no private path in the sitemap; `/dashboard/` disallowed. On the production build, every new dashboard route redirects anonymous visitors to `/login?returnTo=…`; `/api/ideas/prompts` and `/api/ideas/prompt-pack` answer 401 with `no-store`; a cross-origin Save POST answers 403
- **Independent review:** **0 CRITICAL, 0 HIGH, 2 MEDIUM, 5 LOW.** All verified against the code and fixed in this gate except one LOW, accepted below:
  - M1 "Show more" stopped paging past 240 ideas (and past a save whose idea was deleted). Fixed: the library page limit now equals its read limit (1,000), and Saved returns `hasMore` from the saves
  - M2 ruling R4 said existing own-idea drafts stay reachable from Builds; they were not. Fixed: Builds lists them, linking to `/dashboard/new?project=…`
  - L1 `/api/ideas/prompts` checked that a token existed, not that it was valid. Fixed: `isAuthenticatedNextjs()` validates with Convex
  - L2 a revoked session on Save read as an outage (503). Fixed: 401 and 404 keep their meaning
  - L3 the parked projects page still linked to `/build/{slug}`. Fixed: it links to the idea page while publishing is parked
  - L4 the start page could fail silently with the flag off. Fixed: it says a plan is already running
  - L5b the prompt pack's object URL was revoked at once, which can cancel a Safari download. Fixed: revoked after 10 seconds
- **Found by the keyboard pass and fixed:** the upgrade sheet opened with focus on "Archive your current plan and start this one", and the phone Account sheet on "Sign out", because Radix skips links when it picks the first focus. One stray Enter would archive a plan or sign out. Both now open on the safe choice ("Not now", the first link). The finish, archive and delete-collection confirms now also start on their cancel button, per the dialog guidance for irreversible actions. Tests pin each fix (`convex/wp44Gate.test.ts`, `tests/platform/wp44-gate.test.ts`)
- **Result:** **Pass.** WP44-S2 through WP44-S13 complete. Package gate closed, with the residuals below
- **Accepted residuals, recorded not hidden:**
  - L5a: starting a plan with `replaceActive` archives at most 20 active plans. Only reachable after a downgrade from Builder's Hub with more than 20 plans running; the subscription work package owns downgrade handling
  - No real screen reader run (see above)
  - No live Convex check: `convex/_generated/api.d.ts` was edited by hand for the new modules, and the three S11 tables are not pushed. The first `npm run convex:dev` against a real deployment regenerates the API types and must be reviewed
  - The public idea page's email gate is a client-side overlay, so the prompts are in the public HTML already (pre-existing, outside WP44)
  - The dare page's unlisted campaign logs as "starter-kit" and counts as a kit claim (S12 note)
  - The cookie banner's "Learn more" line contrast is pre-existing and site-wide; the harness dismisses the banner before axe, as in earlier gates (queued in S6)
- **Next-wave authorization:** WP44 may merge to `main` on the owner's word. Builder's Hub stays hidden (`NEXT_PUBLIC_BUILDERS_HUB` empty) until the subscription work package (Stripe monthly subscription, webhooks, subscription record) passes its own gate; only then does `resolvePlan` read a real plan. WP29–WP31 stay paused (R5)
- **Evidence:** `docs/wp/wp44-stories.md`, `docs/wp/wp44-progress.md`, `docs/wp/wp44-dashboard-prd.md`, `docs/wp/RULINGS.md` (R1–R9), `docs/wp/evidence/wp44-s9-*` to `wp44-s13-*` (screenshots and the accessibility-tree snapshots)


## 2026-09-26 — WP44 repair scope gate

Candidate `6891d86d`, frozen manifest commit `553bb30`. Independent backend reviewer found boundaries coherent and no production action authorized. `git diff --check` and workflow YAML parse passed. Implementation uses bounded native database pages; counts may expose an explicit lower bound/has-more instead of unbounded reads. Invariant checks remain exact. Catalogue search/filter/rank/facets wait for complete page exhaustion so a partial catalogue never masquerades as a final result. Full code/real-backend/browser gate remains open.


## WP44 audit repair engineering gate — 26 September 2026

**PASS at implementation `19ed908`; go-live activation remains separate.** Dependencies in `d484cca`; frozen scope `553bb30`. Independent backend/runtime/UX review findings addressed, including compare-and-set Save ordering, successful lost-response reconciliation, durable intent account confirmation, owner-keyed retained Saved rows and bounded sparse scan continuation.

Typecheck passed; lint 0 errors/35 baseline warnings; 1,106 tests passed; production build 428 pages; both npm audits zero; npm10 lock dry-run valid; diff/config checks passed. Actual local backend and local production Next server verified auth redemption, anonymous/revoked denial, stale Save409, persistence, private caching and publicSEO/sitemap boundaries. Native pagination regression covers1,005 records. Trace-assembled samples8.49–8.74MB versus prior~494MB; no wide tracing warnings.

Evidence and exact limitations: `docs/reviews/2026-09-26-dashboard-implementation.md`, `docs/reviews/evidence/dashboard-repairs-2026-09-26/gates/`. Not a claim of external delivery/OAuth, complete screen-reader/WCAG review or provider deployment packaging. No production mutation/deploy/merge. The original forged-token fixture omitted `iat`; its 401 was not sufficient backend-verification evidence and is superseded by the PR review follow-up gate.

## 2026-09-26 — WP44 Claude review follow-up gate

**PASS, WP44-R5–R8.** 1,133 tests; typecheck pass; lint 0 errors/35 baseline warnings; 428-page production build; required-content traces, corpus and tags pass. Local production-build integration explicitly proves fresh forged JWT rejection by Convex and HTTP, successful same-request session refresh and revoked-session denial. This supersedes the prior forged-token evidence. Chromium observed Save/Retry retained focus and accessible shortlist controls. See `docs/reviews/2026-09-26-dashboard-review-followup.md` and `docs/reviews/evidence/dashboard-review-followup-2026-09-26/`. WP44-S13 remains open for complete accessibility, external providers and target-environment rollout. No production backfill/deploy/merge.

## 2026-09-26 — WP44-R9 review polish gate

**PASS.** Latest Claude review confirmed prior findings resolved; optional empty-drafts screen-reader noise removed without changing explicit pagination feedback. 1,134 tests (221 Node + 913 Vitest), typecheck, lint (0 errors/35 baseline warnings), 428-page build and trace checks passed. Production normalization is documented as a release-runbook step, not executed. Earlier WP44-S13 external-provider/accessibility/rollout limitations remain.

## 2026-11-29 — Owned idea discovery and evidence repair

Audit base `0a2f9e92`. Code through `63d09c92`. Independent manifest review passed. Both skill entry points resolve to the same owned workflow. Confirmed the normal npm CLI on macOS Bash 3, an empty live review queue after fixture replay, skipped optional sources, negative provenance tests, shared-URL and pricing receipt round trips. The private live smoke used public-source reads and a disposable queue. Its results and the remaining delivery gates are in `docs/reviews/pain-engine-ownership.md`.

- Typecheck passed. Lint completed with 44 warnings and zero errors. Build produced 506 static outputs. All 231 catalogue rows passed the tag contract.
- Across all 16 standard test groups, 7,487 tests passed across runs. The single uninterrupted command exceeded a five-second timeout in a crew launch test. The full Convex group passed with two workers and a 20-second timeout; that launch file also passed all 40 tests in isolation at the original timeout. The remaining script groups passed. The focused engine, private validator and ingest run passed 102 tests.
- The initial server-trace gate found editorial thumbnails in the sitemap bundle. The route-specific packaging repair passed a fresh build, 19 sitemap tests and all three server trace checks. The sitemap now includes the 231 canonical idea documents and manifest with zero thumbnail PNGs. Listing and detail traces retain their 187 thumbnails.
- Feature scope remains private discovery and preparation. Production editorial activation, unattended scheduling and the held backlog were not exercised. The subsequent staging gate requires a signed-in editor to prove the full journey.

### WP115 supplied-idea pilot

Interactive private intake, evidence decision, writer, repair, critique and authenticated private preview exercised on an isolated local stack. Findings and outstanding owner and protected staging gates are in wp115-progress.md. Hosted results follow below.

The subsequent isolated loopback rehearsal exercised the managed worker with two synthetic revisions, rejection of a stale reader pin, restoration of the original hash after a fresh supplied-receipt audit, and verified withdrawal. The subsequent protected hosted rehearsal passed on 29 November 2026. It covered authenticated preview, two approved revisions, rollback after a fresh audit, and withdrawal. The repaired card and social thumbnail were verified at desktop and mobile widths against the existing production design. See the hosted evidence in `docs/wp/wp115-progress.md`. Production activation and unattended inference remain owner decisions.

The hosted rehearsal exercised a text fallback. Final catalogue-art acceptance used the configured Recraft style and API, a private 1200 × 630 cover and an isolated copy of the owner's kept revision. The signed-in listing and both social tags selected the same guarded PNG after a library image delivery repair. Withdrawal passed. See the catalogue artwork correction in WP115 progress.

## WP126 and WP127 · Free workshops and registration management · 31 December 2026

- Local gate on the Q1 branch. TypeScript, Convex TypeScript, lint (existing warnings), prompts (14), idea tags (231), production build (543 static pages), server traces, 31 built checks and 13 production smoke routes passed. Anonymous /admin/workshops returned a private, non-cacheable 404. Full npm test passed on an isolated copy of tracked sources with three workers. Ignored local newsletter skills with legacy provider references break the runtime guard in this checkout.
- Exercised multi-date and single booking, checked and unchecked newsletter submissions, one 11-event calendar, availability and duplicate retries, scheduling, sender isolation, auto-confirmation, inactive readers, status refresh, aggregation and admin denial/revocation. Provider calls used fakes. Browser fixtures exercised public views from 320 to 1440 pixels and admin from 320 to 1366 pixels with no detected overflow or automated accessibility violations on the tested states.
- Release is separate. The unchanged dependency tree fails the high-severity production audit (14 high and 6 moderate). No dependency overrides applied. No production deployment, new registration, email send or workflow activation. Private Beehiiv setup and review steps are in the [runbook](../runbooks/live-saturday-workshops.md).

## WP128 · Luma on the free plan · 31 December 2026

- The owner declined Plus. The delivered code has no Luma API credential, provider calls, background refresh or third-party paid service. Website referral tracking and Luma guest-list imports are separate. The [operator runbook](../runbooks/live-saturday-workshops.md) covers both.
- All 29 focused tests passed. Covered consent and first-source attribution, removal and replacement, malformed files, multiline answers, duplicate tickets, matching across website dates and Luma events, excluded sessions, inactive access, key rotation, private output and no new delivery jobs. The prior API experiment is excluded from the final run.
- The complete npm test chain passed on an isolated copy of repository sources, excluding private ignored local skills, including 1,644 Convex, 3,162 platform and 65 Live Vitest cases. App and Convex type checks, lint (43 existing warnings, no errors), build (543 static pages), server traces, 31 built checks, 13 production smoke routes and diff checks passed. Anonymous Workshop admin returned a private no-store 404. The earlier dependency audit remains unresolved.
- Exercised the CSV form, tagged destination and import with synthetic guests in Chrome at 320, 390, 768 and 1366 pixels. No overflow and no automated accessibility violations in the tested desktop and phone views. No real Luma export was supplied. No change to the Luma calendar, production data, credentials or active mail campaigns.

## WP130 · Workshop launch readiness · 31 December 2026

- Local Work Package gate on `codex/wp130-live-readiness`, based on 12384ce7. App and Convex type checks, lint (43 existing warnings), npm test, 14 prompt checks, 231 idea tags, production build and server traces passed. Rechecked the announcement query, API route, calendar and admin tests after adding the unsigned read of public IDs.
- All 13 local smoke routes passed, including theme selection, no booking form or Event markup for announcements, and a private, non-cacheable 404 for anonymous admin requests. A simulated Convex response served all eleven dates, then removed the first date after an operator override. The public calendar and a simulated admin view fit at 320, 390, 768 and 1366 pixels. Automated accessibility checks found no violations on the tested phone and desktop views.
- The production dependency audit still reports 14 high and 6 moderate findings in the unchanged lockfile. No waiver or dependency changes. Live sender delivery, booking activation and a production deployment remain outside this local gate.

### WP130 follow-up · Room setup and announcements

- Integrated main at c05b488f. All 64 focused workshop tests passed, including saving a room while disabled, showing an updated time, withholding private links, refusing seats and preserving existing bookings. The additive `announced` status needs no data rewrite.
- Both TypeScript projects, lint (43 existing warnings), prompt lock, idea tags, production build, server traces and 13 local smoke routes passed. Tested local signed and unsigned calendars and a simulated admin view at 320, 390, 768 and 1366 pixels. No horizontal overflow or automated accessibility violations on the tested phone and desktop views.
- Captured the production environment inventory before adding the approved signing key. Convex accepted a signed read and returned no open dates. Verified the new production setting in Vercel is sensitive. No switch changes, email sends, registrations or room edits. The existing CI dependency audit failure remains.
- The engine corpus test exceeded its five-second timeout while the build and lint were running. Reran the engine suite separately without changing the timeout. All 1,114 engine tests passed.

## WP131 · Workshop confirmation email · 31 December 2026

- Compared the combined design and the eleven-date confirmation at 390 and 600 pixels. Checked phone layouts for one, two and three dates as well as the HTML received in Gmail with images disabled at 320 pixels. See [design QA](../../design-qa.md).
- Resend accepted one owner-only test from the local delivery adapter. The Gmail inbox contained the HTML, plain text, eight inline images, eleven distinct public links and one calendar with eleven test events. No production registration, invitation request, newsletter enrollment or deployment.
- The first platform test run flagged a private URL field in a shared library. Moved the template and artwork into the Convex mail worker and regenerated the API types. Kept the private-link test unchanged. All 53 focused tests passed and the eleven-date HTML with embedded artwork matched the tested version byte for byte.
- The isolated final run passed both TypeScript projects, lint (43 existing warnings), the full suite (7,802 passed, 7 skipped), the 543-page production build and server trace checks. The prompt lock, idea tags and whitespace checks passed. No new dependencies.

### WP131 follow-up · Light and dark email rendering

- All 54 focused tests passed, including the light fallback, dark selectors, artwork and booking links. Checked the [rendered layouts and contrast](../../design-qa.md#light-and-dark-email-clients). The light-mode comparison showed no layout change. No additional inbox send or production changes.
- Both TypeScript projects, lint (43 existing warnings), the 543-page production build, server traces, prompt versions, idea tags and diff checks passed. The editorial fixture scan exceeded its five-second timeout during concurrent checks. Reran the editorial suite with the original timeout and ran all remaining suites. The 17 suites recorded 7,803 passes and 7 skips across the completed runs.
