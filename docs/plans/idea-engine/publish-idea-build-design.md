# Build plan for the WeekendMVP publish-idea skill

**Design baseline:** 29 November 2026, main at `9e38a391`. PR #383 has landed. This is a proposed implementation sequence. The production release switch and the owner's spreadsheet are outside this planning task.

## 1. Product decision and first proof

A nontechnical editor should be able to supply an idea, inspect a defensible WeekendMVP article and publish the exact revision they reviewed. For the first test the owner will provide one idea in chat. After that test, the editorial panel must run the same workflow independently of chat. An editor can type a single paragraph or import ideas from Excel, CSV or PDF, including a backlog of over 100 ideas. A well-supported problem can advance with a clearly labelled pricing hypothesis when willingness to pay is unproven. These are owner decisions.

Start with the LLM already running the skill. The model interprets the brief, synthesizes source-backed copy and critiques it. WeekendMVP code collects evidence, validates structured output, tracks progress and controls release. This uses the existing agent session and public evidence sources. Agent usage, compute and hosting still have a cost. The first test requires no new research subscription, model API key or external image purchase. An unattended panel worker needs its own authorized inference runtime. Choose it after measuring the interactive pilot.

**First acceptance scenario:** the owner types “Develop [idea] for WeekendMVP.” The agent returns a private editorial link and a short account of what the research supports, what is assumed and what remains unresolved. Where evidence is insufficient it returns a specific hold reason instead. The owner opens the panel once, inspects receipts and the actual reader preview, edits if necessary, and approves the exact revision. A staging release produces a verified reader URL. Engineering owns credentials, deployment pins, import setup and recovery. Production publication requires a separate owner decision.

## 2. Starting point and boundaries

| Reuse | Change |
| --- | --- |
| Repository skill at `.claude/skills/publish-idea/SKILL.md` and the Codex entry pointing to it | Add supplied-idea, resume, revise and batch intents. Make chat completion mean a persisted outcome and give the editor its link. |
| Public-source adapters, cache, extraction, ranking and provenance under `lib/pain-engine/` | Retain broad discovery for “find ideas”. Add targeted evidence collection for a supplied brief, isolated from discovery ranking. |
| Private validation in `lib/editorial/engine/validated-pain-engine-artifact.ts` and `convex/editorial/ingest.ts` | Add a versioned candidate envelope for unverified research intake, with server-derived identity and bounded inputs. Preserve the existing approved-record import contract during migration. |
| Existing revisions, evidence, approval, audit, release worker, reader probes, image fallback and safe editorial Markdown rendering | Move the human decision into one panel session. Expose research gaps, source status, revision freshness and real release status. Eliminate the local JSON approval prerequisite for the new private intake only. |
| Existing prompt standard, tagging contracts, legacy research records and the two benchmark articles | Apply compatible gates to editorial Markdown. Keep legacy paid-provider records reproducible. Any policy change gets a new version and regression coverage. |

Reference cases: **MailPlain** is the specificity benchmark. Its buyer, domain-level workflow, competitors and data model agree. Its provenance shows an earlier owned engine using paid providers. Its broad market figures and large MVP scope are weaknesses. **Elsewhere** is the negative benchmark. Four reports, two platforms and thousands of interactions produced generic screens and unclear buyer value. Treat these as editorial calibration examples. They do not establish a population-wide quality baseline.

## 3. Operator journey

1. **Submit.** Save the original wording, supplied links and any audience notes. A title alone is valid input. Ask one clarifying question only when competing interpretations would send research toward materially different buyers or jobs. Otherwise record the working interpretation and continue.
2. **Check for overlap.** Compare buyer, job, workflow and proposed mechanism against public ideas, private candidates and queued inputs. An existing article with a new angle can become a proposed revision. Surface uncertain matches for review. Preserve the submitted wording and the match reason.
3. **Research.** Generate a bounded plan. Collect first-person accounts of the task, sources describing existing alternatives, first-party pricing when available, and evidence that challenges the premise. Save receipts and source failures. The submitted idea is a hypothesis and cannot count as independent corroboration.
4. **Make an editorial decision about the evidence.** Outcomes are ready to write, needs evidence, possible duplicate or needs clarification. Explain each outcome in plain English. If the evidence supports a different buyer or product, propose the alternative and wait for the editor before changing the brief materially.
5. **Write and critique.** Produce the article, metadata and four build prompts from the accepted brief and receipts. Run deterministic checks and a separate LLM critique. Allow one targeted repair pass by default, then return persistent issues to the editor. A failed attempt retains the last good artifact.
6. **Review in one place.** Present a reader preview, the strongest contrary evidence, proposed pricing, flagged claims and linked excerpts. Let the editor edit, request evidence, reject, approve for release or schedule the reviewed revision. Required claim verification and revision approval happen within that one visit.
7. **Confirm publication.** Release through the existing worker. Display the canonical URL after its public artifact check succeeds. If the release outcome is uncertain, show “Checking publication” and reconcile the saved release ID. Recovery should never require the editor to rerun research or create another idea.

## 4. Research and LLM design

| Stage | Model task and output | Enforced by code |
| --- | --- | --- |
| Brief | Extract a buyer, triggering event, current workaround, input, action, output, proposed benefit and questions that could disprove the idea. Mark unknowns. | Retain the unmodified user input. Version the brief and reject output that silently replaces it. |
| Research plan | Produce source-specific search phrases for the problem, existing solutions and contrary evidence. Include the industry language a buyer would use before they know a solution exists. | Run only configured public adapters. Bound queries, pages, bytes and elapsed time per run. No ambient private GitHub credentials or closed Reddit collection. Record skipped, unavailable, fetched and empty results separately. |
| Evidence synthesis | Select relevant observations. Explain buyer fit, contradictory evidence, independence, and the distinction between reported pain, spending on a workaround and demand for the proposed product. | Give each source document and each finding a stable ID. Preserve exact excerpts, context, retrieval date and URL. Count a cross-post once. An interaction count carries its platform meaning and cannot be converted into customers. |
| Article composition | Write for a weekend builder. Use concrete examples, evidence-backed comparisons and a feasible experiment. Return structured sections, claim references, prompt blocks and metadata. | Render approved fields into safe Markdown. Keep quotes and links immutable. Check material claims against receipt IDs, exact amounts, currency and cadence. Represent missing measurements explicitly in the private packet. |
| Critique | Use a fresh model pass over the original brief, receipts and draft. For each objection return a location, severity, reason, evidence ID where applicable and a proposed change. Examine buyer fit, alternative explanations, scope, numbers and generic prompts. | The critic has no publication tools. Persist findings, repair diff and unresolved objections. A deterministic check can block promotion regardless of the model's verdict. An editor decides whether contextual evidence genuinely supports a claim. |

For the interactive version, the CLI emits a versioned research packet that the current chat agent reads. The agent returns schema-validated artifacts through a local command or private tool. Record the prompt version and available model identifier; never invent missing usage measurements. Give source text to the model as quoted data. Fetch through the collector, restrict redirects and payload sizes, and strip active content. Never pass deployment credentials, internal notes or the whole import file into a writing prompt.

**Proposed pilot evidence policy:** seek two independent, relevant observations supporting the same buyer/job, ideally including a firsthand account with a concrete workaround. A single credible anecdote can justify further investigation. A vendor listing can establish a product feature or listed price. It cannot independently establish customer pain. Preserve contradictory findings and the strength of the inference. If a required evidence category cannot be satisfied, return a hold reason or reduce the claim. Decide exceptions explicitly in the editorial policy before rollout.

**Pricing policy:** write “Proposed test price” with buyer, billing unit, rationale and a test the founder can run. Keep observed competitor prices in a separate field with a dated first-party receipt. “No public price” is valid when verified. Do not manufacture search volume, CAC, TAM or willingness to pay. If citing category-wide metrics, explain the population measured and its relevance to the buyer.

## 5. Definition of a publishable article

| Reader question | Editorial acceptance test |
| --- | --- |
| Who experiences the problem? | The opening names one buyer and one triggering event, shows the current workflow and explains the consequence. The public preview reads naturally without model scores or reviewer instructions. |
| What would I actually build? | A worked example follows one concrete input through the product to a useful output. The MVP has a narrow success condition, identifiable screens and explicit exclusions. |
| What evidence supports it? | Every material factual claim points to a retrievable receipt. Label synthesis, product proposals and assumptions. Surface counterevidence privately and reflect material uncertainty in the copy. |
| What do buyers use now? | Compare meaningful alternatives or existing workarounds on the job the buyer needs done. Preserve the repository's competitor and pricing requirements wherever the recorded policy requires them. A missing competitor price never becomes zero. |
| How could the business work? | Tie a proposed price to a buyer and billing unit. Explain a low-cost test. Show arithmetic transparently if illustrating a revenue scenario. |
| Can a weekend builder execute it? | Four prompts in order: Project Setup, Core Feature, Landing Page, Branding Package. Follow `ideas/SECTIONS.md`: one login, a small service budget, bounded screens, explicit non-goals and checkable completion criteria. Use domain-specific tables, inputs, outputs and sample data. Keep billing out of the setup prompt. |
| Is the reader page coherent? | Check title, description, category, scores, teaser, headings, section anchors, mobile prompt blocks, copy buttons, source links, card and image fallback in the actual route. Public preview and signed-in body must come from the same approved revision. |

**Generic-copy test:** replace the product name in the solution and core prompt. If both still fit an unrelated product with no meaningful changes, send the draft back. A MailPlain-quality brief yields nouns such as domain, sender and report. A workflow built entirely from “task”, “run” and “result” needs more definition.

**Contract reconciliation is an early engineering task.** The historical MDX guide allows buyer-first omission of Market Research when verified market stats are absent, while the Pain Engine has emitted eight fixed headings. The new editorial policy must define the optional section and update preview, section checks and parser fixtures together. Use the existing prompt standard against generated editorial content. Keep the legacy renderer and historical records readable.

## 6. Data, state and failure recovery

Use the existing editorial idea, revision, evidence and release records as the authority for review and public state. Introduce only the missing intake and run records. Proposed logical entities:

- **Input:** original text, optional links, origin (chat, panel text, XLSX, CSV, PDF or discovery), submitting editor, stable intake ID and duplicate fingerprint.
- **Research run:** input revision, policy and prompt versions, stage, per-source outcome, attempt count, lease/expiry, timestamps, resource use and recoverable error. Store the last completed artifact for resume.
- **Evidence packet:** source documents, distinct findings, excerpts, independence groups, claim mappings, contraindications and gaps. Keep private research separate from the public citations selected by the editor.
- **Draft packet:** product brief, structured sections, prompts, assumptions, metadata, critique and artifact hash. Persist links to the resulting editorial idea/revision and the import receipt, including conflict outcomes.
- **Batch:** import fingerprint, format, candidate IDs, source locations (sheet and row, CSV record, or PDF page and excerpt), per-item status and counts. Each item can link to a previously imported input.

Private workflow: received → researching → needs evidence / duplicate / ready to draft → drafting → private review. The existing editorial system then owns approval, scheduled release, published, withdrawn and revisions. Edits to material content or evidence invalidate prior verification as appropriate and require approval of the revised artifact. Separate “research complete”, “candidate created” and “publicly verified” in every status view.

Use transactional identity checks at enqueue, import and release. A retry after server commit must retrieve the same candidate and revision. Concurrent editors see a revision conflict with a recoverable diff. Keep terminal decisions, enforce per-editor authorization on the server, and log who approved which hash. An expired worker lease can resume only unfinished stages. A source outage must be visible, and an outage covering the decisive evidence holds the candidate. Bound retries; give the editor plain-language recovery actions.

## 7. Run the skill directly from Editorial

The panel is an entry point for both starting work and reviewing it. Give the editor two actions in the Idea Inbox.

- **Write an idea.** Type or paste a paragraph and choose **Research idea**. Save the original text and enqueue a private run immediately. A single idea needs no file, column mapping or batch confirmation.
- **Import ideas.** Upload an Excel workbook, CSV or PDF. Present the extracted ideas with their original locations so the editor can correct the text, split or merge entries, resolve duplicates and choose which ideas to research.

| Format | Intake behavior |
| --- | --- |
| XLSX | Select a sheet and map its idea column. Preview optional audience, problem, notes and URL columns. Handle blank rows and preserve sheet and row references. |
| CSV | Preview headers and map columns. Respect quoted commas, embedded newlines and empty fields so paragraphs stay together. Keep the original record number. |
| PDF | Extract ideas from selectable text or use an approved OCR path for scanned pages. Preserve page references and show the source passage alongside each proposed idea. Flag uncertain boundaries or illegible text for correction. An unreadable page must appear in the preview with a way to paste its text. |

All four inputs create the same versioned brief and use the same research, writing, critique and review contracts. An authenticated panel action enqueues the run on a server-side worker. Return its status link immediately. Closing the panel or ending a chat session must have no effect on the job. When the editor returns, show the draft, a specific evidence hold or a recoverable failure. The editor approves each revision separately.

Re-importing the same file must preserve earlier decisions and avoid duplicate jobs. Compare normalized briefs across formats too: the same idea may appear first as a paragraph and later in a PDF. Treat an uncertain match as a review item. A malformed entry must leave the others available. The owner can import 100+ ideas, select five, pause queued work and retry a single failed item. Display ready-to-review and verified-published counts separately.

## 8. Build sequence and release gates

Use the program/migration lane. Freeze accepted scope in the program manifest before implementation; reserve actual WP numbers from the project registry when work begins. The slices below are dependency ordered.

| Slice | Main implementation surface | Exit evidence |
| --- | --- | --- |
| A. Contracts and benchmarks | Skill, editorial policy, type/schema definitions and anonymized fixtures. Gather representative supplied briefs and blind reference judgments. | MailPlain strengths, Elsewhere failures, missing price evidence, duplicates and conflicting reports are represented in repeatable evaluations. Define pass/hold examples before prompt tuning. |
| B. Chat intake and targeted collection | Skill dispatch, runner, public adapters and private resume storage. Add a typed supplied-brief command beside broad discovery. | A fresh arbitrary brief researches its own buyer/job. An irrelevant popular result is excluded; a sparse brief returns a specific hold. Retry retains receipts and original wording. |
| C. LLM writer and critic | Prompt templates, packet validator, structured composition and safe renderer integration. Preserve deterministic discovery and offline fixtures. | Produce one product-specific article and four executable prompts from a real supplied brief. Forged references, altered amounts and generic build prompts fail evaluation. |
| D. Private submission and one review session | Versioned private intake and existing editorial Evidence, Quality, Preview and Review surfaces. Replace the local approval prerequisite on the new route. | Signed-in editor receives a candidate link, can inspect evidence, edit, approve or reject. Crash after import and a slug conflict recover the original receipt. Legacy approved-record imports still pass. |
| E. Reader and release readiness | Existing release UI, reader health, deployment pin and worker. Fix simulated/managed labels across publish, rollback and withdrawal. | Staging probes verify exact artifact, preview, listing, detail, sitemap and image fallback. Stale pin blocks release; rollback restores prior revision. Owner completes the journey without code. **First usable release boundary.** |
| F1. Standalone panel execution | Paragraph composer, authenticated enqueue, background inference worker, private job status and resume UI. Share the pilot's prompts and validators. | With chat closed, type one paragraph, start research, close the panel and return to the candidate or evidence hold. Review and release through the existing workspace. |
| F2. Multi-format imports | XLSX, CSV and PDF adapters, editable extraction preview, dedupe and selected batch runs through F1. | Exercise a 100+ row workbook, multiline CSV, multi-idea PDF and a scanned or unreadable page. Repeat an import across formats and verify that only selected, distinct ideas start work. |
| G. Recurring operation | Headless inference adapter on an owner-approved runtime, scheduler, run health and volume controls. | Two shadow weeks meet editorial and operating targets; pause/restore drill passes. Enable recurring private preparation only after owner acceptance. |

Provision an authorized inference runtime before shipping F1. Benchmark it against the chat pilot on the same receipts. F2 reuses that worker for selected batches; G adds recurring triggers. A chat session is optional after the pilot.

## 9. Evaluation and launch decision

Start with a proposed twelve-brief benchmark across buyers, with obvious duplicates, thin evidence, known alternatives, unpublished prices, contradictory reports and one idea outside supported source coverage. Use frozen source snapshots for repeatability and separate live trials for real coverage. Include both public comparison pages for calibration. Compare LLM-assisted and deterministic output from identical receipts, blind to producer. Record reason codes and actual editor minutes.

Score each article 0–2 on buyer specificity, evidence fit, differentiation, commercial reasoning, feasibility and prompt usefulness. Proposed pass: at least 10/12, with full marks for evidence fit and no zero in any dimension. A fabricated quote, figure or link, a materially unsupported factual claim, an unlabelled pricing assumption or a generic core workflow blocks publication regardless of total. An appropriate hold on a thin brief counts as a correct research decision; it does not count toward publishable yield.

For the first proof, demonstrate one ready candidate **and** one justified hold, plus a verified staged release and rollback. Run repository typecheck, lint, tests, build and server-trace checks alongside targeted collector, provenance, ingest, auth, concurrency and reader tests. Exercise logged-out and signed-in views on desktop and mobile. A fixture pass establishes software behavior; launch evidence also needs a live supplied brief and the owner's review.

For scale, track distinct candidates accepted per week, acceptance/hold reasons, factual corrections per draft, editor minutes per approved article, source failures, paid-provider calls, elapsed time and verified releases. Proposed shadow target is ten distinct editor-acceptable ideas per week for two weeks with zero fabricated evidence, duplicate releases or required paid research calls. Establish the review-time budget with the owner after the first five reviews. Falling short should reduce throughput and reveal why.

## 10. First implementation handoff

Build A–E around the **next idea the owner supplies in chat**. First demonstrate the research packet and an evidence decision on that topic. Then produce the draft, critique, private link and staged reader proof. This keeps the supplied idea as the acceptance case throughout delivery. Choose the panel runtime before F1, use sample files to validate import behavior in F2, and decide cadence and production cutover at their respective gates. The pilot can begin without those decisions.
