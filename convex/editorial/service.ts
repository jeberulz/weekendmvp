import { ConvexError, v } from "convex/values";

import type { IngestionPrincipal } from "../../lib/editorial/contracts/principal";
import { editorialSubmissionSchema, SUBMISSION_PRODUCERS } from "../../lib/editorial/contracts/submission";
import { canonicalJson, hashCanonical, sha256Hex } from "../../lib/editorial/domain/hash";
import { WORKER_STATES } from "../../lib/editorial/core/worker";
import { activatePublicRelease } from "./publication";
import { internalMutation, internalQuery } from "../_generated/server";
import { serviceRepository } from "./session";
import { ratingAnnotationValidator, validateRatingAnnotation } from "./ratingAnnotations";
import { suppliedRevisionTargetArgs } from "./args";
import { literals } from "./validators";

/**
 * Internal editorial seams for trusted backend code (WP46-E4c). Browsers
 * cannot call these; an operator can, with deployment credentials.
 *
 * - `importSubmission`: legacy/manual private imports with no engine authority.
 *   Validated engine submissions must use `ingest.validateAndImport` instead.
 *   Validated Pain Engine submissions must use
 *   `ingest.validateAndImportPainEngine` instead; they land with authority
 *   "none" (no engine receipt) and origin "manual".
 * - `workerQueue` / `workerAdvance`: the release worker (WP46-E6) reports
 *   what happened outside; the shared rules re-check the kill switch,
 *   approval and generation fence before every move.
 * - `setKillSwitch`: the operator's publishing stop.
 */

const OPERATOR = { id: "deployment-operator", kind: "system" as const, label: "Deployment operator" };

export const importSubmission = internalMutation({
  args: {
    /** The envelope exactly as received; the receiver parses and validates it. */
    envelope: v.string(),
    producer: literals(SUBMISSION_PRODUCERS),
    authority: v.literal("none"),
  },
  handler: async (ctx, args) => {
    let envelope: unknown = null;
    try {
      envelope = JSON.parse(args.envelope);
    } catch {
      // Not JSON: the receiver refuses it as an invalid submission.
    }
    if (args.producer === "manual" && typeof envelope === "object" && envelope !== null &&
        "submissionId" in envelope && String(envelope.submissionId).startsWith("supplied_")) {
      throw new ConvexError({ code: "INVALID_INPUT", message: "Supplied ideas require the supplied-brief intake." });
    }
    const ingestion: IngestionPrincipal = {
      kind: "service",
      id: `ingestion-${args.producer}`,
      role: "ingestion",
      producer: args.producer,
    };
    return serviceRepository(ctx).importTrusted(ingestion, envelope, args.authority);
  },
});

/**
 * Commit only an engine artifact that the Node ingestion action audited. This
 * private mutation also pins the normalized research record in the same
 * transaction as the candidate import, so a later check never relies on a
 * local file that may have changed or disappeared.
 */
export const importValidatedEngine = internalMutation({
  args: {
    envelope: v.string(),
    recordJson: v.string(),
    recordHash: v.string(),
    manifestJson: v.string(),
  },
  handler: async (ctx, args) => {
    if (args.recordJson.length > 512_000 || args.manifestJson.length > 32_000 || args.envelope.length > 250_000) {
      throw new ConvexError({ code: "INVALID_INPUT", message: "Engine submission exceeds its size limit." });
    }
    if (await sha256Hex(args.recordJson) !== args.recordHash) {
      throw new ConvexError({ code: "RECORD_HASH_MISMATCH", message: "Research record hash mismatch." });
    }
    let rawRecord: unknown;
    let rawEnvelope: unknown;
    try {
      rawRecord = JSON.parse(args.recordJson);
      rawEnvelope = JSON.parse(args.envelope);
    } catch {
      throw new ConvexError({ code: "INVALID_INPUT", message: "Engine submission is not valid JSON." });
    }
    // The Node action runs the full contract-v2 parser and MDX audit before
    // calling this private mutation. Keep this transaction edge-compatible:
    // the full parser imports Node APIs and cannot be bundled into a mutation.
    const record = rawRecord !== null && typeof rawRecord === "object" && !Array.isArray(rawRecord)
      ? rawRecord as Record<string, unknown>
      : null;
    const brief = record?.brief !== null && typeof record?.brief === "object" && !Array.isArray(record.brief)
      ? record.brief as Record<string, unknown>
      : null;
    const parsed = editorialSubmissionSchema.safeParse(rawEnvelope);
    if (
      record?.contractVersion !== 2 ||
      record.mode !== "live" ||
      !parsed.success ||
      parsed.data.producer !== "engine" ||
      parsed.data.mode !== "live" ||
      parsed.data.proposedSlug !== brief?.slug ||
      parsed.data.title !== brief.title ||
      parsed.data.engineContractVersion !== 2 ||
      parsed.data.submissionId !== `eng_${args.recordHash.slice(0, 32)}` ||
      parsed.data.engineRunId !== `run_${args.recordHash.slice(0, 32)}` ||
      parsed.data.checks.length !== 0
    ) {
      throw new ConvexError({ code: "INVALID_ENGINE_SUBMISSION", message: "Engine record and editorial envelope disagree." });
    }
    const ingestion: IngestionPrincipal = {
      kind: "service",
      id: "ingestion-engine",
      role: "ingestion",
      producer: "engine",
    };
    const result = await serviceRepository(ctx).importTrusted(ingestion, parsed.data, "engine_receipt");
    if (!result.ok) return result;
    const existing = await ctx.db.query("editorial_engine_records")
      .withIndex("by_ideaId", (q) => q.eq("ideaId", result.value.ideaId))
      .unique();
    if (existing) {
      if (existing.recordHash !== args.recordHash || existing.submissionId !== parsed.data.submissionId) {
        throw new ConvexError({ code: "RECORD_CONFLICT", message: "A different research record is already bound to this idea." });
      }
    } else {
      await ctx.db.insert("editorial_engine_records", {
        ideaId: result.value.ideaId,
        submissionId: parsed.data.submissionId,
        recordHash: args.recordHash,
        recordJson: args.recordJson,
        envelopeJson: args.envelope,
        manifestJson: args.manifestJson,
        createdAt: new Date(Date.now()).toISOString(),
      });
    }
    return result;
  },
});

/**
 * Commit only a Pain Engine submission that the Node ingestion action
 * validated. Mirrors {@link importValidatedEngine} with the Pain Engine
 * checks: the review record must be approved, the envelope producer must
 * be "pain-engine" with a null engineRunId and a `pe_<hash>` submissionId,
 * and the title must be the approved title.
 *
 * The import lands with authority "none": there is no WP45 engine receipt
 * for these submissions, so the stored sources and claims carry
 * verificationAuthority "none" and the idea's origin is "manual". It then
 * follows the normal human review flow in the admin panel. The normalized
 * review record is pinned in `editorial_pain_engine_records` in the same
 * transaction as the candidate import.
 */
export const importValidatedPainEngine = internalMutation({
  args: {
    envelope: v.string(),
    recordJson: v.string(),
    recordHash: v.string(),
    manifestJson: v.string(),
  },
  handler: async (ctx, args) => {
    if (args.recordJson.length > 512_000 || args.manifestJson.length > 32_000 || args.envelope.length > 250_000) {
      throw new ConvexError({ code: "INVALID_INPUT", message: "Pain Engine submission exceeds its size limit." });
    }
    if (await sha256Hex(args.recordJson) !== args.recordHash) {
      throw new ConvexError({ code: "RECORD_HASH_MISMATCH", message: "Pain Engine review record hash mismatch." });
    }
    let rawRecord: unknown;
    let rawEnvelope: unknown;
    try {
      rawRecord = JSON.parse(args.recordJson);
      rawEnvelope = JSON.parse(args.envelope);
    } catch {
      throw new ConvexError({ code: "INVALID_INPUT", message: "Pain Engine submission is not valid JSON." });
    }
    // The Node action runs the full record, source-review, MDX, and envelope
    // validation before calling this private mutation. Keep this transaction
    // edge-compatible: the full validator imports Node APIs and cannot be
    // bundled into a mutation.
    const record = rawRecord !== null && typeof rawRecord === "object" && !Array.isArray(rawRecord)
      ? rawRecord as Record<string, unknown>
      : null;
    const draft = record?.draft !== null && typeof record?.draft === "object" && !Array.isArray(record.draft)
      ? record.draft as Record<string, unknown>
      : null;
    const overrides = record?.publishOverrides !== null && typeof record?.publishOverrides === "object" && !Array.isArray(record.publishOverrides)
      ? record.publishOverrides as Record<string, unknown>
      : null;
    const effectiveTitle = typeof overrides?.title === "string" ? overrides.title : draft?.title;
    const parsed = editorialSubmissionSchema.safeParse(rawEnvelope);
    if (
      record?.status !== "approved" ||
      typeof draft?.slug !== "string" ||
      !parsed.success ||
      parsed.data.producer !== "pain-engine" ||
      parsed.data.mode !== "live" ||
      parsed.data.proposedSlug !== draft.slug ||
      parsed.data.title !== effectiveTitle ||
      parsed.data.engineContractVersion !== 1 ||
      parsed.data.submissionId !== `pe_${args.recordHash.slice(0, 32)}` ||
      parsed.data.engineRunId !== null ||
      parsed.data.checks.length !== 0
    ) {
      throw new ConvexError({ code: "INVALID_PAIN_ENGINE_SUBMISSION", message: "Pain Engine record and editorial envelope disagree." });
    }
    const ingestion: IngestionPrincipal = {
      kind: "service",
      id: "ingestion-pain-engine",
      role: "ingestion",
      producer: "pain-engine",
    };
    const result = await serviceRepository(ctx).importTrusted(ingestion, parsed.data, "none");
    if (!result.ok) return result;
    const existing = await ctx.db.query("editorial_pain_engine_records")
      .withIndex("by_ideaId", (q) => q.eq("ideaId", result.value.ideaId))
      .unique();
    if (existing) {
      if (existing.recordHash !== args.recordHash || existing.submissionId !== parsed.data.submissionId) {
        throw new ConvexError({ code: "RECORD_CONFLICT", message: "A different Pain Engine record is already bound to this idea." });
      }
    } else {
      await ctx.db.insert("editorial_pain_engine_records", {
        ideaId: result.value.ideaId,
        submissionId: parsed.data.submissionId,
        recordHash: args.recordHash,
        recordJson: args.recordJson,
        envelopeJson: args.envelope,
        manifestJson: args.manifestJson,
        createdAt: new Date(Date.now()).toISOString(),
      });
    }
    return result;
  },
});

const QUEUE_LIMIT = 100;

export const workerQueue = internalQuery({
  args: {},
  returns: v.array(v.object({ releaseId: v.string(), ideaId: v.string(), state: v.string(), createdAt: v.string() })),
  handler: async (ctx) => {
    const rows = [];
    for (const state of WORKER_STATES) {
      const inState = await ctx.db
        .query("editorial_releases")
        .withIndex("by_state", (q) => q.eq("state", state))
        .take(QUEUE_LIMIT);
      rows.push(...inState);
    }
    return rows
      .sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1))
      .slice(0, QUEUE_LIMIT)
      .map((row) => ({ releaseId: row.key, ideaId: row.ideaId, state: row.state, createdAt: row.createdAt }));
  },
});

const workerReport = v.union(
  v.object({ kind: v.literal("completed") }),
  v.object({ kind: v.literal("failed"), code: v.string(), message: v.string() }),
  v.object({ kind: v.literal("uncertain"), observation: v.union(v.object({ activated: v.boolean() }), v.null()) }),
);

export const workerAdvance = internalMutation({
  args: { releaseId: v.string(), expectedState: v.optional(literals(WORKER_STATES)), report: workerReport },
  returns: v.object({ moved: v.boolean() }),
  handler: async (ctx, args) => {
    const before = await ctx.db.query("editorial_releases")
      .withIndex("by_key", (q) => q.eq("key", args.releaseId)).unique();
    if (!before || (args.expectedState && before.state !== args.expectedState)) return { moved: false };
    const report =
      args.report.kind === "failed"
        ? { kind: "failed" as const, code: args.report.code.slice(0, 64), message: args.report.message.slice(0, 600) }
        : args.report;
    const result = await serviceRepository(ctx).workerAdvance(args.releaseId, report);
    if (result.moved && before.state === "activating" && report.kind === "completed") {
      await activatePublicRelease(ctx, args.releaseId);
    }
    return result;
  },
});

/** Internal, bounded work description for the durable coordinator. */
export const workerItem = internalQuery({
  args: { releaseId: v.string() },
  returns: v.union(v.null(), v.object({
    releaseId: v.string(),
    slug: v.string(),
    state: literals(WORKER_STATES),
    operation: v.string(),
    staged: v.boolean(),
    artifactHash: v.union(v.string(), v.null()),
  })),
  handler: async (ctx, { releaseId }) => {
    const release = await ctx.db.query("editorial_releases")
      .withIndex("by_key", (q) => q.eq("key", releaseId)).unique();
    if (!release || !WORKER_STATES.includes(release.state as typeof WORKER_STATES[number])) return null;
    const idea = await ctx.db.query("editorial_ideas")
      .withIndex("by_key", (q) => q.eq("key", release.ideaId)).unique();
    if (!idea) return null;
    const version = release.operation === "unpublish" ? null : await ctx.db.query("editorial_public_versions")
      .withIndex("by_releaseId", (q) => q.eq("releaseId", releaseId)).unique();
    return {
      releaseId,
      slug: idea.slug,
      state: release.state as typeof WORKER_STATES[number],
      operation: release.operation,
      staged: Boolean(version),
      artifactHash: version?.artifactHash ?? null,
    };
  },
});

export const setKillSwitch = internalMutation({
  args: { engaged: v.boolean(), reason: v.string() },
  returns: v.object({ engaged: v.boolean() }),
  handler: async (ctx, args) => {
    const reason = args.reason.trim();
    if (reason.length < 3 || reason.length > 500) {
      throw new ConvexError({ code: "INVALID_INPUT", message: "Give a reason of 3 to 500 characters." });
    }
    return serviceRepository(ctx).setKillSwitch(args.engaged, OPERATOR, reason);
  },
});

/** A validated writer packet, its private receipts, and the imported revision commit together. */
export const importSuppliedResearch = internalMutation({
  args: {
    envelope: v.string(),
    replacement: v.optional(suppliedRevisionTargetArgs),
    ratingAnnotation: v.optional(ratingAnnotationValidator),
    recordJson: v.string(),
    summary: v.object({
      originalText: v.string(),
      assumptions: v.array(v.string()),
      gaps: v.array(v.string()),
      contraryEvidence: v.array(v.string()),
      critique: v.array(v.string()),
    }),
  },
  handler: async (ctx, args) => {
    const bytes = new TextEncoder();
    if (bytes.encode(args.recordJson).length > 480_000 || bytes.encode(args.envelope).length > 250_000 ||
        bytes.encode(JSON.stringify(args.summary)).length > 90_000) {
      throw new ConvexError({ code: "INVALID_INPUT", message: "Supplied research exceeds the private intake limit." });
    }
    const normalized = args.summary.originalText.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
    const briefId = `supplied_${(await sha256Hex(normalized)).slice(0, 48)}`;
    const envelope = editorialSubmissionSchema.parse(JSON.parse(args.envelope));
    if (envelope.producer !== "manual" || envelope.mode !== "live" || envelope.submissionId !== briefId ||
        envelope.checks.length || envelope.engineContractVersion !== null) {
      throw new ConvexError({ code: "INVALID_INPUT", message: "The research does not match the private intake envelope." });
    }
    const recordHash = await sha256Hex(args.recordJson);
    const { replacement, ratingAnnotation } = args;
    let submissionId = briefId;
    if (ratingAnnotation) {
      if (!replacement) throw new ConvexError({ code: "INVALID_INPUT", message: "A rating annotation requires an explicit reviewed replacement." });
      validateRatingAnnotation(ratingAnnotation, envelope.artifactHash, envelope.metadata.scores);
    }
    if (replacement) {
      const original = await ctx.db.query("editorial_supplied_research")
        .withIndex("by_submissionId", q => q.eq("submissionId", briefId)).unique();
      if (!original || original.ideaId !== replacement.ideaId || replacement.reviewedArtifactHash !== envelope.artifactHash) {
        throw new ConvexError({ code: "PRECONDITION_FAILED", message: "The reviewed artifact or the supplied brief does not match the target idea." });
      }
      // Same reviewed artifact and base replay the same command, including after later revisions.
      const requestHash = await hashCanonical({ briefId, ...replacement });
      submissionId = `supplied_rev_${requestHash.slice(0, 48)}`;
      envelope.submissionId = submissionId;
    }
    const existing = await ctx.db.query("editorial_supplied_research")
      .withIndex("by_submissionId", (q) => q.eq("submissionId", submissionId)).unique();
    if (existing && replacement && (existing.recordHash !== recordHash ||
        canonicalJson(existing.ratingAnnotation ?? null) !== canonicalJson(ratingAnnotation ?? null))) {
      throw new ConvexError({ code: "PRECONDITION_FAILED", message: "This reviewed replacement already has different archived research or rating annotations." });
    }
    if (existing && existing.recordHash !== recordHash) {
      // A repair/re-import must not replace the original, even if only private notes changed.
      return { ok: true as const, value: {
        ideaId: existing.ideaId, revisionId: existing.revisionId, artifactHash: existing.artifactHash,
        outcome: "existing_brief" as const,
      } };
    }
    const result = await serviceRepository(ctx).importTrusted(
      { kind: "service", id: "ingestion-supplied-research", role: "ingestion", producer: "manual" },
      envelope, "none", replacement,
    );
    if (!result.ok) return result;
    const { ideaId, revisionId, duplicate, slugConflict } = result.value;
    if (!existing) {
      await ctx.db.insert("editorial_supplied_research", {
        submissionId, ideaId, revisionId, artifactHash: envelope.artifactHash, recordHash,
        recordJson: args.recordJson, summary: args.summary, ...(ratingAnnotation ? { ratingAnnotation } : {}),
      });
    }
    const outcome = slugConflict ? "slug_conflict" as const : duplicate ? "duplicate" as const : "created" as const;
    return { ok: true as const, value: { ideaId, revisionId, artifactHash: envelope.artifactHash, outcome } };
  },
});
