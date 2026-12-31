# Landing page editor

Open `/admin/pages` after signing in as the bound Weekend MVP super-admin. The dashboard, singleton form and branch views all live under this address. The 5-to-9 Builder guide reads its published copy from the guide singleton at build time.

## Local editing

Use the project's usual authenticated Next development setup with a local Convex deployment and its bound operator. With all four Keystatic settings empty, saving updates `content/landing-pages/guide-5-to-9-builder/index.json`. Local tree enumeration starts inside `content/landing-pages`. Each page will have one JSON singleton. The editorial demo has no filesystem access.

For GitHub-mode development, start at the loopback address `http://127.0.0.1:<port>` and sign in there. The site session cookie belongs to that host. Keystatic changes localhost to 127.0.0.1 during GitHub login.

## Editing the builder guide

Keep the opening section in its own group. In **After the email gate**, drag sections into reading order and keep exactly one of each type. Public anchor IDs from the original guide stay with their sections. The FAQ moves together with the closing panel. Steps retain their worked examples when renamed or moved. Skills, roles, weeks and FAQ rows each keep their wording together. The saved checklist uses the same 18 item numbers as before the migration.

Keep `{ideaCount}` in the library summaries and a FAQ answer, `{price}` in each Build-Along promise, and the founder note's two offer tokens. The reader resolves `{section:ideaBank}` and similar references to the current section number. The offer switch, checkout link, current price, subscription integration, and public gate boundary come from code.

Run `npm run audit:guide -- --slug=5-to-9-builder` to validate the same content used by the site.

## Editing the 5-to-9 Starter

Open **5-to-9 Starter** to edit the opening, four middle sections and final signup copy. The opening and final signup have fixed placements. Keep one of each middle section and keep the Day 1–5 copy aligned with the existing email sequence. Use evergreen free workshop calendar labels with no pricing. The two calendar destinations, idea count and both Beehiiv form destinations come from code.

## Editing the Starter Kit

Select **Starter Kit** to edit the opening, rules, build steps, resources and closing actions. The first three steps remain in teaching order. In **Resources**, drag the ideas, prompts and templates into reading order and keep one of each. The sidebar follows that order. Existing URLs with fragment identifiers still find their sections.

Keep `{count}` in the idea and prompt headings and contents labels. The displayed count comes from the corresponding list. Prompt bodies go straight to the clipboard, so preserve intended line breaks and placeholders. Signup automation and the booking destination come from code.

## Editing Shipable

Open **Shipable** to edit copy, metadata, testimonials and the FAQ used in structured data. Keep one of each editorial section and drag them into reading order. The opening, schedule, ticket, timezones, teacher and free signup stay in their existing positions.

- Ticket details expose the Date, Start, Length and Format labels. Their values, including the 90-minute duration and TBA state, come from code.
- Ticket line labels live with the matching items in **What is included**. Their six dollar amounts, the total value, the two bonuses, and the displayed seat price come from code.
- Keep `{price}` in the ticket heading and `{stackValue}` in the value stack heading. Use these tokens for monetary amounts in offer prose. The editor has fields for copy on the free form. Its signup automation, the date and timezone values, and the seat status come from code.

## Editing the Dare draft

Select **Dare (draft)** for editorial copy and the existing worked examples. Keep the `[[DATE]]`, `[[TIME]]`, `[[TZ]]`, `[[STAT_YEARS]]` and `[[STAT_SHIPPED]]` placeholders where they appear in copy. The code supplies the draft schedule and timezone rows, ticket amounts and $29 CTA. The page stays noindex and the seat form continues to capture waitlist leads.

## Editing the Live hub

Select **Live hub** to edit the calendar introduction, host bio, FAQ and replay heading. The FAQ appears on the calendar and each workshop page. The host bio appears on individual pages. The calendar omits pending replays. Edit the workshop title, audience, takeaways, preparation and agenda in `lib/live/q1.ts`. Keep the ID stable so existing links still work. **Admin → Workshops** controls registration, rooms and seat limits. An upcoming announcement can appear before registration opens. See the [workshop runbook](live-saturday-workshops.md) for the launch checklist and visibility rules.

## Editing the free webinar

Select **Free webinar** for the open, live, replay and ended copy. The published title, schedule, screen sketches, registration and replay destinations come from code. Keep `{replayDays}`, `{longDate}` and `{firstScreenTime}` where the current copy uses them. The FAQ also uses `{timeZoneSummary}`, `{tools}` and `{supportEmail}`. The tools answer requires configured tools. The attendee section requires at least two configured quotes.

The search title keeps `{eventTitle}`. The search description keeps `{durationMinutes}`, `{sessionStart}` and `{replayDays}`. The browser metadata, social cards and event description use the same copy. The schema gets its event title and dates from configuration.

## Editing the Build-Along

Select **Build-Along** to edit the session description, agenda wording, included items, audience, host copy, postscript and FAQs. The included items feed all three public placements. Keep the price, session and cutoff tokens in the ticket copy, postscript and currency FAQ. Ticket availability, amounts, sales cutoff, recording notice, refunds and cancellations come from code. The checkout endpoint verifies the visitor's session and sends signed-out visitors through signup with their return path.

The search title keeps `{eventTitle}`. The search description keeps `{durationHours}`, `{platform}`, `{sessionStart}`, `{standardPrice}` and `{seatCount}`. The browser metadata, social cards and event description use the same copy with values from the session configuration.

## Editing the homepage

Select **Homepage** for the eleven sections, search copy, and the questions and answers shown on the page. Page copy and FAQ structured data use the same entries. Keep `{ideaCount}` in the search title and description, and `{hours}` in the Weekend Test estimate and closing line. The page keeps reading current idea figures, selection, library rows, signup availability and prompt text from the app. The Start here links keep their existing destinations.

## Enhance with AI

Open **Enhance with AI** from the page editor. The section menu is built from the landing content schema. The homepage can also accept a new editorial note or checklist above the closing call. Generate a preview to compare the proposed wording and see reported token usage with an approximate charge. The server uses the existing `ANTHROPIC_API_KEY`. Its absence disables generation. Pre-call estimates are rough and actual billing is calculated by Anthropic. The preview uses Claude Haiku 5.5 and a six-per-minute process-local limiter for the single operator. [Claude Haiku 5.5 model card and pricing](https://platform.claude.com/docs/en/models/haiku-5-5/overview)

In GitHub mode, enter a `content/` branch before generating. Enhance loads the selected draft's sections or uses `main` as the starting point for a new branch. **Approve and save draft** commits the reviewed wording to that branch, refreshes the section picker, and links to the saved page in Keystatic. Continue on GitHub to open and merge the pull request. Local development saves the same JSON file directly. Discard simply closes the preview. Generate a fresh preview if the source copy changes or the review expires after 15 minutes.

Enhance uses the current Keystatic GitHub session and the existing `KEYSTATIC_SECRET`. If Enhance asks you to reconnect after an upgrade, sign out of and back into GitHub from Keystatic. The approval API uses the GitHub App’s Contents permission and the page’s reviewed blob SHA. [GitHub repository contents API](https://docs.github.com/en/rest/repos/contents#create-or-update-file-contents)

## GitHub setup for the owner

1. Protect `main` on GitHub. Require a pull request and passing CI. Apply the rule to the owner and GitHub App, including administrator bypass settings. Keystatic opens the repository default branch. Saving there prompts for a content branch before sending a commit. GitHub enforces branch protection independently for every client.
2. Create an owner-only GitHub App and install it solely on `jeberulz/weekendmvp`. The shipped adapter's app manifest requests repository Contents read/write, Metadata read, and Pull requests read. Enable expiring user tokens. Disable webhooks if creating the app by hand. Use the deployed site's `/admin/pages` URL as the homepage and its `/api/keystatic/github/oauth/callback` URL as the callback. Add `http://127.0.0.1/api/keystatic/github/oauth/callback` for loopback development.
3. Set the app's client ID, client secret, and a random encryption secret of at least 32 characters in the three server-only `KEYSTATIC_*` variables in `.env.example`. Set the public app slug in `NEXT_PUBLIC_KEYSTATIC_GITHUB_APP_SLUG` at build time. Store real values in the host's secret settings. An incomplete set disables the editor. An unconfigured production installation also refuses access.
4. Sign in to Weekend MVP and open `/admin/pages`. Complete Keystatic's GitHub sign-in. Create or select a `content/` branch before editing, and verify the branch name before saving. Open the pull request on GitHub, review the actual JSON change and CI, then merge as the repository owner. The editor never requires a Vercel preview. The owner can disable previews for `content/*` if desired.

In GitHub mode a visitor can start OAuth and reach its callback. Exchanging an authorization code, refreshing a token and accessing repository data require a live operator session. The browser can read the GitHub access cookie at the editor path. The API receives a separate HttpOnly cookie for logout and refresh. JSON files and browser configuration contain no provider secrets.

[Keystatic GitHub mode](https://keystatic.com/docs/github-mode) · [Next.js adapter installation](https://keystatic.com/docs/installation-next-js)


## Adapter maintenance

Keystatic core 0.6.10 hardcodes its browser mount. The versioned patch in `patches/` changes its router prefix, internal links, branch navigation and app homepage to `/admin/pages`. It also checks the configured branch prefix before a GitHub save or deletion. The API wrapper maps upstream OAuth return locations to the same prefix. API requests still use `/api/keystatic`. A normal `npm ci` applies the patch. Review it and rerun the browser gate when upgrading Keystatic.
