# Historical paid Build-Along · Settlement runbook

The 2026 sales window has ended. Keep sales closed. This reference covers existing paid orders only. Free Saturday workshops have separate inventory and registration. Do not change billing configuration or seed inventory as part of a review.

## Booking and access

1. Next checks the signed-in session, the configured November sales window and the isolated price. The optional December ticket has no separate inventory and is rejected. Convex checks the verified member and reserves a seat and pending order in one mutation.
2. For example, member A gets seat 20. B cannot take it. Another attempt by A uses the same order without changing its original key. A retired or ambiguous key fails closed. Use a fresh key only after the previous attempt has ended. A pending order in the grace period cannot be displaced by another attempt.
3. For a new Checkout Session, the provider key uses the order and fixed expiry. Overlapping attempts share those parameters. Only the first authenticated attachment wins. A retry retrieves the bound session and rechecks the binding before returning a URL. A losing session never replaces or expires the winner. Neither a redirect nor a return page grants access.
4. Stripe owns payment and refund state. Next verifies the webhook signature, mode and purpose. For success it checks the paid session, one ticket, price and latest charge. The session retrieval expands [line items](https://docs.stripe.com/expand) and `payment_intent.latest_charge`. The signed bridge carries the event, order, session, seat, lookup key and mode. Convex checks the matching order and seat owner, takes the reservation, marks the order paid and updates the tally atomically. The dashboard requires a paid order with its matching taken seat and unique session. This protects the dashboard status. It does not revoke a previously copied meeting URL.
5. An expiry or payment failure releases only the matching pending reservation. A success arriving during the 30-minute grace period can still settle an owned hold. Clock reclaim starts after the 35-minute reservation plus grace, on a new attempt or the existing sweep. Success after release or reassignment never takes a free or replacement seat.
6. A partial refund changes nothing. A verified full refund revokes the order even before success, frees only its own seat and is terminal. A paid replay cannot restore it. Duplicate events use order state and seat ownership, without a separate event ledger.

## Historical order conflicts

- Only the November early and regular lookup keys belong to the November seat pool. A December lookup on a November order blocks settlement and dashboard access, even when the provider and database say the same thing. Escalate these records separately. Never transfer the purchase to another date by editing its price.
- Two active reservations by the same member for one date block both settlements. If one order is already paid, a pending duplicate cannot take another seat. Check the provider payment state of each attempt separately. Keep the valid ticket intact.
- On a verified full refund, the unique session, mode, event, order and seat number must agree. A historical retry could overwrite the stored price label. That label alone cannot prevent revocation. Only a seat still belonging to the same member and order may be released. The stricter price checks still apply to grants.
- The event needs exactly one seat for each number from 1 through 20 and at most one cached count row. Availability is unknown when inventory is malformed or the count is missing, duplicated or inconsistent. An ambiguous count cannot revoke an otherwise valid ticket. Stop new allocations on ambiguous inventory.
- The dashboard finds a ticket through the event's 20 seat numbers, then checks the order behind the member's seat. Invalid historical orders cannot hide a valid ticket, however many there are. If a member reports a missing ticket, check the seat's owner and order, duplicate rows for that seat number, the order status, the price label and the session. Do not delete old orders to make a ticket appear.
- If a full refund is verified but inventory is ambiguous, Convex commits the refunded order and leaves the seats and counters untouched. Next expires the availability cache and returns HTTP 500 for review. A later retry can release the original seat after a separately approved inventory repair if the same order still owns it.

## Delivery failures and recovery

An unbound session, a late payment that lost its seat, conflicting identity metadata, an ambiguous lookup or an unavailable dependency returns HTTP 500 with a generic retry response. The provider delivery history holds the evidence. Application logs contain the event type without member details, identifiers or payloads. No automatic refund, payment, seat transfer, member message or new recovery job runs.

- Monitor failed workshop deliveries during rollout. A delivery can race attachment. Once attachment succeeds, a provider retry can settle the original order. A payment lookup that already shows a full refund follows the refund path.
- For persistent failures, have an authorised operator compare the provider session, payment intent, full refund state, mode, price, event, order, owner and seat in restricted tools. Do not paste identifiers, signatures or customer data into tickets. Record the event type, approximate time, discrepancy and disposition.
- For a failed full-refund delivery, check whether the order remains paid and whether the dashboard would still show the ticket. A retry response alone does not establish revocation. A conflict on immutable identifiers can leave access active. If access persists, immediately escalate to 01 and 06 for an authorised access review, including any previously shared meeting link. Do not wait for automatic retries to correct stored conflicts.
- If ownership or timing conflicts remain, withhold any new grant and preserve the replacement buyer's seat. Escalate to 01 and 06 for a separately approved resolution before retry exhaustion. Never rebind a session, edit counts, issue funds or contact a member from this procedure. Previously acknowledged losses and inconsistent historic rows are not repaired by this change.

## Deployment and rollback

Deploy the Convex backend before Next through the normal approved release process. The versioned action requires a fresh signature and complete binding. The old action keeps the existing sweep interface and rejects checkout and settlement. Old Next therefore fails checkout and returns 500 for relevant webhook deliveries instead of silently acknowledging them. If the frontend build fails, keep the hardened backend, monitor failed deliveries and restore a compatible frontend promptly. A new frontend with an old backend fails because the new action is absent.

For rollback, keep sales closed and retain the hardened backend. A frontend-only rollback interrupts processing until a compatible build is restored. Do not restore both vulnerable handlers together. Check failed deliveries and verify retries after recovery. There is no schema migration, backfill or data rollback.

## Historical setup reference

Checkout is purpose-separated from ship·able Payment Links, Builder's Hub
membership, and platform credit packs. Do **not** reuse the parked claim-to-pay
Payment Link or the legacy `/api/stripe-webhook` handler for these tickets.

Buyers must be signed in (magic-link / Google). Guest checkout is not offered.

**Purpose metadata (required on product + every Checkout Session + PaymentIntent):**
`purpose=weekendmvp_workshop_v1`

**Seller / MoR:** Rulz&Co (confirmed). Checkout uses Stripe Payments (not Managed
Payments) with `automatic_tax`, required billing address, tax-inclusive prices,
and `payment_method_types: ["card"]`. Checkout copy:
`No VAT added: Rulz&Co is not VAT-registered.`

## Product

| Field | Value |
|-------|--------|
| Name | Weekend MVP Build-Along: Sat 14 Nov 2026, 15:00 GMT |
| Description | Build it Saturday, ship it Sunday. 2 hours live on Zoom. Ship Sheet, prompts and the replay (no expiry) included. |
| Metadata | `purpose=weekendmvp_workshop_v1` |
| Tax code | `txcd_20060045` (digitally delivered education / training materials) |

## Prices (one-time, USD, tax_behavior=inclusive)

| Price | Amount | Lookup key | Env override (optional) | Active when |
|-------|--------|------------|-------------------------|-------------|
| Early-bird | $19.00 | `weekendmvp_buildalong_20261114_early` | `STRIPE_LIVE_WORKSHOP_PRICE_EARLY` | through **23:59:59 GMT Sun 8 Nov 2026** inclusive |
| Regular | $29.00 | `weekendmvp_buildalong_20261114_regular` | `STRIPE_LIVE_WORKSHOP_PRICE_STANDARD` | from that moment |
| Next session (optional, gated off in UI) | $29.00 | `weekendmvp_buildalong_20261205_regular` | `STRIPE_LIVE_WORKSHOP_PRICE_DEC5` | only once `NEXT_SESSION_CHECKOUT_ENABLED` is turned on |

The app picks early vs regular server-side from `EARLY_BIRD_ENDS_AT` in
`lib/live/config.ts` (lookup key first; env price id is an optional override).
One buy button — never two price links.

**Shared 20-seat cap.** Both November prices draw from the same 20 rows for
`build-along-2026-11-14`. The initial Stripe expiry is approximately 31 minutes.
An unattached hold can be renewed when a fresh session needs a new expiry.
Bound retries keep the existing session and deadline.

## Stripe Tax

| Setting | Value |
|---------|--------|
| Product tax code | `txcd_20060045` |
| Price tax behavior | `inclusive` (both early and regular) |
| Checkout | `automatic_tax: { enabled: true }`, `billing_address_collection: "required"` |
| Origin address | Set the business origin on the Stripe account (Rulz&Co) in Tax settings |
| Registrations | None for now — seller is not VAT-registered; checkout copy states no VAT is added |
| Tax inclusive | Prices already include any applicable tax Stripe calculates |

Dashboard: **Tax → Settings** — confirm origin address, leave registrations empty
until Platform says otherwise, keep inclusive pricing.

## Restricted key permissions

Create a restricted key named `weekendmvp-live-workshop`
(`STRIPE_LIVE_WORKSHOP_RESTRICTED_KEY`). Grant only:

| Resource | Access | Why |
|----------|--------|-----|
| Checkout Sessions | Write | Create + retrieve sessions (with line items) |
| Customers | Write | Checkout `customer_creation` / email attach |
| Prices | Read | Resolve lookup keys / optional env overrides |
| Products | Read | Price checks with product expanded |
| PaymentIntents | Read | Refund purpose check via PI metadata |
| Charges | Read | Full-refund webhook path |
| Tax Rates | Read | `automatic_tax` calculation |

Do **not** grant Refunds: Write, Subscriptions, or Billing Portal on this key.

## Webhook

| Field | Value |
|-------|--------|
| URL | `https://<host>/api/live/webhook` |
| Events | `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `charge.refunded` |
| Secret env | `STRIPE_LIVE_WORKSHOP_WEBHOOK_SECRET` (`whsec_…`) |

**Refund policy in code:** free the seat only when `charge.refunded === true`
(full refund) **and** purpose resolves to `weekendmvp_workshop_v1` (charge
metadata, payment intent metadata, or linked Checkout Session). Partial
refunds are ignored. If the Stripe lookup needed to resolve purpose fails,
the webhook returns **HTTP 500** so Stripe retries — never `"Ignored"`.

Disputes (`charge.dispute.*`) require separate manual handling. No dispute action is part of this review.

## API / billing env (Vercel + Convex)

| Env | Where | Notes |
|-----|--------|--------|
| `LIVE_WORKSHOP_BILLING_MODE` | Vercel | `test` \| `live` \| unset/off |
| `LIVE_WORKSHOP_BILLING_APP_ORIGIN` | Vercel | e.g. `https://weekendmvp.app` |
| `LIVE_WORKSHOP_BILLING_BRIDGE_SECRET` | Vercel **and** Convex | 32+ chars, same value |
| `STRIPE_LIVE_WORKSHOP_RESTRICTED_KEY` | Vercel | `rk_test_…` / `rk_live_…` |
| `STRIPE_LIVE_WORKSHOP_WEBHOOK_SECRET` | Vercel | `whsec_…` |
| `STRIPE_LIVE_WORKSHOP_PRICE_EARLY` | Vercel | optional `price_…` override |
| `STRIPE_LIVE_WORKSHOP_PRICE_STANDARD` | Vercel | optional `price_…` override |
| `STRIPE_LIVE_WORKSHOP_PRICE_DEC5` | Vercel | optional; UI gated off |
| `LIVE_SEATS_SOLD` | Vercel | optional manual sold count if Convex count isn't used |
| `CRON_SECRET` | Vercel | already used by membership reconcile; also gates `/api/live/reconcile` |

## Public URL / asset env (Vercel)

| Env | Purpose |
|-----|---------|
| `NEXT_PUBLIC_LIVE_LUMA_URL` | Free webinar Luma registration |
| `NEXT_PUBLIC_LIVE_YOUTUBE_URL` | Public stream during 31 Oct 16:00–17:00 GMT |
| `NEXT_PUBLIC_LIVE_YOUTUBE_REPLAY_URL` | Edited public replay (later) |
| `NEXT_PUBLIC_LIVE_ZOOM_URL` | Paid session join link (ticket card + prep email) |

Asset slots (headshot, host video, personal note, demo idea, tool list, proof)
live in `LIVE_ASSETS` in `lib/live/config.ts` — empty means the section stays
hidden.

## Existing Convex setup

The workshop bridge secret must already match on both sides. Keep the existing
`workshop_seats`, `workshop_orders` and `workshop_seat_counts` rows. No direct
Convex deploy, seat seed, secret change or magic-link test is part of WP139.

## Local verification

Run `node_modules/.bin/vitest run convex/liveWorkshopCheckout.test.ts tests/live/webhook-route.test.ts` with the locked dependencies. Synthetic users, an isolated Convex store, local signatures and Stripe mocks cover the original window and closed dates. No provider credentials or external transactions are required.

## Cron

`vercel.json` runs `GET /api/live/reconcile` daily (`23 4 * * *`) with
`Authorization: Bearer $CRON_SECRET` to release lapsed holds.

## Email follow-ups (not in this PR — John to approve)

- Abandoned-cart reminder for pending workshop orders
- Session reminder / Zoom link email before Sat 14 Nov
- Replay delivery email after the session

No workshop emails are sent automatically beyond the existing auth magic-link
flow and Stripe's own receipt.

## Isolation checklist

- [ ] New Checkout Sessions always set `metadata.purpose` and
      `payment_intent_data.metadata.purpose` to `weekendmvp_workshop_v1`
- [ ] Prices use the lookup keys above with `tax_behavior=inclusive` and tax
      code `txcd_20060045` on the product
- [ ] Webhook events include async payment succeeded/failed
- [ ] Legacy `/api/stripe-webhook` left unchanged (ignores this purpose)
- [ ] Membership / credit-pack catalogs unchanged
- [ ] Parked claim-to-pay flow / preview bridge untouched
- [ ] No bare Payment Link without purpose (would enroll ship·able Beehiiv)
