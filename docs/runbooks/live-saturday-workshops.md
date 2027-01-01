# Free Saturday workshops

Use `/live` for the full calendar. Visitors can filter by month, open a workshop to book that date or choose several Saturdays in one booking. **Select all** covers every open date across months and topics. Review the selected dates before submitting. A new date never joins an existing selection automatically.

## Links for email and Luma

- For one workshop, use its dedicated page, for example `https://www.weekendmvp.app/live/2027-01-16-claude-projects`. The original ID stays in the URL after a reschedule. Check the date and registration status on the published page before sending traffic.
- **Share workshop** copies a clean link. Add campaign tags to the email link before sending, for example `?utm_source=beehiiv&utm_medium=email&utm_campaign=q1-2027-workshops-launch&utm_content=2027-01-16-claude-projects`.
- A topic link such as `/live?theme=claude-projects` follows the next matching session. Existing Luma referrals to the calendar with `utm_source=luma` and an exact workshop ID in `utm_content` redirect to that date and retain campaign tags. A closed date never redirects to a different workshop.

## Workshop illustrations

The calendar features the same session as its main booking link. The page, thumbnails, social cards and single-date confirmation use its permanent ID. A change of date needs no image edit. The schedule supplies the date and time shown to visitors. Multi-date confirmations and reminders retain the series sketch.

To add or replace an illustration, save a text-free landscape PNG at a 3:2 aspect ratio with the full session ID as its filename, for example `2027-01-16-claude-projects.png`. Use Node 22 to run `node --experimental-strip-types scripts/prepare-workshop-art.mjs path/to/approved-images`. The directory can contain just the new illustrations. Run the command without a directory after a title change to refresh the share cards from the existing WebPs.

Review the matching WebP and share JPEG in `public/image/workshops/` and the inline JPEG entries in `convex/live/workshop-images.json`. Include those files in the same change. The website serves optimized images and the email embeds just the selected illustration, so no external image service is required. Check the calendar, a direct link and a test confirmation before release.

## Before opening a date

1. Rehearse in isolation. For a visual check only, run `WMVP_LIVE_FIXTURES=1 npm run dev` on localhost and open `/live`. This option simulates availability and receipts, writes no bookings and sends no mail. It is rejected on Vercel and outside local development.
2. For a full rehearsal, use a non-serving Convex deployment and a Next preview pointed to it through `NEXT_PUBLIC_CONVEX_URL`. Leave fixtures unset. Set a separate random server-only `LIVE_REGISTER_SECRET` of at least 32 characters with the same value on both. Keep the registration switch off during deployment.
3. In Convex configure a verified registration sender in `LIVE_RESEND_FROM` and a sending key in `LIVE_RESEND_API_KEY`. The owner approved reusing Weekend MVP’s existing login sender and key for workshops. When rotating that key, update both sets of settings and test both flows. Keep the key server-side. Configure `BEEHIIV_API_KEY` and `BEEHIIV_PUBLICATION_ID` for opt-ins. Next's newsletter variables do not populate Convex. The Beehiiv key needs subscription read/write and automation write access for configured attendance journeys. Use a test publication and controlled addresses when rehearsing.
4. Review public copy, prerequisites, the actual private room, the capacity and the time registration closes for each date. Use the internal Convex functions below. Keep access links out of the catalogue, environment variables exposed to the browser, analytics and shell history.
5. Only after the deployment, sender and room are ready, enable `LIVE_REGISTRATION_ENABLED=true` on the intended Convex deployment and open the agreed dates. An announced date can be visible before registration opens. With no upcoming announcements or open dates, the hub offers the Starter, newsletter and available archives. Check the registration path before promoting it.

The calendar in `lib/live/q1.ts` contains eleven one-hour Saturdays from 16 January through 27 March 2027, at 15:00 London time. Keep the identifier fixed when moving a workshop. The catalogue supplies public copy and initial times. Convex owns approvals, times, seats and revisions. The landing editor cannot open registration.

## When the calendar and dashboard disagree

Open **Admin → Workshops** and expand **Website booking is off**. The checklist reads configuration flags from the serving Convex deployment and verifies a signed availability request from the deployed website. The UI never shows key values. A configured sender means both its settings are present. Verify delivery separately with a controlled inbox before opening any dates.

- **Website connection.** Set the same `LIVE_REGISTER_SECRET` on the correct Vercel environment and Convex deployment. Redeploy the website after a Vercel variable change. A connection failure can also mean the website points at the wrong backend or a deployment is unreachable.
- **Confirmation emails.** Check the workshop Resend key and verified From address in Convex. Website access emails and newsletter enrollment operate independently.
- **Registration switch.** Keep bookings disabled until ready. Switching registration on still requires an operator to open individual dates and supply real guest links. Never copy the host's Luma join link from a calendar invitation.

The eleven announced Q1 dates appear on `/live` before setup and while saved as announcements. They show **Registration opens soon**, carry no booking action or Event markup, and drop out when the scheduled start arrives. The first open workshop takes priority over announcements. Saving an announcement uses its updated time. Closing, cancelling or postponing the date hides it. Availability errors hide announcements until the website can verify them again. The website can read the public announcement IDs and times without a signing key, even while registration is disabled. Private room details, guest information and booking revisions stay out of that response.

## Using Admin → Workshops

Open `/admin/workshops` with the bound super-admin account. The page loads the eleven dates from Convex, including dates still to set up. The roster and search terms stay off the public site and out of URLs.

1. Start with **Confirmed seats** and **Unique people**. A person who reserves three Saturdays fills three seats. The seven-day chart counts each person's earliest remaining reservation on the London calendar. The source table credits their first recorded signup and counts them once if they attended any date. Unmeasured sources stay unattributed.
2. Compare the capacity bars before adding another session. For attendance, divide marked attendees by all marked outcomes. Leave uncertain guests unmarked. Cancelled bookings and cancelled or postponed sessions are excluded from series totals.
3. **Active on Beehiiv** counts unique people whose latest observed provider status is active. **New via workshops** requires creation evidence from registration and an active status. Newsletter requests include existing readers and people awaiting validation. A failed check leaves the last successful status intact and flags the failed check. These counts cover workshop guests only.
4. Select a date, then **Settings** to set the capacity, private room and cutoff. For a new date, leave **Registration opens soon** selected and choose **Review settings → Save announcement** to keep it visible without accepting bookings. **Closed (hidden)** removes a date from the public calendar. **Open** accepts registrations once setup is complete. Times in the summary use London time. Editable date and time fields use UTC. Keep the room field empty when editing a configured workshop to retain the existing link. Review the date and effect of the change in the confirmation dialog.
5. In **Guests**, search by name, email or source and filter by provider status. Cancel a seat when a guest asks to withdraw. After the workshop, filter and select only verified guests for each bulk attendance action. Check the selected count before confirming.
6. **Check Beehiiv** queues a read-only check for newsletter requests on this date. It does not create subscriptions, change tags or send mail. Requests are staggered and limited to one refresh per workshop per five minutes. Use **Refresh data** after processing to see the updated checks. Membership changes made directly in Beehiiv appear after the next check or workshop sync.
7. Use **Delivery** to investigate failed jobs and retry after checking the provider. A retry rechecks eligibility. After the workshop, share an approved replay through **Settings**. The dashboard records changes in the admin audit log without email addresses or room links.

## Reading registration analytics

Open **Admin → Workshops → Analytics**. Refresh data to take a new snapshot. Choose the last 14 London dates, the last seven or the preceding seven. Today is partial. Select a metric for its daily trend. The same person or browser can appear in more than one day or channel. Each total counts them once within its scope.

- **Campaigns** shows the workshop link’s `utm_campaign`. For a Beehiiv send, use the same campaign on every link and `utm_medium=email`. Select it to compare the calendar with the individual landing pages. **Sources** groups by `utm_source`, then campaign. The chart marks the first measured email visit in the selected period. It cannot verify a send time. A newly tagged visit replaces the tab’s entry page. Untagged navigation keeps it for 30 minutes of inactivity.
- **Visitors** counts consenting browsers. Form focus counts as a start. Newly confirmed website seats also count as evidence of a visit and start. Conversion divides distinct measured browsers with a remaining confirmed booking by all measured browsers. No visits means the rate is unavailable. Consent declines, blocked storage and historical bookings can leave seats without measured visits. No visits are backfilled.
- **Registrants** counts normalized addresses with a confirmed website reservation in the period. **Seats booked** counts each date separately. New subscribers require workshop creation evidence in the period and an active latest Beehiiv status. These are separate from newsletter checkbox selections. **Manage** retains the series-wide first acquisition summary.
- Capacity always uses the whole series and the current website limits. Open dates at 70% or above show as filling up. Completed dates show attendance among marked bookings only. Luma guests remain separate.
- The report reads at most 20,000 measurement records. Above that bound it indicates unavailability instead of showing a partial conversion rate. Additional source and campaign combinations beyond 50 roll up under Other, with booking labels taking priority. Random browser IDs rotate after 14 days. The hourly cleanup expires measurement rows older than 15 days without changing registrations.
- Release the additive Convex schema and functions before the Next app. Both use the existing registration signing key. Local workshop fixtures suppress all measurement writes. No new email automation or provider credential is needed.

## Comparing Luma with website signups

Open **Admin → Workshops → Luma acquisition**. This is a read-only report for [Weekend MVP Live](https://luma.com/weekend-mvp). Website registrations and Luma RSVPs use separate inventories. Reserve an allowance for Luma in the actual room before setting the website capacity. Continue handling Luma guest communication, cancellations and capacity in Luma. No import creates a booking, queues a message or subscribes a person to Beehiiv.

### Free Luma workflow

[Luma includes CSV import and export in its free plan](https://luma.com/pricing?locale=en-GB). No API key or paid automation service is required. Configure the same workshop signing secret already used for website bookings. There are two independent ways to measure acquisition.

1. **Website referrals.** Choose the workshop calendar or a topic in **Link destination**, select **Copy link** and put the URL in the relevant Luma listing. Topic links follow the next matching workshop. The site records Luma as the first source for visitors who allow analytics and have no earlier attributed source. The dashboard counts those people, their qualifying website seats, anyone marked present, and newly created subscribers with a confirmed active Beehiiv status. These numbers update with website registrations. Use **Refresh data** to reload them. Referral links do not report a Luma RSVP.
2. **RSVPs in Luma.** From the event's Guests tab use [Download All Guests](https://help.luma.com/p/download-guest-csv). Avoid filtered exports. In **Import a Luma guest list**, enter the individual event link, name and London date, then choose the CSV and review the counts. **Save report** stores a snapshot in Convex. Under **Event breakdown**, use **Update CSV** to reuse the details, choose a fresh file and confirm **Replace report**. Refresh before planning capacity and again after the event. **Remove import** removes the local snapshot only.

For the calendar bio or event description, use [See all free Saturday workshops](https://www.weekendmvp.app/live?utm_source=luma&utm_medium=referral&utm_campaign=q1-2027-workshops-luma&utm_content=calendar). If the same workshop accepts RSVPs on both sites, add “Already registered here? Your place is saved. Use this link for other dates.”

The browser extracts email, approval status, check-in and join signals. Other fields, including private answers and ticket keys, stay in the browser. Include the email and approval status columns. Missing check-in or join columns yield no recorded signals. The importer accepts up to 2 MB and 1,500 eligible people per event, across 30 events and 5,000 approved guest entries. It rejects empty replacements. Remove an event if all its guests have withdrawn.

### Reading the numbers

The comparison counts approved emails once across the displayed Luma events and once across valid website bookings. **Luma only** counts approved addresses with no website reservation. **Both channels** counts the intersection and **Combined reach** counts each address once. These measures describe audience overlap. They cannot establish which channel caused a signup. Per-event **Also on site** means a booking on any qualifying website date. Pending, waitlisted, invited and declined guests do not increase approved reach. Group tickets are merged by normalized email. Check-ins and virtual join clicks are separate signals. A join click alone cannot establish attendance.

Convex stores event metadata, counts and keyed fingerprints for approved addresses. Only counts and event metadata reach the report. Rotating `LIVE_REGISTER_SECRET` requires fresh CSV imports before matching can resume. The first new CSV after a rotation resets the old unmatched import set.

## Private operator functions

Use the Convex dashboard with operator access. Select the intended deployment before each change. The functions below are internal. The example is a closed rehearsal with a placeholder room and an illustrative capacity.

```json
{
  "sessionId": "2027-01-16-claude-projects",
  "expectedRevision": 0,
  "status": "closed",
  "capacity": 50,
  "joinUrl": "https://example.invalid/replace-with-a-private-room"
}
```

- Run `live/freeOperator:configure` with an initial revision of zero. Record its returned revision. The room must use HTTPS. Capacity is 1–150 seats and cannot fall below existing reservations. The optional `startsAt` and `registrationClosesAt` values are epoch milliseconds. The cutoff defaults to the end of the hour and moves by the same offset when the start changes.
- Read `live/freeOperator:list` with `{"sessionId":"2027-01-16-claude-projects","paginationOpts":{"cursor":null,"numItems":50}}`. Follow the returned guest cursor. This private data includes email addresses and attribution. Use the current revision for every change.
- To open a verified room, run `configure` again with its session ID, current `expectedRevision` and `status` set to `open`. Recheck the result on the hub. A full date or one past cutoff does not accept new reservations.
- Set `announced` for a future public date without confirmed guests. This never accepts signups. Set `closed` to stop signups while retaining bookings and reminders. Set `postponed` to withdraw the invitation while keeping the roster. A new start or room issues an update. A permanent `cancelled` status cannot be reopened. Use `live/freeOperator:cancelRegistration` with a single `registrationId` to release one seat. An individually cancelled booking stays closed to repeat submissions.
- After the session ends, reconcile the roster and run `live/freeOperator:attendance` with a session ID and up to 150 `entries` containing `registrationId` and boolean `attended`. Omit unresolved people. Only an explicit false means a no-show. Check the list before submitting as a correction cannot recall an email already sent.
- Verify replay permissions and the final HTTPS URL, then run `live/freeOperator:shareReplay` with `sessionId` and `replayUrl`. It enqueues the private link once for all uncancelled guests. Public replay publishing is separate.

## What people receive

Convex records the seats and delivery jobs in one transaction. It rechecks the selected revision and capacity separately for each date. The receipt lists successes and any dates that changed or filled. A retry preserves existing consent and attribution. Only newly booked seats generate mail or a confirmed registration event.

Resend delivers one booking email covering all new dates. It contains private links and times in London and the submitted browser time zone when available. The calendar attachment and browser download include one stable event ID per workshop. The browser file contains no private link or recipient. Each session has separate 24-hour and one-hour reminders when those times are still in the future. A change, cancellation or replay concerns that session only. These emails do not depend on newsletter or analytics consent.

The HTML confirmation features the earliest booking, followed by instructions for importing `weekend-mvp.ics` and a note from John. Other selected dates each have a separate Join link. The compact titles come from `agendaTitle` in `lib/live/q1.ts`. The server-only template in `convex/live/freeConfirmation.ts` embeds artwork from `convex/live/confirmation-images.json` as inline parts. The links remain readable with images blocked. The message also includes a plain-text copy.

The two reminders, update, replay, postponement and cancellation share the confirmation's email layout. Edit the wording in `lib/live/workshop-notices.ts`. The HTML and plain text use the same copy. The mobile layout shows UK time and a shorter local time when the whole session falls on the same date for the guest. Check the full local date for a guest in another calendar day.

| Message | Private links | Calendar file |
| --- | --- | --- |
| 24-hour and one-hour reminders | Join and My workshops | None |
| Changed time or room | Latest Join link and My workshops | Updated invitation |
| Replay | Recording and My workshops | None |
| Postponed | None. The seat stays reserved. | Withdraw the previous invitation |
| Booking cancelled | None. Reminders stop for this seat. | Withdraw the invitation |

When checking appearance, look for the wordmark, signature and relevant links on both light and dark backgrounds. Each message embeds only the artwork it uses. The template offers a dark palette to clients that accept it and keeps the light styles inline. [Gmail may adjust the colors itself](https://developers.google.com/workspace/gmail/design/css#dark_theme), so check readability in the recipient’s app when investigating a report.

For a design test, send a single `[TEST]` message to the agreed inbox with public calendar links and unique test calendar IDs. Do this outside the registration queue. Verify the actual number of links and events on receipt. For several dates, import the attachment into a disposable calendar only if needed. Importing the test file creates independent events.

## Beehiiv setup

The newsletter checkbox starts checked on single and multi-date bookings. The submit button includes “and subscribe” while checked. Clearing the box removes that wording and skips newsletter enrollment without affecting registration. Submitting with the box checked queues synchronization for each newly booked date. The worker requests automatic confirmation for new addresses and applies tags when Beehiiv reports active status. No second confirmation click is required. Existing active subscribers can get workshop tags immediately. Inactive subscriptions are left alone. No private links or roster identifiers are sent to Beehiiv.

The following dynamic audiences were saved and checked in WeekendMVP. They count unique active subscribers and refresh daily. Recalculate in Beehiiv for a current count. The old paused Live Workshops segment was left untouched.

| Dynamic audience | Required subscriber tag | Meaning |
| --- | --- | --- |
| [Workshop subscribers](https://app.beehiiv.com/segments/141d0a67-5cfa-4099-b336-0fe30f6b927f/edit) | `wmvp-live` | Opted in while registering for a workshop |
| [Attended a workshop](https://app.beehiiv.com/segments/8a72da16-40d2-4c47-a482-16bd087dd38b/edit) | `wmvp-live-attended` | Marked present at least once |
| [Missed a workshop](https://app.beehiiv.com/segments/b22300f4-d63e-4dda-b274-0c991c5ebc68/edit) | `wmvp-live-no-show` | Explicitly marked absent at least once |

Someone can attend one week and miss another. These historical tags can overlap, including after corrections. Use `wmvp-theme-<theme>` and `wmvp-<sessionId>-<registered|attended|no-show|cancelled>` for a narrower audience. Use the private roster for current booking status. Cancelling a seat leaves newsletter preferences unchanged.

### Drafts to review in Beehiiv

- [Free workshop welcome](https://app.beehiiv.com/automations/433d764b-0319-4510-91bf-7699b62b4732/workflow) starts on the first addition of `wmvp-live`. It waits an hour before sending one exercise. Keep enrollment limited to once. Test alongside the publication's existing signup welcome series with a new subscriber and an existing subscriber before enabling.
- [January 16 attendees](https://app.beehiiv.com/automations/04c3f4fc-6eec-4146-97b9-445d763f74e2/workflow) and [January 16 no-shows](https://app.beehiiv.com/automations/a3fd3558-8b9b-4fef-91d7-5cc1254eaeb9/workflow) use limited Add by API enrollment. These send different educational prompts when attendance is recorded. After approval, publish in Beehiiv and set the matching Convex `LIVE_BEEHIIV_AUTOMATIONS` mapping before recording attendance.
- [Starter Day 5](https://app.beehiiv.com/automations/ccd70ec4-dff3-4a10-8d26-290cb7fa9bc2/workflow) has a staged, tagged link to the workshop calendar. Inspect the actual email body and test the destination before publishing changes from the editor. The published flow is unchanged.

```json
{
  "2027-01-16-claude-projects": {
    "attended": "aut_04c3f4fc-6eec-4146-97b9-445d763f74e2",
    "no-show": "aut_a3fd3558-8b9b-4fef-91d7-5cc1254eaeb9"
  }
}
```

All eleven workshops support subscription, welcome and segment updates. Only the first has its own follow-up drafts. For each further date that needs its own prompts, duplicate the pair, adapt the exercise and links, keep one enrollment per reader per automation, approve both in Beehiiv and add their distinct IDs under that session. Missing mappings perform tagging only. Setting a mapping later does not replay old attendance.

## Rehearsal and recovery

- Book a later date, several dates, then all open dates using controlled inboxes. Verify a single summary, local dates, private access and calendar imports. Fill one date before submitting a batch. Verify the others still succeed. Retry without duplicating seats or emails. Test a reschedule, cancellation and a late signup.
- Test newsletter consent on and off separately from analytics. With analytics consent, `workshop_register` counts new seats. `workshop_session_id` distinguishes the workshop from an analytics session. Acquisition, internal placements and email touches remain separate. Use `live/freeOperator:report` with `{}` to compare seat totals, unique people, unique attendees, recorded attendance, unresolved guests, opt-ins and first sources. It excludes cancelled guests and cancelled or postponed sessions. An opt-in count does not establish a new active subscription.
- Use `live/freeJobs:failed` with `{}` for the first 100 failed jobs. Verify provider history before invoking `live/freeJobs:retry` with a `jobId`, especially for an ambiguous send or a delayed manual retry. A successful API handoff is not proof of inbox delivery. The worker rechecks eligibility on retry. Initial subscriber sync retries for about 31 hours and expires at 48 hours. Reconcile unresolved provider validation with the publication.
- For rollback, switch registration off in Convex, close affected rooms, pause related Beehiiv flows and stop promotion. Existing guests still receive essential mail. Explicitly postpone or cancel if the workshop will not proceed. Preserve the operator tables and scheduled worker until outstanding jobs have been reconciled. Reverting a page alone cannot withdraw a calendar invitation.

## My workshops

Website guests open **My workshops** from a new confirmation, reminder, update or replay email. Previously delivered mail stays unchanged. Existing guests can use the link in their next reminder. A guest with an expired link should start from the latest email. The page at `/live/my-workshops` alone cannot identify someone. A Luma RSVP does not grant access.

- The link grants management of website seats for that email address. Treat it as private. Do not forward it, paste it into a support ticket or include it in tracking. The link targets the canonical www site. The fragment is exchanged on a separate page without vendor scripts. A signed, HttpOnly, SameSite Strict cookie scoped to `/api/live/my` lasts up to seven days. The reusable email link expires 120 days from the message's scheduled time. Signing uses the existing shared `LIVE_REGISTER_SECRET` with distinct purposes. Rotating that key invalidates existing links and sessions as well as changing the registration bridge. There is no new environment variable.
- The schedule comes from indexed lookups of the owner's registered email across the current series. Sign out from the private-link control in the footer on a shared computer. Signing out clears that browser session. A forwarded email link would still be usable until expiry.
- Guests can cancel until the scheduled start or while postponed. A guest release updates capacity and invalidates old delivery jobs. **Book again** is available only if the session is still open and has space. Operator-cancelled seats are excluded. Additional reservations use the existing booking limits and do not request a new newsletter subscription. Seats in Luma remain separate.
- The join action is available ten minutes before the start through the scheduled end. The original private guest links in transactional emails remain usable independently. After the event, use the existing operator replay command to make a recording available. The schedule response never includes meeting or recording URLs. Each access action checks the latest booking and time again.
- The time selector offers eight zones and defaults to London. The calendar options use the scheduled instants and public session details. Google and Outlook open event editors and the .ics option downloads a calendar file. The guest's private link and room URL are excluded. Worksheet responses stay in page memory. Use **Save notes** before refreshing, leaving or joining a call.
- For local review run `WMVP_LIVE_FIXTURES=1 npm run dev -- --hostname 127.0.0.1 --port 3135` and open `http://127.0.0.1:3135/live/my-workshops`. The sample clock is fixed at 14:52 GMT on 23 January 2027. Test bookings are in a separate browser cookie. The demo disables external rooms and recordings and never enqueues mail. Use a fresh browser session to reset bookings.
- For release, deploy the Convex functions and additive optional fields with the website. No backfill is required. Check an approved controlled inbox after release to verify the email client preserves the full fragment and the private page opens. Never test a cancellation on a real attendee.
