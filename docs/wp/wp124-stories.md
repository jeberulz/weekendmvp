# WP124 · Evergreen Weekend MVP Live

Work Package on `codex/wp124-evergreen-live`, registered in [Project Strategy](../PROJECT_STRATEGY.md). A visitor should be able to find an available session or explore past work and get updates when booking is closed.

- [ ] WP124-S1 · Resolve session availability from the request clock
  - Scope covers the live schedule and catalogue helpers in `lib/live` and focused tests in `tests/home`.
  - Separate scheduled and active events from past builds, honour configured URLs and availability, and expire the final workshop. Verify exact boundaries and missing links.
- [ ] WP124-S2 · Update the public hub
  - Scope covers `app/(marketing)/live`, the Live hub copy and reader, shared live presentation components, and hub tests.
  - Keep the CMS sections editable. Align the opening, schedule, FAQ, metadata and closing links. Show the HydroTrail plan and actual replay status. Provide the newsletter frequency and open Starter Kit. Verify the rendered states, keyboard access and responsive widths.
- [ ] WP124-S3 · Align the two destinations and verify
  - Scope covers the webinar and workshop pages, their live copy, checkout navigation, related page tests and these notes.
  - Keep the archive useful without registration promises or expired workshop dates. Preserve ticket support, attribution and the existing sales flow. Verify detail links, checks and a local signed-out visit.

No new dates, email automations, account changes, checkout wiring, content publication or deployment.
