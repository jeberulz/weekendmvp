# WP137 · Workshop illustrations

## 1 January 2027 · Setup

Work Package on `codex/wp137-workshop-illustrations` from `9d3ea70d`. The approved square Luma covers are local references. Use the permanent IDs from the public catalogue so repeated themes have their own illustration and a moved date keeps its artwork. Limit changes to artwork, the free workshop surfaces, single-booking confirmation, tests and documentation. Check responsive layouts, sharing, email, typecheck, lint, tests and build.

## 1 January 2027 · Implementation

- S1. Adapted each approved poster into a text-free landscape illustration with built-in ImageGen. The [workshop runbook](../runbooks/live-saturday-workshops.md#workshop-illustrations) covers the reusable asset command and master WebPs. Each 1200×630 social card uses the catalogue title and accent. No scheduled time appears in the image.
- S2. The featured link, calendar thumbnails and detail pages use responsive artwork. Month filters, topic links, dedicated URLs, native forms and the text-only date picker retain their existing behavior. The hub shares the featured session, and direct links keep their own image when booking closes. Open event markup uses the same image as social metadata.
- S3. Confirmations embed a single 480×320 JPEG for a known workshop, with a generic sketch for multiple dates or an unknown ID. Session access, calendar data, plain text, delivery triggers and the other email templates remain unchanged.
- S4. Locally verified the hub and all eleven details at 320, 390, 666, 768, 1024 and 1340 pixels. Checked the March filter, matching previews and simulated single and eleven-date registration with loopback fixtures. Reviewed all eleven rendered share cards and checked light and dark confirmation layouts at 320, 390 and 720 pixels with synthetic links. No inbox send, real registration, production changes or Luma edits.

## 1 January 2027 · Checks

Regenerated local Next route types after switching from the older branch. The app and Convex type checks passed. Lint reported 43 existing warnings and no errors. The changed files had no lint warnings. The production build generated 548 static pages.

The main checkout's runtime check detected legacy Ideabrowser references in ignored local newsletter skill files. Left them untouched. Ran the complete test suite in a temporary clean worktree at 9d3ea70d with the same implementation and tests. All 7,846 executed tests passed and seven were skipped. Removed the temporary checkout. The updated site and email code still require a release.

## 1 January 2027 · Release approval

John approved live deployment of the website and email illustrations. Production and the branch base both match `9d3ea70d`. The server trace check passed. Use the existing main-branch Vercel build, which deploys the serving Convex functions first. No schema or registration changes, outbound test emails or Luma edits are included.
