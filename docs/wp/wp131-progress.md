# WP131 · Progress

31 December 2026 · Work Package on `codex/wp131-workshop-confirmation`, from 579f747d. The owner approved the combined design and requested an inbox preview. Scope is the existing Resend confirmation path. Registration stays off. No real attendee records, mailing list actions, provider setting changes or deployment are needed for the test.

## Delivery

- S1 · The earliest confirmed workshop gets the main card and action. A signed note from John follows the calendar instructions. Multiple bookings add a compact list of the remaining dates. The template handles missing names, alternate time zones and operator changes to dates.
- S2 · The existing delivery job supplies the selected rooms and times. Only confirmations gain HTML and inline artwork. Plain text, private HTTPS links, stable calendar IDs, cancellation and reminder behavior, retry keys and newsletter consent remain in place.
- S3 · Verified the owner’s eleven-date test in Gmail. All eight image references resolved to inline mail parts. The message included eleven distinct links to the public calendar and one calendar attachment with eleven test events, each at 15:00 UTC from 16 January through 27 March 2027. No attendee invitation, guest room link or marketing request was included.

See the [operator runbook](../runbooks/live-saturday-workshops.md#what-people-receive) for rehearsal and key rotation and the [gate report](wave-gate-report.md#wp131--workshop-confirmation-email--31-december-2026) for verification. The inbox test used the local delivery code. Deploying the Convex changes and opening registration are separate actions.

## Light and dark appearance

S4 · Added an explicit dark palette and an Outlook selector fallback. Kept the light palette inline, put a light backing behind transparent ink and left the portrait and illustration in their original colors. Checked the rendered layouts and contrast in [design QA](../../design-qa.md#light-and-dark-email-clients). Only the original light version was sent to the owner.
