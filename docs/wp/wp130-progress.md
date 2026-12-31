# WP130 · Progress

31 December 2026 · Work Package on a separate branch from main. Another active work package owns the primary checkout. The deployed version at investigation included #418 and the new public fallback. The serving Convex deployment had no configured dates. At diagnosis, the registration signing key was missing on both services. The workshop sender and enable switch were absent. The calendar includes matching sessions for all eleven dates. Keep host links and private credentials outside the repository.

## Delivery

- The public calendar presents the eleven confirmed Q1 dates with “Registration opens soon” before and during room setup. It prioritizes open dates and respects operator changes, calendar filters and start times. The public Convex query returns only announcement IDs and start and end times. Booking controls and Event markup stay limited to eligible sessions.
- Admin → Workshops explains which parts of website booking remain off. The website checks the signed connection to Convex when reading the dashboard and before opening a date. The checklist shows configuration presence only. A configured sender still needs an actual delivery test.
- Updated the [workshop runbook](../runbooks/live-saturday-workshops.md) and [editor guide](../runbooks/landing-page-editor.md). See [local checks and remaining release steps](wave-gate-report.md#wp130--workshop-launch-readiness--31-december-2026).
- Production activation remains separate. Confirm the sender, guest rooms, limits and cutoffs before enabling registration. No calendar changes or outbound email.

## Owner follow-up

The owner confirmed the eleven dates and topics should appear with “Registration opens soon” and no Luma links. They will enter each room and capacity in Admin. The initial closed-only setup form would have hidden saved dates. Added an explicit announcement option, preserving deliberate closures and all earlier status values. The additive session status requires no backfill. Keep registration disabled.

After owner approval, captured a local names-only restore inventory, checked both new signing settings were absent and rehearsed the private input path. Added matching registration keys in production Convex and Vercel. A signed, read-only Convex availability request succeeded and reported no open dates. Vercel confirmed the production key is sensitive. New website deployments pick up the setting. No registration switch change, room creation or booking writes.
