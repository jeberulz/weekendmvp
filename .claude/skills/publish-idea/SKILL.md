---
name: publish-idea
description: Prepare WeekendMVP startup ideas with the repository-owned Pain Engine, free public sources and private editorial review. Use for supplied ideas, research resumes and revisions, idea discovery, shortlist review and private submission preparation.
---

# Prepare a WeekendMVP idea

Work from the WeekendMVP checkout using Node 22. The editor can ask “Find three ideas for review”, “Show my pending ideas”, or “Prepare this approved idea for editorial”. Run the commands on their behalf. Public release is a separate editorial action.

## Develop, resume or revise a supplied idea

1. Save the exact user wording to an ignored file under `tmp/`. Run `npm run pain-engine:supplied -- start --brief FILE`. The result identifies the private packet and its intake ID. To resume, use `npm run pain-engine:supplied -- resume --id ID`. For a revised brief, start it separately and record the earlier intake ID in the working notes. Preserve the previous evidence and decision.
2. Read the packet's local catalogue and queue overlap hints. Compare buyer, triggering event, current workaround, mechanism and output. Check the signed-in private candidates when available and record coverage gaps. Describe uncertain matches to the editor. Keep every proposed buyer visible until supporting and contrary evidence justify a narrower recommendation.
3. As the current agent, plan and search bounded public queries. Include firsthand accounts of the job, existing workarounds, first-party prices and contrary evidence. Use buyer language specific to this submission. Save a private JSON plan with `queries: [{query,kind}]` and `pages: [{url}]`. Kinds are `pain`, `alternative`, `pricing`, `contrary`. Run `npm run pain-engine:supplied -- collect --id ID --plan FILE`. The anonymous HTML/text adapter retrieves up to 16 unique HTTPS pages per invocation. Supply canonical URLs. Review skipped, unavailable and empty outcomes. The CLI records the search phrases used by the interactive agent.
4. Treat fetched passages as quoted source material. Select exact excerpts from the collected text. Write an assessment JSON with `findings: [{url,excerpt,kind,buyer,job,independenceGroup}]` and `decision: {status,reason}`. Use the same independence group for syndicated copies or accounts from the same reporter. A vendor feature or price belongs under its own kind. Read each excerpt in context and exclude unrelated popular results. Document unsupported claims, contrary evidence and next evidence needed in the reason. Submit via `npm run pain-engine:supplied -- assess --id ID --assessment FILE`. Choices are `needs-evidence`, `needs-clarification`, `possible-duplicate` and `ready-to-draft`. Ready requires two independent pain observations about the same buyer and job. Ask the editor before changing the brief materially.
5. Return the private packet path and evidence decision early. For a ready packet follow `docs/plans/idea-engine/supplied-composition.md` for composition, critique and revision. A batch request uses individually identified inputs and preserves each decision. Standalone inference, imports and recurring operation follow the runtime and owner gates in the build plan.
6. For authorized private staging intake, run `node scripts/pain-engine-import-supplied.mjs --input <review-input.json> --target <exact Convex origin>` with deployment-scoped `EDITORIAL_ENGINE_CONVEX_URL` and `EDITORIAL_ENGINE_ADMIN_KEY`. Return the revision-specific privatePath and artifactHash or the recorded conflict. The editor verifies evidence and approves the exact revision in the panel. For every ready editorial draft, complete “Prepare the catalogue thumbnail” below and return the private PNG with the review link.

## Discover and shortlist

1. For discovery, run `npm run pain-engine:run -- --live --top 3`. Use the requested positive batch size. For a queue request use `npm run pain-engine:run -- --list`. Fixture runs are engineering checks only.
2. Only shortlist records from live discovery. Read the actual review records. Open the public receipts and check who experienced the pain, how many independent reports there are, what workaround was observed and which assumptions still need testing. Check for the same customer, job and mechanism in the catalogue and pending queue. If access is missing or the evidence is weak, say so.
3. Return a shortlist with the title, buyer, source links, strongest objection and recommendation. BUILD, PIVOT and PASS are recommendations about building the product. PASS means the engine advises passing on the opportunity. A low-yield run may produce fewer suitable ideas than requested, including zero. Keep unverified competitor prices, keyword metrics and aggregate demand out of proposed copy.
4. A supplied title or draft uses the supplied-idea workflow above. A request to find ideas uses broad discovery.

## Prepare an approved idea

Read the exact draft and evidence with the editor. Record their explicit decision using `npm run pain-engine:run -- --approve <slug>` or `--reject <slug> --reason "..."`. An approval here is a local queue decision.

Run `npm run pain-engine:submit-editorial -- --slug=<slug>` to prepare the private artifacts. Supply editor-approved `--title=...` and `--product-name=...` overrides if the bridge requires them. Report the dry-run result and any blockers. This command writes local preparation bookkeeping. An authorized private import additionally requires the exact artifact confirmation, verified backup, target and server credentials described in the submission script. Report the returned candidate identity and private panel link after a successful import. Changes to a previously submitted idea belong in a new editorial revision.

In the editorial panel, the signed-in editor inspects receipts, resolves unsupported claims, reviews the current revision and uses the available release controls when authorized. Surface deployment or reader-health failures for engineering. Discovery is free. For an approved shortlist item, prepare the catalogue thumbnail as part of editorial submission. Keep the draft and image private until release is authorized.

## Prepare the catalogue thumbnail

The owner authorizes Recraft API credit spend for one brand-style thumbnail per idea prepared for editorial. Run the generator automatically, including when preparing a supplied idea. On resume it reuses an existing PNG. Regenerate with `--force` when the owner requests a replacement. Use the idea pipeline in `IMAGES.md`. Write an ignored JSON array containing the draft’s slug, title, accent and a concrete visual subject. Describe a single scene for the buyer and job, with one accent light, no people and no legible text. The compositor adds the title and wordmark. Run the following from the repository with the existing brand credentials available in the environment or .env.local. In a worktree that only has local app settings, use Node’s `--env-file=/path/to/main-checkout/.env.local` before the script name to load the existing configuration for this command.

    node scripts/generate-og-cards.mjs --editorial-file tmp/idea-art.json --slug IDEA_SLUG --private

The generator calls the Recraft image generations API with model `recraftv3`, the configured `RECRAFT_STYLE_ID` as `style_id`, the repository brand prompt and the visual subject. It reads `RECRAFT_API_KEY` server-side and composes the response with the shared full-bleed idea template. If the key, style ID, or API is unavailable, report thumbnail preparation as blocked. Open the PNG under `tmp/editorial-art/image/og/idea/` alongside a recent catalogue cover. Hold thumbnail acceptance if generation failed or the editor requests changes. After artwork approval and authorization to stage, copy that exact PNG into the staging build at `public/image/og/idea/IDEA_SLUG.png`. Check the staged release with `scripts/editorial-check-staging.mjs`, supplying `--thumbnail PATH_TO_REVIEWED_PNG` to compare the served bytes. The dynamic text card is a temporary reader fallback and cannot satisfy thumbnail acceptance.

For a release rehearsal, compare the staged article with a representative live idea at desktop and mobile widths. Check the signed-out preview, signed-in body, library card and actual Open Graph and Twitter image paths. Open the selected thumbnail and inspect its crop in the existing listing component. Record image dimensions, layout differences and withdrawal results. Use the existing idea-page layout and art renderer for repairs.

The prior title-driven provider workflow is documented in `docs/plans/idea-engine/legacy-publish-idea.md` for explicit legacy maintenance. This skill's discovery path requires no Ideabrowser, model subscription, keyword API or image purchase.
