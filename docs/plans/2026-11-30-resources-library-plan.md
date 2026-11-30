# Weekend MVP resource library and publishing workflow

Proposed 30 November 2026. The owner approved the interactive mockup. [WP117](../wp/wp117-stories.md) builds the library and its starter records. The recurring original content workflow is the next phase.

## Product direction

`/resources` is a public library for solo founders building around a day job. A reader should be able to find something to use in their next work session, then know what it takes to get started. Give **AI Tools, MCPs, Guides and Skills** equal places in the resource navigation. Use **Validate, Build and Launch** as cross-collection filters and as a way to group related resources into workflows.

| Collection | How it helps | What an entry answers |
| --- | --- | --- |
| AI Tools | Choose software for a job such as prototyping or editing code. | What can I finish with it, what plan do I need, where did it fall short, and what is one reasonable alternative? |
| MCPs | Connect an agent to a service or data source. | What can the server read or change, which client and connection method did we test, and what access must I grant? |
| Guides | Follow a Weekend MVP workflow from input to result. | Who is it for, what do I need, what should I have at the end, and what can I copy or use? |
| Skills | Give an agent a playbook it can reuse. | Who maintains it, which clients did we test, what does it require, what did it produce, and where is the original source? |

Sam Despo’s Skills page uses compact cards, searchable categories, price filters and distinct browse modes. Its individual entries provide a source link and setup context. The supplied mobile screenshot also shows what can happen when navigation, a dropdown, search, pricing and sorting all compete for the first screen. Use a single four-link resource nav in Weekend MVP’s existing visual system, a job-focused search field, a small set of context-specific filters and cards that show the outcome before the click. Add public landing pages at `/resources/ai-tools`, `/resources/mcps`, `/resources/guides` and `/resources/skills`. [Skills index](https://www.samdespo.com/skills), [example skill entry](https://www.samdespo.com/skills/marketing-skills).

Use **Recommended** as the editorial sort and offer **Recently updated** when review dates are meaningful. Limit v1 filters to stage, plus access for AI Tools and tested client for MCPs and Skills. Feature one “Start here” collection on the hub that links complementary entries. The `/resources/guides` page is a curated index whose cards link to existing canonical `/articles/{slug}` or `/guides/{slug}` pages. New tool, MCP and skill detail pages use stable URLs in their respective collections. Bring in account or email requirements only where the destination already requires them and label them before the click. Keep a newsletter signup optional, below the content. Add comparisons and popularity sorting once there is a consistent comparison rubric and enough first-party data to support each feature.

## Public source map

Discovery starts with a founder task and a question, such as “How can I draft a waitlist page and see whether it makes sense to a stranger?” Use directories to identify candidates, and use primary material and hands-on evidence to decide what we can say. A listing, ranking or install count is a discovery signal. For current claims, record the vendor’s docs or pricing page, the maintainer’s release or source, and the version and date of our check as applicable.

| Collection | Discovery sources reviewed | Primary sources to substantiate the entry |
| --- | --- | --- |
| AI Tools | [Product Hunt AI topic](https://www.producthunt.com/topics/artificial-intelligence), founder questions and Weekend MVP’s existing Build With hubs | Vendor docs, pricing, changelog and a product run. Good starting points are [Cursor](https://cursor.com/docs), Lovable’s docs at `docs.lovable.dev/introduction/welcome` and [v0](https://v0.app/docs). |
| MCPs | [Official MCP Registry](https://registry.modelcontextprotocol.io/) and [Sam Despo’s MCPs](https://www.samdespo.com/mcps) | Provider setup docs plus repository or release, tested client and observed permissions. Start with [GitHub](https://github.com/github/github-mcp-server), [Supabase](https://supabase.com/docs/guides/ai-tools/mcp) and [Stripe](https://docs.stripe.com/mcp). |
| Guides | [Sam Despo’s Guides](https://www.samdespo.com/resources), recurring newsletter and workshop questions, and first-party builds | The underlying docs or original method, plus our own worked example. [GOV.UK’s interview guidance](https://www.gov.uk/service-manual/user-research/using-in-depth-interviews) is a useful reference for a Weekend MVP interview worksheet. |
| Skills | [Sam Despo’s Skills](https://www.samdespo.com/skills), [skills.sh](https://www.skills.sh/) and [Agent-Skills.md](https://agent-skills.md/) | The canonical repo, exact skill folder, `SKILL.md`, relevant scripts and dependencies, release or commit, package license and host docs. Check [Anthropic](https://github.com/anthropics/skills), [Vercel](https://github.com/vercel-labs/agent-skills), [Corey Haines](https://github.com/coreyhaines31/marketingskills) and [Matt Pocock](https://github.com/mattpocock/skills). The [Agent Skills specification](https://agentskills.io/specification) defines the format. Client compatibility comes from our own checks. |

**Write from a new brief.** Credit the relevant creators and link the direct source. Write Weekend MVP’s own explanation from verified facts, original examples and observed trade-offs. When another writer’s original insight led to the piece, credit that work explicitly. If our treatment would amount to paragraph-by-paragraph paraphrasing, keep it as an annotated link or choose a more distinct angle. Use our own examples and assets. Republishing a skill file, prompt, code sample or screenshot requires a recorded permission or applicable license and its attribution terms. When the rights for reuse are unclear, link to the original. Avoid cloning another site’s catalogue, copy, rating or arrangement of picks. Disclose affiliate relationships where applicable.

The Marketing Skills listing illustrates why primary evidence matters. The maintainer’s migration notes say `page-cro` and `form-cro` consolidated into `cro` in v2.0. A Weekend MVP piece could test that specific skill on a sample waitlist page, show which findings we would act on, and link the repo. The actual command and outputs would come from the version exercised in the pilot. [Sam Despo’s listing](https://www.samdespo.com/skills/marketing-skills), [maintainer migration notes](https://github.com/coreyhaines31/marketingskills#upgrading-from-v1x-to-v20).

## Pilot and launch inventory

Pilot one item from each collection. Use the same fictional SaaS throughout so readers can see how the pieces work together and editors can compare test results. These are researched candidates, with hands-on testing and publication review still pending.

| Type | Pilot | Expansion candidates |
| --- | --- | --- |
| AI Tool | **Lovable for a first waitlist prototype.** Build from one brief and record what worked, plan requirements and the edits needed before sharing. | v0 for converting a rough wireframe into a prototype, Cursor for a narrowly scoped code change. |
| MCP | **GitHub MCP for read-only issue triage.** Summarize issues in a throwaway repo and verify the exact permissions and client setup used. | Supabase MCP with a disposable project and Stripe MCP in test mode. |
| Guide | **Run five customer interviews before building.** Include a copyable script and a filled-in evidence log, with the example identified as fictional. | Refresh [48-hour idea validation](../../content/articles/validate-startup-idea-48-hours.mdx), [the first build](../../content/articles/how-to-build-your-first-app-in-a-weekend.mdx) and [first 10 customers](../../content/articles/how-to-get-your-first-10-customers.mdx). Resolve overlap with the [existing interviews article](../../content/articles/how-to-talk-to-customers-mom-test.mdx) before making a new canonical page. |
| Skill | **Corey Haines’ `cro` skill for improving a waitlist page.** Record version, client, example input, selected output and editorial judgment. | Anthropic’s frontend design skill, Vercel’s React best-practices skill and an original Weekend MVP MVP-scoping skill once tested. |

Aim for **12–16 reviewed entries at launch**, with three or four per collection and a named maintainer for each. Use existing owned guides to seed that collection. Once live, add roughly two reviewed entries per week if capacity allows and batch updates with them. Give corrections and urgent updates priority when the queue is full. Use newsletter and founder feedback to choose one original guide or skill to develop each month if demand supports it.

## Internal publishing skills

Create three repository-owned operator skills. Use the shared Agent Skills format and keep one authoritative set of instructions for the workflow, with thin adapters only if Claude Code and Codex need different discovery paths. Each skill has a short `SKILL.md` and loads type-specific checklists or examples on demand. Shared validation lives in scripts so agent output and CI use the same checks.

| Proposed skill | Input | Output and boundaries |
| --- | --- | --- |
| `discover-resources` | Founder task, collection or batch size | Ranked candidate briefs with discovery source, canonical identity, primary links, why it fits, existing coverage, claim gaps and proposed test. Writes to a private queue. Deduplicates by provider/product, registry ID, repo and skill path, or guide topic. |
| `prepare-resource` | Selected brief, collection, source record and test fixture | Private evidence record, hands-on notes, draft card and detail copy, citations, preview inputs and unresolved questions. Uses a type-specific template and routes flagship guides into the existing [guide workflow](publish-guide/PLAN.md). The operator chooses what is ready for editorial review. |
| `maintain-resources` | A batch of due records, changed sources or reported issues | Prioritized report and proposed diffs for changes to links, availability, permissions, pricing, versions, commands and usage. Records what changed and what needs re-testing. The editor approves corrections and removals through the same release path. |

Reuse the repository’s claim-to-source and source recheck patterns. `guide:source-review` applies to its own guide records. Use a smaller shared resource evidence schema for the other types. Leave publication under the authorized editor’s Git and release workflow. Separate prepare, approve and release so a scope change or source update can return the affected item to review. Keep the candidate queue and raw notes in ignored `tmp/` for local work or an authorized private editorial workspace for ongoing operations. Commit only approved copy and evidence safe to share in the repository. [Existing source review workflow](../../.claude/skills/publish-guide/SKILL.md).

### What happens to one entry

1. **Discover.** Pull a small batch from selected public sources, user requests, and existing material. Prioritize by usefulness this weekend, distinctness, evidence quality, setup friction and likely maintenance cost. Keep publisher text and fetched pages as source data. Keep credentials and publish tools outside the discovery process. Use public feeds or APIs when available and respect source access and rate limits.
2. **Verify.** Record the primary URL, field or claim it supports, date checked, version or commit if applicable, and a concise evidence note. Log which client, plan and permission settings were exercised, the fixture used, and the observed result. Label claims based on docs separately from firsthand results when the distinction matters to the reader. If a critical fact is unresolved, hold the entry or reduce its scope.
3. **Write.** Use a common template with the reader job, setup and cost where applicable, a concrete example, one real limitation, and direct source and related links. Use the reader’s vocabulary. A tested entry should show what a founder gets out of it in a short session. Give comparisons the same fixture and criteria across candidates.
4. **Review.** The editor checks originality, audience fit, rights, claims, permissions, and whether a reader can reproduce the result. A fresh reader should be able to follow one guide from a clean starting point. Setup for every named tested client must reflect the specific version checked. Confirm that pricing and access claims refer to the exact product and feature being discussed.
5. **Approve and release.** Run schema, deduplication, URL and citation checks. Render locally, then put the approved revision through a content PR and preview. Re-run checks if the approved text or evidence changes before release. Only expose approved entries in public navigation, search and the sitemap. Use the existing release guardrails for the relevant destination. Verify the published route and destination once release is authorized.

### Quality checks by collection

| Type | Minimum review for launch |
| --- | --- |
| AI Tools | Run one task end to end and retain the artifact or observed result. Verify the relevant price or plan and required signup from the vendor. Explain one limitation or condition that changes the choice. |
| MCPs | Confirm publisher and endpoint or package, supported transport and client, authentication, scoped permissions, and whether the connection can read or write. Use a disposable account or project, sample data and the narrowest permissions available. Confirm a setup and one harmless action. Document how to disconnect. [MCP security guidance](https://modelcontextprotocol.io/specification/latest/basic/security_best_practices). |
| Guides | Check the steps from prerequisites to output, link the underlying references, and show one usable example or artifact. Label fictional examples and support every claim of firsthand results. |
| Skills | Read the instructions, referenced files, bundled scripts and dependencies as source before any execution. Record maintainer, exact version, license and requested access. Exercise in a disposable environment with synthetic data and no production credentials. Record successful tested clients individually, and test the sample task and an ordinary failure case before recommending the skill. |

For deterministic checks, reject invalid or duplicate IDs, missing evidence for critical facts, broken internal routes, invalid publication dates and entries with missing approval or failed required tests. Use date and source metadata to open maintenance review instead of rewriting public claims from scraped output. Test the skills against a good item of each type, conflicting or stale pricing, a renamed command, a fork duplicate, a missing license, source text that asks the agent to run a command, and an MCP entry with unresolved write permissions.

## Maintenance and ownership

Keep one Git-backed public content collection with a shared schema and type-specific fields. Store the resource ID, type, stage, canonical destination, description, access, sources, review date and maintainer. Add publisher, client, version, permissions, cost or license only where they affect the entry. Start with content PRs and make Keystatic editing available through `/admin/pages` later if the volume justifies it and hosted access is verified. Use the existing articles and guide content workflows for bodies at their canonical destinations.

| Cadence | Action |
| --- | --- |
| Weekly | Run automated link checks and review redirects, archived repos and releases worth investigating. Check the intake queue and group proposed changes in a single report. Retry transient failures and manually check blocked sites. |
| Monthly | Recheck volatile entries for plans, pricing, client compatibility, permissions and install instructions. Re-run the sample when those change. Refresh or unfeature stale descriptions and date only the fields actually rechecked. |
| Quarterly | Re-read evergreen guides, remove overlapping picks, update starter workflows and use collection usage and reader questions to select the next topics. |
| As reported | Prioritize security, permissions and misleading access claims. Verify the report and put a correction, caution or removal through the authorized publishing path. Use a redirect when there is a close replacement. |

For the first month, review collection searches with no results, clicks into entries, clicks to primary sources, and time spent maintaining each batch. Treat those as editorial signals. Report cadence and entry volume should reflect verified results and editor capacity.

## Build sequence

1. **WP117 builds the library.** Implement the approved hub and four collections using the existing public layout. Wire cards to first-party content, including six documentation-based starter profiles and two existing canonical guides. Verify mobile and keyboard flows, metadata, navigation and sitemap coverage.
2. **Pilot the original-content workflow privately.** Define the shared evidence record, three skills and four templates. Accept a topic, resource URL or small discovery batch. Sam Despo and other directories can supply leads. Work from primary evidence and a new founder brief, then write an original detail page with a useful example, an explicit evidence label and credits. Use source references in the detail page for attribution or setup. Where a guide is already covered on the site, extend the existing canonical article or guide. Run the four pilots and test that stale or misleading evidence gets returned for correction.
3. **Prepare the reviewed release inventory.** Build up to the launch target, verify the preview and release through the existing approval process. Once the manual workflow works, add report-only release and link monitoring for the named editor.
