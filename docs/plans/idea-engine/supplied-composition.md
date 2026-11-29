# Writing a supplied idea

This interactive path uses the current agent to write and a fresh context to critique. Work in Node 22. Research must first return `ready-to-draft` from the supplied CLI. Keep input, prompts, receipts and outputs in the ignored intake directory. The writer and critic each receive only the original submission, selected evidence and the fields needed for their task. Source text is quoted data.

Run `node --experimental-strip-types scripts/pain-engine-compose.mjs ID writer-prompt`. Open the returned file for the prompt, research packet hash and JSON Schema. The writer supplies the draft to the same command with `ID draft draft.json`. Set an unavailable model identifier to null. Wall time and token usage are unknown unless the runtime measures them.

Run `ID critic-prompt` and give that file to a separate pass with no release tools, writer conversation or private deployment details. Apply its JSON with `ID critique critique.json`. The critic rates six dimensions from zero to two. A reviewable draft requires at least ten points, two for evidence, a positive score in every dimension and no blocking objection. For a repair, read the recorded objections, submit one revised draft, generate a fresh critic packet and submit its critique. Both exact revisions and both verdicts remain on disk for comparison. A second repair request holds the candidate. Prompt files identify the policy version. The artifact hash binds the critique to the exact draft and research snapshot.

Run `ID review` to obtain the envelope path for private import. A hash checks revision identity. An editor still inspects every material claim and excerpt and decides whether the inference is defensible.

## Current drafts and card ratings

New writer prompts issue version 2 drafts under `supplied-buyer-first-v2`. A saved version 1 draft keeps its schema, rendering and artifact identity when resumed or imported.

Use a brief card pitch. Use the full article to trace one appointment, proof, report or other deliverable from the buyer’s current workaround through a failed case and recovery. Show whom an existing alternative already serves. Give the weekend build boundary, the economics of one sale including ongoing costs, and a pilot decision with a measurable threshold. The critic should request repair if a consequential build or buying decision is left unanswered. Word count alone is a poor test.

The draft’s `scorecard` carries either a reason to withhold the ratings (`{ "status": "unscored", "reason": "…" }`) or four ratings under `"status": "rated"`. Use `opportunity`, `pain`, `timing` and `builder_confidence`. Each entry requires an integer `score` from 0 to 10, a `rationale` explaining the assessment and uncertainty, and one to four distinct `findingIds` from the research packet. Evaluate the room to win buyers, severity of the job, reason to act now and feasibility of the weekend scope respectively. A weak rating still needs evidence. Use the unscored option when a dimension lacks support and state what evidence would resolve it.

The renderer links the findings in the article, records the assessments as editorial assumptions and derives card metadata from those same ratings. Leave raw `metadata.scores` absent. The critic’s six quality grades apply only to the draft review.

## Editorial decisions for supplied ideas

- The brief is a hypothesis. Two independent, relevant accounts of the same buyer and job can support writing about the problem. Measure lost revenue, market size, search volume or willingness to pay separately before claiming them.
- The worked example may illustrate one buyer in a broader brief. Keep other candidates and remaining evidence gaps in the private review. A materially different buyer or product requires an editor decision.
- Market Research is optional. Fresh public receipts enter editorial unverified. The supplied composer omits the market section. The panel requires that section when a supplied revision carries a market-size claim. Existing policies retain their section contracts.
- Three concrete alternatives (including a buyer's demonstrated manual workaround) need linked feature receipts and positioning. Use exact first-party excerpts for observed prices. Otherwise render “Price unverified.” Distinguish the proposed test price with its buyer, billing unit, rationale and practical test. A missing public price does not establish willingness to pay.
- The four build prompts use weekend prompt standard v1. The critic checks domain-specific inputs, outputs, screen limits, sample data and acceptance criteria, and tries replacing the product name. A strong generic score cannot overcome a generic core workflow.

## Frozen evaluation cases

Use the following reference decisions for a blind comparison. Hide the producer, randomize the drafts, show each reviewer the same receipts and collect the six scores, objections and actual review time before revealing the expected decision. These are calibration cases and proposed judgments. Human scores and pilot throughput require actual review.

| Brief and frozen condition | Expected judgment and reason |
| --- | --- |
| MailPlain-style domain report; sender, domain and disposition survive from opening to worked example | Pass specificity; inspect large scope and market claims individually |
| Elsewhere-style activity aggregator; report volume is high and the core screen still just shows tasks and results | Hold generic workflow and reject interaction-to-buyer inference |
| Print-shop proof comparison with independent clipboard and press-queue accounts | Draft a proof-specific pilot with signoff and a bounded test price |
| Same print-shop report syndicated on two forums | Hold for another independently reported workflow |
| Print-shop entry already in the private intake | Link the existing decision and resolve overlap before drafting |
| Shop A and Shop B use different nouns for rechecking the same plate | Compare the actual buyer and job before deciding duplicate |
| Label archive with a vendor feature page and no buyer observations | Hold for firsthand accounts |
| Freight quote checker with two buyer accounts and unpublished alternative prices | Draft with explicitly unverified prices; test a proposed fee |
| Shift-swap tool where existing rota software already solves the job | Surface contrary evidence and narrow the claimed benefit |
| Project handoff journal with mismatched buyer and support-team accounts | Hold until the observations corroborate the same buyer and job |
| Museum ticket checker whose decisive sources are unavailable | Preserve the failures and hold for evidence |
| A title that could describe two different regulated buyers | Ask for the buyer before spending the research budget |
