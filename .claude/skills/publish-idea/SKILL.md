---
name: publish-idea
description: Prepare WeekendMVP startup ideas with the repository-owned Pain Engine, free public sources and private editorial review. Use for idea discovery, shortlist review and private submission preparation.
---

# Prepare a WeekendMVP idea

Work from the WeekendMVP checkout using Node 22. The editor can ask “Find three ideas for review”, “Show my pending ideas”, or “Prepare this approved idea for editorial”. Run the commands on their behalf. Public release is a separate editorial action.

## Discover and shortlist

1. For discovery, run `npm run pain-engine:run -- --live --top 3`. Use the requested positive batch size. For a queue request use `npm run pain-engine:run -- --list`. Fixture runs are engineering checks only.
2. Only shortlist records from live discovery. Read the actual review records. Open the public receipts and check who experienced the pain, how many independent reports there are, what workaround was observed and which assumptions still need testing. Check for the same customer, job and mechanism in the catalogue and pending queue. If access is missing or the evidence is weak, say so.
3. Return a shortlist with the title, buyer, source links, strongest objection and recommendation. BUILD, PIVOT and PASS are recommendations about building the product. PASS means the engine advises passing on the opportunity. A low-yield run may produce fewer suitable ideas than requested, including zero. Keep unverified competitor prices, keyword metrics and aggregate demand out of proposed copy.
4. For a category, supplied title or draft, first check the queue for a supported match. Say when the owned runner lacks targeted research for that brief. Preserve the brief for editorial follow-up. Keep the held backlog on hold. Do not silently run a broad scan in place of a targeted request.

## Prepare an approved idea

Read the exact draft and evidence with the editor. Record their explicit decision using `npm run pain-engine:run -- --approve <slug>` or `--reject <slug> --reason "..."`. An approval here is a local queue decision.

Run `npm run pain-engine:submit-editorial -- --slug=<slug>` to prepare the private artifacts. Supply editor-approved `--title=...` and `--product-name=...` overrides if the bridge requires them. Report the dry-run result and any blockers. This command writes local preparation bookkeeping. An authorized private import additionally requires the exact artifact confirmation, verified backup, target and server credentials described in the submission script. Report the returned candidate identity and private panel link after a successful import. Changes to a previously submitted idea belong in a new editorial revision.

In the editorial panel, the signed-in editor inspects receipts, resolves unsupported claims, reviews the current revision and uses the available release controls when authorized. Surface deployment or reader-health failures for engineering. Keep paid enrichment, Recraft image generation, Git publication, production writes and scheduling outside the default discovery request. Use the built-in editorial image fallback for the owned path.

The prior title-driven provider workflow is documented in `docs/plans/idea-engine/legacy-publish-idea.md` for explicit legacy maintenance. This skill's discovery path requires no Ideabrowser, model subscription, keyword API or image purchase.
