import { createHash } from "node:crypto";
import { z } from "zod";
import { RATING_DIMENSIONS as ratingLabels } from "../ideas/rating-context.ts";
import {
  canonicalJson,
  type Canonicalizable,
} from "../editorial/domain/hash.ts";
import {
  editorialMetadataSchema,
  scoresSchema,
} from "../editorial/contracts/metadata.ts";
import {
  editorialIdSchema,
  publicHttpUrlSchema,
  singleLineText,
  slugSchema,
  utcTimestampSchema,
} from "../editorial/contracts/primitives.ts";
import type {
  EditorialClaimInput,
  EditorialSourceInput,
} from "../editorial/contracts/evidence";
import { SECTION_DEFINITIONS } from "../editorial/contracts/sections.ts";
import {
  lintPrompts,
  STANDARD_TITLES,
} from "../../scripts/lib/prompt-standard.mjs";
import { assess, digest, independentPainPair } from "./supplied.ts";

export const COMPOSITION_VERSION = "supplied-buyer-first-v1";
export const compositionPolicy = {
  1: COMPOSITION_VERSION,
  2: "supplied-buyer-first-v2",
  3: "supplied-buyer-first-v3",
} as const;
export const CURRENT_COMPOSITION_VERSION = compositionPolicy[3];
const line = singleLineText;
const plain = line(560).refine(
  (s) => !/[<>\[\]`]|(?:https?:\/\/)|^\s*(?:[#>*~-]|\d+\.)\s/.test(s),
  "Use plain prose. Links and headings are rendered from receipts.",
);
const id = editorialIdSchema;
const kind = z.enum(["pain", "alternative", "pricing", "contrary"]);
const packetSchema = z.object({
  version: z.literal(1),
  id,
  revision: z.number().int().nonnegative(),
  originalText: z.string().min(1).max(16000),
  queries: z.array(z.object({ query: line(300), kind })).max(48),
  sources: z
    .array(
      z.object({
        id,
        url: publicHttpUrlSchema,
        retrievedAt: utcTimestampSchema,
        status: z.enum(["fetched", "empty", "skipped", "unavailable"]),
        text: z.string().max(100000),
      }),
    )
    .max(40),
  findings: z
    .array(
      z.object({
        id,
        sourceId: id,
        url: publicHttpUrlSchema,
        excerpt: z.string().min(1).max(1200),
        context: z.string().max(2400),
        buyer: line(200),
        job: line(300),
        independenceGroup: line(200),
        kind,
      }),
    )
    .max(50),
  decision: z.object({
    status: z.literal("ready-to-draft"),
    reason: line(2000),
  }),
});
const block = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("observation"), findingId: id }),
  z.strictObject({ kind: z.literal("proposal"), text: plain }),
  z.strictObject({ kind: z.literal("assumption"), text: plain }),
]);
const blocks = z.array(block).min(1).max(16);
const legacyDraftSchema = z.strictObject({
  version: z.literal(1),
  packetHash: z.hash("sha256"),
  model: line(100).nullable(),
  title: line(160),
  slug: slugSchema,
  metadata: editorialMetadataSchema,
  buyer: line(200),
  job: line(280),
  wedge: line(400),
  workflowTerms: z
    .array(line(60).refine((s) => s.length >= 3, "Use a domain noun or phrase"))
    .min(2)
    .max(8),
  problem: blocks,
  solution: blocks,
  steps: z.array(plain).min(2).max(6),
  competitors: z
    .array(
      z.strictObject({
        name: line(80),
        featureFindingId: id,
        priceFindingId: id.nullable(),
        positioning: plain,
      }),
    )
    .min(3)
    .max(8),
  pricing: z.strictObject({
    price: line(80),
    buyer: line(160),
    unit: line(120),
    rationale: plain,
    test: plain,
  }),
  stack: z.array(plain).min(1).max(8),
  prompts: z
    .array(
      z.strictObject({ title: line(60), text: z.string().min(20).max(12000) }),
    )
    .length(4),
  gaps: z.array(plain).min(1).max(15),
});
const rating = z.strictObject({
  score: z.int().min(0).max(10),
  rationale: plain,
  findingIds: z
    .array(id)
    .min(1)
    .max(4)
    .refine(
      (ids) => new Set(ids).size === ids.length,
      "Use distinct findings for each rating.",
    ),
});
const rated = z.strictObject({
  status: z.literal("rated"),
  opportunity: rating,
  pain: rating,
  timing: rating,
  builder_confidence: rating,
});
const unscored = z.strictObject({
  status: z.literal("unscored"),
  reason: plain,
});
const previousDraftSchema = legacyDraftSchema.extend({
  version: z.literal(2),
  scorecard: z.discriminatedUnion("status", [rated, unscored]),
});
const confidenceRating = rating.extend({
  rationale: plain.refine(
    (s) => s.length <= 540,
    "Leave room in the claim for its rating and confidence.",
  ),
  confidence: z.enum(["low", "moderate", "high"]),
});
export const currentDraftSchema = legacyDraftSchema.extend({
  version: z.literal(3),
  scorecard: z.discriminatedUnion("status", [
    rated.extend({
      opportunity: confidenceRating,
      pain: confidenceRating,
      timing: confidenceRating,
      builder_confidence: confidenceRating,
    }),
    unscored,
  ]),
});
export const draftSchema = z.discriminatedUnion("version", [
  legacyDraftSchema,
  previousDraftSchema,
  currentDraftSchema,
]);
const scores = z
  .object({
    buyer: z.int().min(0).max(2),
    evidence: z.int().min(0).max(2),
    differentiation: z.int().min(0).max(2),
    commercial: z.int().min(0).max(2),
    feasibility: z.int().min(0).max(2),
    prompts: z.int().min(0).max(2),
  })
  .strict();
export const previousCritiqueSchema = z.strictObject({
  version: z.literal(1),
  artifactHash: z.hash("sha256"),
  model: line(100).nullable(),
  scores,
  verdict: z.enum(["ready-for-review", "repair", "hold"]),
  objections: z
    .array(
      z.strictObject({
        location: line(140),
        severity: z.enum(["blocking", "advisory"]),
        reason: line(600),
        findingId: id.nullable(),
        change: line(600),
      }),
    )
    .max(32),
});
// The critic identifies actual reader-facing passages. The import repeats this
// check so a high aggregate grade alone cannot promote a thin new article.
const depthSections = {
  buyerWorkaround: "problem",
  workedCase: "solution",
  exceptionAndRecovery: "solution",
  incumbentTradeoff: "competition",
  ownerEconomics: "business-model",
  pilotDecision: "business-model",
  weekendBoundary: "tech-stack",
} as const;
const depthAnchor = line(500).refine(
  (s) => s.split(/\s+/).length >= 4,
  "Quote a concrete passage.",
);
export const currentCritiqueSchema = previousCritiqueSchema.extend({
  version: z.literal(2),
  depthEvidence: z
    .strictObject({
      buyerWorkaround: depthAnchor,
      workedCase: depthAnchor,
      exceptionAndRecovery: depthAnchor,
      incumbentTradeoff: depthAnchor,
      ownerEconomics: depthAnchor,
      pilotDecision: depthAnchor,
      weekendBoundary: depthAnchor,
    })
    .nullable(),
});
export const critiqueSchema = z.discriminatedUnion("version", [
  previousCritiqueSchema,
  currentCritiqueSchema,
]);
export const compositionDigest = (value: unknown) =>
  createHash("sha256")
    .update(canonicalJson(value as Canonicalizable))
    .digest("hex");

export function writerPacket(raw: unknown) {
  const packet = packetSchema.parse(raw);
  if (packet.id !== digest(packet.originalText))
    throw Error("Submitted wording differs from the intake identity.");
  const checked = assess(packet, {
    findings: packet.findings.map(
      ({ url, excerpt, buyer, job, independenceGroup, kind }) => ({
        url,
        excerpt,
        buyer,
        job,
        independenceGroup,
        kind,
      }),
    ),
    decision: packet.decision,
  });
  if (
    packet.sources.some((s) => digest(s.url) !== s.id) ||
    new Set(packet.sources.map((s) => s.id)).size !== packet.sources.length ||
    checked.findings.some((f, i) =>
      (["id", "sourceId", "context"] as const).some(
        (k) => f[k] !== packet.findings[i][k],
      ),
    )
  )
    throw Error("Receipt identity or context differs from its source.");
  return {
    version: COMPOSITION_VERSION,
    packetHash: compositionDigest(packet),
    originalText: packet.originalText,
    findings: packet.findings,
    sources: packet.sources.map(({ id, url, retrievedAt, status }) => ({
      id,
      url,
      retrievedAt,
      status,
    })),
    decision: packet.decision,
  };
}

export function renderComposition(raw: unknown, candidate: unknown) {
  const packet = writerPacket(raw);
  const draft = draftSchema.parse(candidate);
  if (draft.packetHash !== packet.packetHash)
    throw Error("Draft belongs to a different packet.");
  if (draft.metadata.highlights || draft.metadata.scores)
    throw Error(
      "Omit raw metadata scores and highlights. Card ratings come from the evidence-linked scorecard.",
    );
  if (
    !/\b(auth(?:entication)?|login|log in|sign[ -]?in|passkeys?|magic link)\b/i.test(
      draft.prompts[0].text
        .split("\n")
        .filter((line) => !/^do not build/i.test(line))
        .join("\n"),
    )
  ) {
    throw Error("Project Setup must specify the owner's login.");
  }
  const promptErrors = lintPrompts(draft.prompts).errors;
  if (promptErrors.length)
    throw Error(promptErrors.map((e) => e.message).join("\n"));
  const terms = [
    ...new Set(draft.workflowTerms.map((t) => t.toLowerCase())),
  ].filter(
    (t) =>
      !/(?:^|\b)(?:task|job|run|result|user|dashboard|input|output|workflow|record|app|data|button|screen|product)s?(?:$|\b)/.test(
        t,
      ),
  );
  const words = (text: string) =>
    " " +
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim() +
    " ";
  const core = words(draft.prompts[1].text);
  const flow = words(draft.steps.join(" "));
  const receipts = words(
    [packet.originalText, ...packet.findings.map((f) => f.excerpt)].join(" "),
  );
  const shared = terms
    .map(words)
    .filter((t) => core.includes(t) && flow.includes(t));
  if (new Set(shared).size < 2 || !shared.some((t) => receipts.includes(t)))
    throw Error(
      "Core Feature and the worked steps must share two distinct domain terms.",
    );
  if (
    draft.prompts.some(
      (p, i) =>
        p.title !== STANDARD_TITLES[i] ||
        !/^done when\s*:/i.test(p.text.trim().split("\n").at(-1) ?? ""),
    )
  )
    throw Error(
      "Use the standard four titles and end each prompt with a Done when: check.",
    );
  const get = (key: string) => {
    const f = packet.findings.find((f) => f.id === key);
    if (!f) throw Error("Unknown finding " + key);
    return f;
  };
  const firstFindingBySource = new Map<
    string,
    (typeof packet.findings)[number]
  >();
  for (const finding of packet.findings) {
    if (!firstFindingBySource.has(finding.sourceId))
      firstFindingBySource.set(finding.sourceId, finding);
  }
  const sources: EditorialSourceInput[] = Array.from(
    firstFindingBySource.values(),
    (f) => {
      const s = packet.sources.find((s) => s.id === f.sourceId)!;
      return {
        id: s.id,
        url: s.url,
        publisher: new URL(s.url).hostname,
        title: null,
        sourceType: f.kind === "pricing" ? "first_party_pricing" : "other",
        publishedAt: null,
        retrievedAt: s.retrievedAt,
        excerpt: f.excerpt,
        context: f.context,
        verification: { status: "unverified", reason: null, checkedAt: null },
      };
    },
  );
  const claims: EditorialClaimInput[] = [];
  const cited = new Set<string>();
  const citation = (url: string) => {
    const parsed = new URL(url);
    return (
      "[" +
      parsed.hostname +
      "](" +
      parsed.href.replace(/[()]/g, (c) => (c === "(" ? "%28" : "%29")) +
      ")"
    );
  };
  const quote = (key: string, section: EditorialClaimInput["section"]) => {
    const f = get(key);
    // Raw Markdown embedded in a receipt must never create an author-controlled link or heading.
    const escaped = f.excerpt
      .replace(/\s+/g, " ")
      .replace(/([\\`*_{}\[\]<>#!|~])/g, "\\$1");
    if (escaped.length > 595)
      throw Error(
        "Use a shorter excerpt so the editorial claim can anchor the exact quote.",
      );
    const anchorText = "“" + escaped + "”";
    const topic =
      f.kind === "pricing"
        ? "pricing"
        : f.kind === "alternative"
          ? "competitor"
          : f.kind === "pain"
            ? "pain"
            : "other";
    claims.push({
      id: "c" + claims.length,
      text: f.excerpt,
      anchorText,
      section,
      kind: "observed",
      topic,
      material: true,
      sourceIds: [f.sourceId],
      contradictingSourceIds: [],
      verification: { status: "unverified", reason: null },
    });
    cited.add(key);
    return anchorText + " " + citation(f.url);
  };
  const renderBlocks = (
    items: z.infer<typeof blocks>,
    section: "problem" | "solution",
  ) =>
    items
      .map((b) =>
        b.kind === "observation"
          ? quote(b.findingId, section)
          : (b.kind === "assumption"
              ? "Assumption: "
              : draft.version === 1
                ? "Proposed workflow: "
                : "") + b.text,
      )
      .join("\n\n");
  const problem = renderBlocks(draft.problem, "problem");
  const pains = draft.problem.flatMap((b) =>
    b.kind === "observation" && get(b.findingId).kind === "pain"
      ? [get(b.findingId)]
      : [],
  );
  const focalPair = independentPainPair(pains);
  if (!focalPair)
    throw Error(
      "Opening needs two independent observations supporting the same buyer/job.",
    );
  if (
    new Set(draft.competitors.map((c) => c.name.toLowerCase())).size !==
      draft.competitors.length ||
    new Set(draft.competitors.map((c) => c.featureFindingId)).size !==
      draft.competitors.length
  )
    throw Error("Use distinct named competitors and feature receipts.");
  const competition = draft.competitors
    .map((c) => {
      const feature = get(c.featureFindingId);
      if (feature.kind !== "alternative")
        throw Error("Competitor feature requires an alternative receipt.");
      const price = c.priceFindingId ? get(c.priceFindingId) : null;
      if (
        price &&
        (price.kind !== "pricing" ||
          new URL(price.url).hostname !== new URL(feature.url).hostname)
      )
        throw Error(
          "Competitor price requires its first-party pricing receipt.",
        );
      if (/[$£€]|\b\d+\b/.test(c.positioning))
        throw Error("Competitor figures must be quoted from the receipt.");
      return (
        c.name +
        " — " +
        quote(feature.id, "competition") +
        "\n\n" +
        c.positioning +
        "\n\n" +
        (price ? quote(price.id, "competition") : "Price unverified.")
      );
    })
    .join("\n\n");
  for (const field of [
    ...draft.competitors.map((c) => c.name),
    draft.pricing.price,
    draft.pricing.unit,
    draft.pricing.buyer,
  ])
    plain.parse(field);
  const price = draft.pricing;
  const priceLine =
    "Proposed test price: " +
    price.price +
    " per " +
    price.unit +
    " for " +
    price.buyer +
    ".";
  claims.push({
    id: "proposed-price",
    text: priceLine,
    anchorText: priceLine,
    section: "business-model",
    kind: "assumed",
    topic: "pricing",
    material: true,
    sourceIds: [],
    contradictingSourceIds: [],
    verification: { status: "not_applicable", reason: null },
  });
  let ratingsText = "";
  let metadata = draft.metadata;
  if (draft.version !== 1) {
    const card = draft.scorecard;
    if (card.status === "unscored") {
      ratingsText = "\n\n**Research ratings withheld.** " + card.reason;
    } else {
      const entries = Object.entries(ratingLabels).map(([key, label]) => {
        const rating = card[key as keyof typeof ratingLabels];
        const refs = rating.findingIds.map(get);
        for (const f of refs) cited.add(f.id);
        const sourceIds = [...new Set(refs.map((f) => f.sourceId))];
        const links = [...new Set(refs.map((f) => citation(f.url)))];
        const confidence =
          "confidence" in rating
            ? " Confidence: " + rating.confidence + "."
            : "";
        const text =
          label + " " + rating.score + "/10. " + rating.rationale + confidence;
        claims.push({
          id: "rating-" + key,
          section: "competition",
          kind: "assumed",
          topic: "other",
          text,
          anchorText: text,
          material: true,
          sourceIds,
          contradictingSourceIds: [],
          verification: { status: "not_applicable", reason: null },
        });
        return {
          key,
          score: rating.score,
          line: "- " + text + " " + links.join(" "),
        };
      });
      metadata = {
        ...metadata,
        scores: scoresSchema.parse(
          Object.fromEntries(entries.map((e) => [e.key, e.score])),
        ),
      };
      ratingsText =
        "\n\n### Research ratings\n\nEditorial estimates on a ten-point scale.\n\n" +
        entries.map((e) => e.line).join("\n");
    }
  }
  const bodies = {
    problem,
    solution:
      renderBlocks(draft.solution, "solution") +
      "\n\n**How it works:**\n\n" +
      draft.steps.map((s, i) => i + 1 + ". " + s).join("\n"),
    competition: competition + ratingsText,
    "business-model":
      priceLine + "\n\n" + price.rationale + "\n\n" + price.test,
    "tech-stack": draft.stack.map((s) => "- " + s).join("\n"),
    prompts: draft.prompts
      .map(
        (p, i) =>
          "**" +
          (i + 1) +
          ". " +
          p.title +
          "**\n\n```text\n" +
          p.text +
          "\n```",
      )
      .join("\n\n"),
    sources: [...new Set([...cited].map((id) => get(id).url))]
      .map((url) => "- " + citation(url))
      .join("\n"),
  };
  const markdown =
    SECTION_DEFINITIONS.filter((s) => s.key !== "market")
      .map(
        (s) => "## " + s.title + "\n\n" + bodies[s.key as keyof typeof bodies],
      )
      .join("\n\n") + "\n";
  return {
    version: 1 as const,
    packetHash: packet.packetHash,
    artifactHash: compositionDigest({
      policy: compositionPolicy[draft.version],
      draft,
    }),
    markdown,
    ...(draft.version === 3
      ? {
          depthPassages: {
            buyerWorkaround: problem,
            workedCase: bodies.solution,
            exceptionAndRecovery: bodies.solution,
            incumbentTradeoff: draft.competitors
              .map((c) => c.positioning)
              .join("\n"),
            ownerEconomics: price.rationale,
            pilotDecision: price.test,
            weekendBoundary: bodies["tech-stack"],
          },
        }
      : {}),
    title: draft.title,
    slug: draft.slug,
    // Editorial intake uses the buyer and job that the opening actually corroborates.
    // The author’s paraphrase remains in the private draft for the editor to compare.
    buyer: focalPair[0].buyer,
    job: focalPair[0].job,
    wedge: draft.wedge,
    metadata,
    claims,
    sources,
    originalText: packet.originalText,
    findingIds: packet.findings.map((f) => f.id),
    gaps: draft.gaps,
    assumptions: [
      priceLine,
      ...claims
        .filter((claim) => claim.id.startsWith("rating-"))
        .map((claim) => claim.text),
      ...[...draft.problem, ...draft.solution].flatMap((b) =>
        b.kind === "assumption" ? [b.text] : [],
      ),
    ],
    contraryEvidence: packet.findings
      .filter((f) => f.kind === "contrary")
      .map((f) => f.excerpt),
  };
}

export function validateComposition(
  packet: unknown,
  draft: unknown,
  rawCritique: unknown,
) {
  const result = renderComposition(packet, draft);
  const critique = critiqueSchema.parse(rawCritique);
  if (critique.artifactHash !== result.artifactHash)
    throw Error("Critique belongs to a different draft.");
  if (
    critique.objections.some(
      (o) => o.findingId && !result.findingIds.includes(o.findingId),
    )
  )
    throw Error("Critique cites an unknown finding.");
  const points = Object.values(critique.scores);
  if (
    critique.verdict !== "ready-for-review" ||
    critique.objections.some((o) => o.severity === "blocking") ||
    critique.scores.evidence !== 2 ||
    points.includes(0) ||
    points.reduce((a, b) => a + b, 0) < 10
  )
    throw Error("Critique requires repair or an editorial hold.");
  if (result.depthPassages) {
    if (critique.version !== 2 || !critique.depthEvidence)
      throw Error(
        "A new draft requires an independent depth review with quoted passages.",
      );
    const seen = new Set<string>();
    for (const [key, section] of Object.entries(depthSections)) {
      const field = key as keyof typeof depthSections;
      const anchor = critique.depthEvidence[field];
      if (!result.depthPassages[field].includes(anchor) || seen.has(anchor))
        throw Error(
          "Quote a distinct reader-facing passage from " +
            section +
            " for " +
            key +
            ".",
        );
      seen.add(anchor);
    }
  }
  return { ...result, critique };
}
