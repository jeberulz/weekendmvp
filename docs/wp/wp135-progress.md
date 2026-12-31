# WP135 · My workshops

## 31 December 2026 · Setup

Work Package on `codex/wp135-my-workshops` after approval of the guest mockup. Reuse the registration bridge, existing per-session index, calendar generator and delivery queue. Key risks are leaking a private link, stale mutations on another guest's session, cancelled mail after rebooking and accidentally writing live bookings in the preview. Verify Next and Convex types, lint, tests, build and the local guest flow.

## S1–S3 · Implementation

Implemented a signed link exchange, private cookie, signed bridge and indexed guest-only reads. Added a schedule, eight time zones, calendar providers and .ics export, on-device worksheets and a join/replay check against current data. Self-service booking shares the existing transaction and delivery pipeline. A guest can only restore their own released seat if availability permits. Per-seat sequence offsets keep older calendar and reminder jobs from returning after rebooking. Optional fields are additive.

The approved local preview uses the existing loopback-only fixture guard. Checked the app shell and sample JSON on a running Next server, verified a cancellation and rebooking without touching a real seat, and inspected the rendered component at 375 and 728 pixels. Component tests cover confirmation steps, new bookings, worksheet retention, downloads and the past tab. The test clock is fixed, real videos and rooms are disabled, and no message was sent.

## S4 · Verification

The first repository-wide test run found raw affiliate links in an unrelated nested Claude checkout. Kept it intact and ran the isolated gate under `.worktrees/wp135-gate` at `d48eaca8` plus the scoped changes. The first ownership test filled a one-seat workshop and incorrectly expected another available seat. The test now sets capacity to two. A separate case checks the full room. Fixed the missing empty-schedule timezone fallback and used Next Link for internal navigation. The final focused run passed 87 tests in five files. Updated the registry, operator runbook and rulings.

The isolated full suite passed 7,821 checks with seven skipped. Reran the relevant tests after the final version checks and header adjustments. Both TypeScript checks passed. Full lint passed with 43 existing warnings and lint of changed files was clean. The final isolated production build generated 548 pages. Verified that the shell excludes guest data and denies framing. Whitespace checks passed. No production services changed. A controlled inbox check with the final deployment is still outstanding.
