/**
 * Pain Engine — the writer.
 *
 * Produces a startup-idea draft in EXACTLY the house format the site
 * publishes, as studied from the published pages (see README.md "MDX spec"):
 *
 *   Frontmatter: slug + title only (see note below).
 *   Eight H2 sections, in order: The Problem, The Solution, Market Research,
 *   Competitive Landscape, Business Model, Recommended Tech Stack,
 *   AI Prompts to Build This, Sources.
 *   "**How it works:**" numbered list under The Solution.
 *   Linked source accounts and blockquotes.
 *
 * Why no `engine: true` frontmatter: that marker routes a page through the
 * OLD engine's sealed Source Critic artifact audit (`scripts/audit-idea-mdx.mjs`
 * deep bar), which requires an old-engine research record this engine never
 * produces. Pain Engine drafts carry `source: "pain-engine:{slug}"` in their
 * manifest row instead. The old
 * engine is untouched.
 *
 * EVIDENCE RULE (hard): every fact — every quote, price, stat, competitor —
 * comes from the cluster's findings. Market stats, competitor pricing and
 * search demand are OMITTED when the evidence does not contain them, and the
 * omission is listed in the draft's `gaps`. Pricing tiers, unit economics
 * and year-one math are labelled planning assumptions, exactly as published
 * engine pages label them ("an assumption, not observed market data").
 * The writer makes NO network or LLM calls: cost is $0 per draft.
 *
 * Ideabrowser-inspired additions (folded in 8 Nov 2026, structure only —
 * no copied text): a verdict scorecard (composite + four dials + a verdict
 * that can be PASS), an explicit "What is NOT proven" section on every
 * draft, a value ladder built ONLY from real prices found in the evidence,
 * "What it demands" (time to first revenue, capital, difficulty) plus the
 * named status-quo competitor and the biggest risk, and community-signal
 * counts by platform. All of these map onto the existing eight H2 sections
 * as H3 subsections — the house format is unchanged, and the scorecard /
 * verdict also live as fields on the draft and in the review record, where
 * the reasoning is visible to the reviewer.
 */
import {
  findingPriceObservations,
  mentionsWorkaroundSpend,
  namedStatusQuoCompetitor,
} from "./extract.ts";
import type {
  CommunitySignal,
  Demands,
  PainCluster,
  PainDraft,
  PainFinding,
  PricePoint,
} from "./types.ts";

const CATEGORY_KEYWORDS: Record<string, string[]> = {
  "developer-tools": ["github", "code", "developer", "api", "ci", "deploy", "prompt", "llm"],
  health: ["health", "fitness", "posture", "sleep", "patient", "clinic"],
  fintech: ["invoice", "payment", "billing", "tax", "accounting", "finance", "bank"],
  education: ["course", "learn", "student", "teacher", "tutor", "study"],
  "creator-tools": ["creator", "video", "thumbnail", "audience", "newsletter", "content"],
  marketplace: ["marketplace", "buyers", "sellers", "booking"],
  ecommerce: ["shop", "store", "checkout", "cart", "product page"],
  automation: ["automate", "workflow", "manual", "spreadsheet", "zapier"],
  // Software-tool words (app, software, platform, product) let a tool idea
  // score for saas on its own subject. "tool" and "team" are deliberately
  // NOT here: they appear in almost every cluster and would let saas
  // outscore a specific category (e.g. an invoicing idea is fintech, not
  // saas, even though the reports say "tool" and "team").
  saas: ["saas", "subscription", "workspace", "app", "software", "platform", "product"],
};

const CATEGORY_APPLICATION: Record<string, string> = {
  "developer-tools": "DeveloperApplication",
  health: "HealthApplication",
  fintech: "FinanceApplication",
  education: "EducationalApplication",
  productivity: "ProductivityApplication",
};

export function slugify(text: string): string {
  const slug = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return slug || "pain-engine-idea";
}

function categoryFor(cluster: PainCluster): string {
  // Whole-word match only: substring matching misfires ("ci" inside
  // "invoicing" would wrongly pick developer-tools). Categories are scored
  // by DISTINCT keyword matches and the best-scoring one wins, so a single
  // incidental word (e.g. "fitness" in an App Store review about the
  // My Fitness Pal app) cannot claim a whole cluster whose subject is a
  // software tool. Ties break by the CATEGORY_KEYWORDS order. Nothing
  // matches → the productivity default.
  const words = new Set(
    cluster.findings
      .map((f) => `${f.title} ${f.text}`.toLowerCase())
      .join(" ")
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter(Boolean),
  );
  let best = "productivity";
  let bestCount = 0;
  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    const count = new Set(keywords.filter((k) => words.has(k))).size;
    if (count > bestCount) {
      best = category;
      bestCount = count;
    }
  }
  return best;
}

function titleCase(words: string): string {
  return words
    .split(" ")
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ");
}

/** Product name proposed from the cluster label (a proposal, not a fact). */
export function productNameFor(cluster: PainCluster): string {
  const words = cluster.label.split(" ").filter(Boolean).slice(0, 2);
  return titleCase(words.join(" "));
}

export function ideaTitleFor(cluster: PainCluster): string {
  const best = [...cluster.findings].sort(
    (a, b) => b.agreementCount - a.agreementCount,
  )[0];
  const raw = best ? best.title : cluster.label;
  const cleaned = raw.replace(/\s+/g, " ").trim().slice(0, 100);
  return cleaned || titleCase(cluster.label);
}

function clampScore(n: number): number {
  return Math.max(1, Math.min(10, Math.round(n)));
}

function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

/**
 * Escape source-derived text for inline MDX prose. A `{` would open an
 * MDX expression and a `<` would open a JSX element, so both are escaped
 * — a source post containing `{ unfinished JSON` or `<div>` must render
 * as text, not break compilation. The original text stays verbatim in
 * the review record's evidence; only the MDX rendering is escaped.
 */
export function escapeMdxProse(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/\{/g, "\\{")
    .replace(/\}/g, "\\}")
    .replace(/</g, "\\<");
}

/**
 * Escape source-derived text used as a Markdown link label: `[` / `]`
 * would end the label early, and `{` / `<` are still MDX syntax inside
 * a label, so they are escaped too.
 */
export function escapeMdxLinkLabel(text: string): string {
  return escapeMdxProse(text).replace(/\[/g, "\\[").replace(/\]/g, "\\]");
}

/**
 * Escape a source URL used as a Markdown link destination: parens and
 * braces would end the destination early, so they are percent-encoded.
 */
export function escapeMdxLinkUrl(url: string): string {
  return url
    .replace(/\(/g, "%28")
    .replace(/\)/g, "%29")
    .replace(/\{/g, "%7B")
    .replace(/\}/g, "%7D")
    .replace(/ /g, "%20");
}

function evidenceLinks(findings: PainFinding[]): string[] {
  const seen = new Map<string, string>();
  for (const f of findings) {
    if (!seen.has(f.url)) seen.set(f.url, f.context);
  }
  return [...seen.entries()].map(
    ([url, context]) => `- [${escapeMdxLinkLabel(context)}](${escapeMdxLinkUrl(url)})`,
  );
}

/** Community-signal counts by platform: reports + agreement per source. */
function communitySignalsFor(findings: PainFinding[]): CommunitySignal[] {
  const bySource = new Map<string, CommunitySignal>();
  for (const f of findings) {
    const entry = bySource.get(f.source) ?? {
      source: f.source,
      reports: 0,
      totalAgreement: 0,
    };
    entry.reports += 1;
    entry.totalAgreement += f.agreementCount;
    bySource.set(f.source, entry);
  }
  return [...bySource.values()].sort((a, b) => b.reports - a.reports);
}

/**
 * What building this demands. Every value is a planning assumption,
 * labelled as such in the MDX — difficulty is the only evidence-derived
 * part (inverted from buildability: an easy weekend build is low demand).
 */
function demandsFor(cluster: PainCluster): Demands {
  const buildability = cluster.score.buildability;
  const difficultyScore = Math.max(1, Math.min(10, 11 - buildability));
  const difficulty =
    buildability >= 8 ? "Low" : buildability >= 5 ? "Moderate" : "High";
  return {
    timeToFirstRevenue:
      "2–4 weeks after launch (planning assumption): a weekend build, then a landing-page test with the people in the reports.",
    capital:
      "$0–$100 to start (planning assumption): no paid tools are required for version one.",
    difficulty: `${difficulty} — a single focused workflow, not a platform`,
    difficultyScore,
  };
}

/** The single biggest risk, picked deterministically from the evidence. */
function biggestRiskFor(cluster: PainCluster, hasSpend: boolean): string {
  if (!hasSpend) {
    return "Willingness to pay needs testing. Ask a prospective buyer to commit to a narrowly scoped paid pilot.";
  }
  if (cluster.findings.length === 1) {
    return "Thin evidence: a single report supports this draft. One more independent report would change the verdict more than any feature.";
  }
  if (cluster.sources.length === 1) {
    return "Single-source evidence: every report comes from one platform, so the pain may be narrower than it looks.";
  }
  return "Distribution needs testing. Trial a landing page in one of the source communities and measure qualified pilot requests.";
}

/**
 * The explicit "what is NOT proven" list every draft carries. Each item
 * names the missing proof and the test that would close it; nothing here
 * is asserted as fact about the market.
 */
function notProvenFor(
  cluster: PainCluster,
  prices: PricePoint[],
): string[] {
  const items = [
    "Paid-pilot evidence: confirm whether anyone has paid for this proposed workflow.",
    "Keyword volume and growth: the engine has no verified search measurements.",
    "Market size: the engine has no verified market estimate.",
    "Competitor pricing: check a current price list before making a comparison.",
  ];
  if (cluster.findings.length === 1) {
    items.push(
      "Breadth: a single report supports this draft — one more independent report would strengthen it more than any feature.",
    );
  }
  if (prices.length === 0) {
    items.push(
      "Value ladder: no real prices were found in the reports, so the pricing tiers in the Business Model section are proposals to test, not observed prices.",
    );
  }
  return items;
}

/**
 * Draft one idea from one winning cluster. Returns the MDX, the manifest
 * row, the evidence used, and the gaps the reviewer still needs to close.
 */
export function writeDraft(cluster: PainCluster): PainDraft {
  const productName = productNameFor(cluster);
  const title = ideaTitleFor(cluster);
  // Slug = product name + the rest of the label (the first two label words
  // already are the product name, so repeating them would double the slug).
  const slug = slugify(
    [productName, ...cluster.label.split(" ").slice(2)].join(" ").slice(0, 80),
  );
  const category = categoryFor(cluster);
  const findings = [...cluster.findings].sort(
    (a, b) => b.agreementCount - a.agreementCount,
  );
  const gaps: string[] = [];

  const quotable = findings.filter((f) => f.quote);
  if (quotable.length === 0) {
    gaps.push("No quotable problem quote in the evidence — add one from a source post before publish.");
  }
  gaps.push(
    "No market sizing in the evidence collected — the Market Research section says so plainly. Add a sourced stat before publish if one is wanted.",
  );
  gaps.push(
    "No competitor pricing verified from evidence — competitors are named only where a finding names them; pricing is not asserted.",
  );

  const problemQuote = quotable[0]?.quote ?? "";
  const sourceUrls = [...new Set(findings.map((f) => f.url))];

  // Ideabrowser-inspired evidence presentation (structure only).
  const scorecard = cluster.scorecard;
  const communitySignals = communitySignalsFor(findings);
  const prices: PricePoint[] = findings.flatMap((f) =>
    findingPriceObservations(f).map((item) => item.price),
  );
  const statusQuoCompetitor =
    findings.map((f) => namedStatusQuoCompetitor(`${f.title} ${f.text}`)).find(Boolean) ?? "";
  const spendMentions = findings.filter((f) =>
    mentionsWorkaroundSpend(`${f.title} ${f.text}`),
  ).length;
  const demands = demandsFor(cluster);
  const biggestRisk = biggestRiskFor(cluster, spendMentions > 0);
  const notProven = notProvenFor(cluster, prices);
  gaps.push(
    "No keyword volume or growth figures in the evidence — search demand is not quantified. Add a sourced keyword trend before publish if one is wanted.",
  );
  gaps.push(
    "Paid demand for this proposal has not been verified. Validate with a narrow paid pilot.",
  );
  if (prices.length === 0) {
    gaps.push(
      "No real prices found in the evidence — the value ladder cannot be built from observed prices; the tiers are proposals to test.",
    );
  }
  if (!statusQuoCompetitor) {
    gaps.push(
      "No status-quo competitor named in the evidence — name the closest product and its published pricing before publish if the section is wanted.",
    );
  }

  // Only report dates actually supplied by the sources.
  const dated = findings
    .map((f) => f.date)
    .filter((d) => d && !Number.isNaN(Date.parse(d)))
    .sort();
  const dateRange =
    dated.length > 0
      ? dated.length === 1
        ? `One dated report is from ${dated[0]}.`
        : `The dated reports span ${dated[0]} to ${dated[dated.length - 1]}.`
      : "The reports carry no usable dates, so no recency claim is made.";

  const reportCount = `${findings.length} report${findings.length === 1 ? "" : "s"}`;
  const platformCount = `${cluster.sources.length} platform${cluster.sources.length === 1 ? "" : "s"}`;
  const problemParagraphs = findings
    .map((f) => `[${escapeMdxLinkLabel(f.context)}](${escapeMdxLinkUrl(f.url)}) — ${escapeMdxProse(f.text)}`)
    .join("\n\n");

  const blockquotes = quotable
    .slice(0, 3)
    .map((f) => `> "${escapeMdxProse(f.quote)}"\n>\n> — [${escapeMdxLinkLabel(f.context)}](${escapeMdxLinkUrl(f.url)})`)
    .join("\n\n");

  const mdx = [
    "---",
    `slug: "${slug}"`,
    `title: "${title.replace(/\\/g, "\\\\").replace(/"/g, "")}"`,
    "---",
    "",
    "## The Problem",
    "",
    `This idea draws on ${reportCount} from ${platformCount} (${cluster.sources.join(", ")}).`,
    "",
    problemParagraphs,
    "",
    blockquotes,
    "",
    "## The Solution",
    "",
    `The proposal for ${productName} is to help a user complete one task related to “${escapeMdxProse(cluster.label)}”. Start with a sample supplied by a prospective user and agree what a successful result looks like.`,
    "",
    "**How it works:**",
    "",
    `1. **Capture the task** — ${productName} would take the task exactly as the person already does it: the same input, the same context, no re-typing into a new system. The builder would meet the user where the pain happens, not where a dashboard would be convenient.`,
    `2. **Do the manual step** — The product would perform the selected step, deterministically where possible and with a clear audit trail where judgement is involved. The user would see what was done, not just a success message.`,
    `3. **Show the result** — The output would be presented in the form the user already expects, ready to use or to forward, with the source material attached so it can be checked in seconds.`,
    `4. **Learn the edge cases** — Each use would record where the automation was uncertain, so the builder can see which variations matter and which never occur. That record is the roadmap for version two.`,
    "",
    "## Market Research",
    "",
    "Ask a prospective buyer to demonstrate the task, show what they use today and estimate how often it comes up. A paid pilot would test whether a solution is worth their budget.",
    "",
    "The following interaction counts use each platform’s own metrics, which may include comments or reactions. These counts do not measure distinct buyers.",
    "",
    "**Market signals**",
    "",
    // No links here on purpose: the Sources section is the canonical link
    // list, and repeating the same four URLs in both lists trips the repo's
    // near-duplicate-paragraph audit (word-set Jaccard ≥ 0.82).
    ...findings.map(
      (f) => `- Recorded interactions: ${f.agreementCount} — ${escapeMdxProse(f.context)}.`,
    ),
    "",
    "### Scorecard",
    "",
    `Verdict: **${scorecard.verdict}** — composite ${scorecard.composite}/10. ` +
      `Opportunity ${scorecard.opportunity}/10 (${scorecard.labels.opportunity}), ` +
      `Problem ${scorecard.problem}/10 (${scorecard.labels.problem}), ` +
      `Feasibility ${scorecard.feasibility}/10 (${scorecard.labels.feasibility}), ` +
      `Why Now ${scorecard.whyNow}/10 (${scorecard.labels.whyNow}). ${scorecard.rationale}`,
    "",
    dateRange,
    "",
    "## Competitive Landscape",
    "",
    statusQuoCompetitor
      ? `A source mentions ${escapeMdxProse(statusQuoCompetitor)}. Ask users to compare a recent task in that tool with the proposed workflow.`
      : "Ask a prospective user to walk through their current alternative. Record the tools, time and cost involved before comparing the proposed product.",
    "",
    "**Your Opportunity**",
    "",
    `Position ${productName} as the fastest way to stop doing this task by hand: a focused tool that lives where the work already happens, explains what it did, and charges for the time it saves. Lead with the manual step, fast setup, and a result that can be checked in seconds.`,
    "",
    "## Business Model",
    "",
    `Proposed ${productName} pricing to test with early buyers:`,
    "",
    "- **Starter** (Free) — 1 workspace, the core workflow, limited history",
    "- **Solo** ($19/month) — 1 workspace, unlimited runs, longer history, priority support",
    "- **Team** ($49/month) — 5 workspaces, shared review, longer history",
    "",
    ...(prices.length > 0
      ? [
          "### Value ladder",
          "",
          "Real prices found in the evidence — use them to anchor the tiers above:",
          "",
          ...prices.map(
            (p) =>
              `- **${p.amount} ${p.cadence}** — as written in [${escapeMdxLinkLabel(p.context)}](${escapeMdxLinkUrl(p.url)})`,
          ),
          "",
        ]
      : []),
    "### What it demands",
    "",
    "What building this asks of the founder, before the first line of code is a commitment:",
    "",
    `- **Time to first revenue:** ${demands.timeToFirstRevenue}`,
    `- **Capital to start:** ${demands.capital}`,
    `- **Difficulty:** ${demands.difficulty} (${demands.difficultyScore}/10)`,
    `- **Status quo to beat:** ${statusQuoCompetitor ? `${escapeMdxProse(statusQuoCompetitor)} — mentioned in a source report.` : "Ask users which alternative they use today."}`,
    `- **Biggest risk:** ${biggestRisk}`,
    "",
    "**Unit Economics**",
    "",
    "Planning estimates to verify, not measured results:",
    "",
    "- **80% or better** — Target gross margin",
    "- **$5 maximum per paid workspace** — Model and storage budget",
    "- **30 minutes per active account** — Monthly support target",
    "- **1 completed workflow** — Trial activation target",
    "",
    "**Year-One Math**",
    "",
    `${productName}'s funnel, seat count and close rate below are planning assumptions, not measured results; the totals are plain arithmetic on them.`,
    "",
    "- **12,000** — Search content visitors",
    "- **1,800** — Template installs",
    "- **360** — Trial workspaces",
    "- **90** — Self serve paid accounts",
    "- **90 × $19/mo = $20,520 ARR** — Solo accounts paying by month 12",
    "- **45 × $19/mo = $10,260 ARR** — downside if the close rate halves (half of 90 accounts)",
    "",
    "**Channels**",
    "",
    "Channels to test (proposals, not measured results):",
    "",
    "- Search-led guides for the task this product removes",
    "- Templates and reusable workflows in the communities where the pain was reported",
    "- Launch partnerships with the communities in the evidence",
    "- Short demos in newsletters and podcasts for the audience in the reports",
    "",
    "## Recommended Tech Stack",
    "",
    `A suggested stack for ${productName} (a recommendation, not research):`,
    "",
    "Use Next.js for the control plane and review interface, with Postgres storing workspaces, tasks, run metadata, and reviewer decisions. " +
      "A separate worker service should execute provider calls from a durable queue, enforce concurrency limits, redact secrets, and record immutable artifacts in object storage. " +
      "Encrypt provider credentials, isolate workspace execution, support webhook replay, and make every run auditable. " +
      "OpenTelemetry can expose worker latency and failure causes without turning the product into a customer-facing tracing suite.",
    "",
    `- **Next.js + TypeScript** — screens for Capture the task, Do the manual step, Show the result, Learn the edge cases`,
    "- **Postgres (Supabase or Neon)** — workspaces, tasks, runs, results",
    "- **Auth (Clerk or Supabase Auth)** — workspace seats and roles",
    "- **Stripe Billing** — Starter at Free; Solo at $19/month; Team at $49/month",
    "- **Vercel** — previews and production",
    "",
    "## AI Prompts to Build This",
    "",
    `Copy these ${productName} build prompts into Claude, Cursor, or your AI coding tool.`,
    "",
    "**1. Project Setup**",
    "",
    "```text",
    `Create a Next.js App Router (TypeScript, Tailwind) app named ${productName} for the people in the evidence: the task they keep doing by hand, and the result they need.`,
    "Postgres tables with constraints:",
    "- workspaces(id uuid pk, name text, plan text check plan in ('starter','solo','team'), created_at timestamptz)",
    "- members(id, workspace_id fk, user_id, role text check role in ('owner','admin','member'))",
    "- tasks(id, workspace_id fk, input jsonb, status: queued, running, done, failed, created_at)",
    "- runs(id, workspace_id fk, task_id fk, status: queued, running, passed, failed, started_at, completed_at)",
    "- results(id, workspace_id fk, run_id fk, output jsonb, verdict: pass, warning, fail, explanation, created_at)",
    "- usage_events(id, workspace_id fk, tokens int, usd_micros bigint)",
    "Stripe catalog must match the pricing tiers exactly: Starter at Free; Solo at $19/month; Team at $49/month. Webhook enforces plan limits and seat caps; meter usage_events before starting another run.",
    "Env: DATABASE_URL, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, NEXT_PUBLIC_APP_URL.",
    "Non-goals: Don't build a broad platform, enterprise governance, or a marketplace before the single workflow proves habitual use.",
    "```",
    "",
    "**2. Core Feature**",
    "",
    "```text",
    `Build ${productName}'s core workflow as one screen per step, in this order:`,
    "- Capture the task: take the input exactly as the user already has it.",
    "- Do the manual step: perform the repetitive step and show what was done.",
    "- Show the result: present the output ready to use, with the source attached.",
    "- Learn the edge cases: record where the automation was uncertain.",
    "Persist state between screens so a user can leave and resume. Acceptance: on sample data, a new workspace goes Capture → Do → Show → Learn without leaving the app, and every generated item links back to its source.",
    "```",
    "",
    "**3. Landing Page**",
    "",
    "```text",
    `One-pager for ${productName}. Hero line: ${title}.`,
    `Sections: the problem for the people in the evidence; how ${productName} works (Capture the task, Do the manual step, Show the result, Learn the edge cases); pricing (Starter at Free; Solo at $19/month; Team at $49/month); a single CTA into the first workflow step.`,
    "```",
    "",
    "**4. Branding Package**",
    "",
    "```text",
    `Brand ${productName} for the people in the evidence. Use a calm, practical aesthetic built around the task itself rather than futuristic AI imagery. Favor deep ink, warm white, restrained green for completed work, and amber for review states. Typography should feel compact and direct without becoming terminal cosplay. The voice is direct and reassuring: explain what changed, why it matters, and what action unblocks the next step. Avoid enterprise jargon and exaggerated claims.`,
    `Deliverables: wordmark and a small mark, hex palette with one accent, type pairing, logo clearspace rules, a short set of CTA lines, a pricing-page headline and onboarding email subject lines. Always call the product ${productName}, never a generic AI platform.`,
    "```",
    "",
    "## Sources",
    "",
    ...evidenceLinks(findings),
    "",
    "### Community signals",
    "",
    "Where the pain was voiced, by platform — counts are reports found by this engine's listeners, not audience sizes:",
    "",
    ...communitySignals.map(
      (s) => `- ${s.source}: ${s.reports} report${s.reports === 1 ? "" : "s"}, ${s.totalAgreement} recorded interactions.`,
    ),
    "",
  ].join("\n");

  const wordCount = countWords(mdx);
  // Manifest scores mirror the scorecard dials: timing is the Why Now dial
  // (recency of the reports), not frequency — that is what "timing" means.
  const scores = {
    opportunity: clampScore(scorecard.opportunity),
    pain: clampScore(scorecard.problem),
    timing: clampScore(scorecard.whyNow),
    builder_confidence: clampScore(scorecard.feasibility),
  };

  const manifestRow: Record<string, unknown> = {
    slug,
    title,
    category,
    description: `${title} — ${productName}, a weekend-buildable tool for the people reporting this pain.`,
    buildTime: "10",
    revenueGoal: "5k-month",
    applicationCategory: CATEGORY_APPLICATION[category] ?? "BusinessApplication",
    tools: ["claude", "cursor", "v0"],
    audiences: ["solo-founders", "weekend-builders"],
    source: `pain-engine:${slug}`,
    scores,
    og: {
      subject: `${productName}: a focused tool that removes one manual task, shown in use, no people, no legible text`,
      accent: "mint",
      status: "draft",
    },
    researchLevel: "standard",
    provenance: {
      researchCalls: ["pain-engine:listen", "pain-engine:cluster", "pain-engine:write"],
      citations: sourceUrls.length,
      wordCount,
      auditPassed: false,
      publishNotes: "pain-engine draft; awaiting single human approval",
      researchMode: "pain-engine",
    },
  };
  if (problemQuote) {
    manifestRow.highlights = { problemQuote };
  }

  return {
    slug,
    title,
    productName,
    category,
    mdx,
    manifestRow,
    evidence: findings,
    gaps,
    scorecard,
    communitySignals,
    prices,
    statusQuoCompetitor,
    biggestRisk,
    notProven,
    demands,
    costUsd: 0,
  };
}
