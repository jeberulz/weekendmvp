/**
 * WP112-S6 — Prepare the corrected v2 draft for the live Alternatives idea.
 *
 * Regenerates the draft from the approved review record's cluster using the
 * FIXED writer (WP112-S3 category best-match, WP112-S4 no reviewer language),
 * verifies the correction, and writes the corrected draft to
 * tmp/pain-engine-editorial/product-show-alternatives-place/v2-draft.json.
 *
 * PREPARATION ONLY — it does NOT modify the review record, does NOT
 * re-submit, does NOT approve, and does NOT publish. Applying the v2 needs
 * Sir Rulz's go-ahead (see docs/wp/wp112-progress.md S6 for the steps).
 *
 * Run: node scripts/pain-engine-regenerate-v2.ts
 */
import fs from "node:fs";
import path from "node:path";

import { writeDraft } from "../lib/pain-engine/writer.ts";

const SLUG = "product-show-alternatives-place";
const RECORD_PATH = path.join(process.cwd(), "engine", "pain", "review", `${SLUG}.json`);
const OUT_PATH = path.join(
  process.cwd(),
  "tmp",
  "pain-engine-editorial",
  SLUG,
  "v2-draft.json",
);

const LEAKED = [
  "What is NOT proven",
  "For the reviewer",
  "hypothesis to test",
  "dates as supplied by the sources",
  "No market sizing was found",
  "No competitor pricing was verified",
  "No real prices were found",
  "deliberate omission",
  "Before publish",
  "an assumption, not observed market data",
];

const record = JSON.parse(fs.readFileSync(RECORD_PATH, "utf8"));
const draft = writeDraft(record.cluster);

const checks: Array<[string, boolean]> = [
  ["category is saas (was health)", draft.manifestRow.category === "saas"],
  [
    "scores are 8/3/3/4",
    JSON.stringify(draft.manifestRow.scores) ===
      JSON.stringify({ opportunity: 8, pain: 3, timing: 3, builder_confidence: 4 }),
  ],
  ["no leaked reviewer phrases", LEAKED.every((p) => !draft.mdx.includes(p))],
  ["no Value ladder section (no prices)", !draft.mdx.includes("### Value ladder")],
  ["no What is NOT proven section", !draft.mdx.includes("### What is NOT proven")],
  ["canonical eight headings present", [
    "## The Problem",
    "## The Solution",
    "## Market Research",
    "## Competitive Landscape",
    "## Business Model",
    "## Recommended Tech Stack",
    "## AI Prompts to Build This",
    "## Sources",
  ].every((h) => draft.mdx.includes(h))],
  ["og accent is mint", (draft.manifestRow.og as { accent?: string }).accent === "mint"],
  ["gaps still recorded in the review record", draft.gaps.length >= 1],
  ["notProven still recorded in the review record", draft.notProven.length >= 1],
];

let failed = false;
for (const [label, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failed = true;
}
if (failed) {
  console.error("V2 draft did not pass all checks — NOT written.");
  process.exit(1);
}

fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
fs.writeFileSync(
  OUT_PATH,
  JSON.stringify(
    {
      slug: SLUG,
      preparedAt: new Date().toISOString(),
      preparedBy: "WP112-S6 (fixed writer)",
      note: "Prepared v2 draft for the live Alternatives idea. NOT submitted. See docs/wp/wp112-progress.md S6 for the apply steps.",
      previousCategory: record.draft.manifestRow.category,
      previousScores: record.draft.manifestRow.scores,
      draft,
    },
    null,
    2,
  ),
);
console.log(`\nWrote ${OUT_PATH}`);
console.log(`mdx chars: ${draft.mdx.length} (v1 was ${record.draft.mdx.length})`);
console.log(`word count: ${draft.mdx.split(/\s+/).filter(Boolean).length}`);
