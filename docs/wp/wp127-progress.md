# WP127 · Progress
31 Dec 2026 · Audited the existing admin routes and Convex policy, then froze the read and management scope on the Q1 feature branch.

## Delivery

Added the Workshops area to the existing admin navigation. Convex verifies the current super-admin binding and expiration for the bounded roster and all management calls. Changes are audited without meeting links or subscriber addresses in metadata. No admin fixtures or authorization bypasses ship.

The series view counts first-time people, repeat registrations, acquisition and attendance. The guest view distinguishes newsletter requests, confirmed and newly created subscribers, unverified addresses and failed checks. Registration and attendance sync record provider observations. A manual refresh reads statuses only. The latest successful observation survives a failed refresh.

The dashboard supports settings, opening or closing, postponement, cancellation, filtered attendance, replay delivery and retry. Destructive actions require review. See the [operator runbook](../runbooks/live-saturday-workshops.md) for the workflow and definitions. The [gate report](wave-gate-report.md) records the tests.
