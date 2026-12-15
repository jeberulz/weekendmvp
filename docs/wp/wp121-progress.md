# WP121 Progress | Instagram IDEA enrolment

## 2026-12-15 · Setup

- Work on `codex/wp121-idea-guide-enrolment` from `7ec1932f`. New endpoint and focused tests only, plus operator notes. No changes to existing signup logic.
- The live 5-to-9 Starter has a published Add by API trigger and an immediate first email. The landing page explicitly selects that guide. The default website campaign would select a different automation.
- Blotato sends a fixed email and follower payload after the DM. A stored email skips its email gate. Disclose email use in an opening opt-in before the follow step and never infer consent from historical runs. No bulk import.
- Check the route with mocked vendor responses. Full checks are typecheck, lint, test, build and the project CI suite. Live validation is separate.

## Route and tests

- POST /api/blotato/idea is isolated from the website signup route. The server uses the publication that owns the published guide and checks the configured guide against GUIDE_AUTOMATION_ID. There is no fallback to the default welcome series. No changes to Convex, landing pages, paid offers or email content.
- An unknown address uses subscription creation with the guide ID. An existing active address uses the guide journey endpoint. Beehiiv controls repeat entry. Other subscription states get no write. A conflict, timeout or ambiguous response needs inspection before retrying.
- Ten offline tests passed with mock data. Targeted ESLint, TypeScript and an isolated Next.js 16.4.6 production build passed. The local server returned 401 on unsigned POST and 200 on the read-only readiness check using mock settings. See PR checks for full-repository results. These checks do not prove inbox delivery.

## Activation checklist (pending)

1. The Blotato header holds a dedicated random 256-bit bearer credential. Production verifies only its SHA-256 digest, never the token itself, in source. The digest is of the whole Authorization value including the Bearer prefix. A sensitive server variable BLOTATO_IDEA_SECRET can override the verifier with a new random secret of at least 32 bytes encoded as hex. Set it to disabled to turn off the endpoint. The built-in verifier is unavailable outside Vercel production. Never use the Beehiiv key as the webhook credential. Keep the value out of URLs, logs, chat and source. Verify existing BEEHIIV_API_KEY can read and create subscriptions and add automation journeys. Check BEEHIIV_PUBLICATION_ID and BEEHIIV_GUIDE_AUTOMATION_ID against the live 5-to-9 Starter. Leave the existing opt-in settings in place.
2. After deployment, check https://www.weekendmvp.app/api/blotato/idea for a true readiness result and no redirect. This checks server configuration only. Unsigned POST must return 401. A 503 means the webhook is unconfigured or disabled.
3. Keep inbound DM keyword requests separate. They skip the opening opt-in. Give them the existing guide link directly with no email gate and no webhook, so the website asks once. Preserve the follow check. Never attach the credential to an inbound DM keyword trigger.
4. For Instagram IDEA comments, require an opening DM before the follow and email gates. Suggested copy is “Want the free 5-to-9 Starter? Tap or reply EMAIL ME THE GUIDE for five daily lessons, then a daily Weekend MVP idea. We’ll use your saved email or ask for it once. Unsubscribe anytime.” Use the matching button EMAIL ME THE GUIDE. Keep the follow check, then ask “Which email should get your five lessons and daily Weekend MVP ideas? Reply with it here. Unsubscribe anytime.”
5. Remove the landing-page button from the comment flow. Use “Check your inbox for Day 1 of the 5-to-9 Starter. If you see a confirmation email, confirm first. Nothing after 10 minutes? Check spam, then reply HELP.” The final DM precedes the webhook. Do not promise delivery has already happened.
6. Enable POST to the verified HTTPS endpoint with Authorization set to Bearer followed by one space and the shared secret. Use Blotato's built-in JSON body. Only a confirmed follower with an address can enter. Make one fresh opt-in from a controlled test account. Confirm a 202, one matching Beehiiv journey and receipt of Day 1. Confirm a repeat does not create a second running journey. A completed Blotato run alone cannot establish success. Inspect non-2xx results and timeouts in run history. Do not blindly replay old runs.
7. Roll back by turning the webhook off first and restoring the guide link with no DM email gate. Replace the verifier or set the override to disabled and redeploy. Leave subscription histories and suppression states alone.

[Blotato DM automations](https://help.blotato.com/rest-api-reference/dm-automations) · [Beehiiv subscriptions](https://developers.beehiiv.com/api-reference/subscriptions/create) · [Beehiiv journeys](https://developers.beehiiv.com/api-reference/automation-journeys/create)

## Approved build prerequisite

The production audit blocked CI on @convex-dev/auth 0.0.95. With owner approval, pin the maintained v1 release 0.0.100 in the manifest and lockfile. Its dependencies, peers and generated sign-in action arguments match the prior release. No v2 migration or audit exceptions. CI must pass on the final revision before merge.
