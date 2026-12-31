# WP132 · Workshop landing page progress

## 31 December 2026 · Setup

Work Package on `codex/wp132-workshop-pages` based on 579f747d. The approved mockup and eleven public event listings supply the editorial brief. Limit work to the free pages, catalogue, discovery links, tests and documentation. Protect selection revisions, existing signups and private room links. The unrelated local files on main remain untouched. Verify with typecheck, lint, tests, build and local fixture checks.

## Implementation and verification

- S1. Added all eleven dedicated pages at `/live/[sessionId]`, with distinct workshop descriptions, timed agendas, preparation, host, FAQ, canonical links and metadata. Shared links drop tracking parameters. Existing Luma referrals with an exact session ID retain their campaign tags. Guide validation checks IDs against the catalogue. The sitemap lists open and announced dates.
- S2. The free calendar and detail pages share their own header and footer. Paid and legacy routes stay separate. Month filters, single booking, multi-date review and confirmation use the existing booking service. The newsletter checkbox starts unchecked. Live availability and schedule overrides control registration. Hidden, cancelled and unavailable dates cannot book. Pending replays stay hidden.
- S3. Updated the strategy registry, rulings, landing page editor guide and free Saturday workshop runbook. No external changes, production switches, bookings or mail.
- Typecheck and production build passed (544 static pages). Lint passed with 43 warnings and zero errors. The main checkout's test scanner picked up unrelated raw Lovable links under `.claude/worktrees/musing-panini-8e0dad`. The full `npm test` passed in a temporary isolated gate worktree with the scoped changes. Removed that worktree. After focus handling and extra test coverage, reran the affected suites (162 tests), `test:live` (66 tests and 2 isolation checks), typecheck, lint and build.
- Local Chrome checks covered 11 pages at 320, 390, 768, 1024 and 1440 pixels, the calendar, month filtering, sharing and simulated registrations for one and eleven dates. Verified all 12 tagged local URLs and canonical paths. A March Luma referral led to the matching March session. An unknown ID returned 404 in development. The production build served the noindex, not-found view with HTTP 200 after streaming began. With the local backend offline, a known ID showed the availability error with no booking form.
- For review, run the loopback fixture from the workshop runbook. Before sending a campaign, verify guest rooms and capacities across both channels, open the intended dates in Admin and confirm a real booking and inbox delivery on the deployed site.

## Release integration

John approved merging and deploying the landing pages. Integrated main at d0d848b4 and assigned the pages WP132 to keep the WP131 confirmation work intact. All eleven IDs, themes and scheduled times match. Confirmation schedules retain short labels for additional dates and use the page title by default. After integration, 69 live tests, two Stripe isolation checks and 162 related tests passed, including multi-date confirmation delivery with marketing both on and off. Registration activation and the email campaign remain separate.
