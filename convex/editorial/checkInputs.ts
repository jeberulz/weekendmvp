import { v } from "convex/values";

import { fail, ok } from "../../lib/editorial/contracts/errors";
import { LIVE_POLICY_VERSION } from "../../lib/editorial/core/live";
import { SUPPLIED_RECEIPT_AUDIT } from "../../lib/editorial/core/state";
import { suppliedReceipts } from "../../lib/editorial/domain/supplied-receipts";
import { findExecutableMarkup } from "../../lib/editorial/domain/executable-markup";
import { sha256Hex } from "../../lib/editorial/domain/hash";
import { internalMutation, internalQuery } from "../_generated/server";
import { checkValidator } from "./validators";
import { commandRepository, editorialSession } from "./session";

/** Private read for the authenticated Node audit action; never a browser API. */
export const load = internalQuery({
  args: { revisionId: v.string() },
  handler: async (ctx, args) => {
    const session = await editorialSession(ctx);
    if (session.principal?.capability !== "editorial_admin") {
      return fail("FORBIDDEN", "Editorial access is required to run checks.");
    }
    const revision = await ctx.db.query("editorial_revisions")
      .withIndex("by_key", (q) => q.eq("key", args.revisionId))
      .unique();
    if (!revision) return fail("NOT_FOUND", "That revision does not exist.");
    const idea = await ctx.db.query("editorial_ideas")
      .withIndex("by_key", (q) => q.eq("key", revision.ideaId))
      .unique();
    if (idea?.origin === "manual" && revision.submissionKey?.startsWith("manual:supplied_")) {
      return ok({ kind: "supplied" as const });
    }
    if (!idea || idea.origin !== "engine") {
      return fail("PRECONDITION_FAILED", "Only a validated engine idea can run this policy.");
    }
    const record = await ctx.db.query("editorial_engine_records")
      .withIndex("by_ideaId", (q) => q.eq("ideaId", idea.key))
      .unique();
    if (!record) return fail("PRECONDITION_FAILED", "This idea has no pinned validated engine record.");
    return ok({
      kind: "engine" as const,
      slug: idea.slug,
      revision: {
        title: revision.title,
        markdown: revision.markdown,
        metadata: revision.metadata,
        sources: revision.sources,
        claims: revision.claims,
      },
      record: {
        recordHash: record.recordHash,
        recordJson: record.recordJson,
        envelopeJson: record.envelopeJson,
        manifestJson: record.manifestJson,
      },
      policyVersion: LIVE_POLICY_VERSION,
    });
  },
});

/** The write transaction rechecks actor, record, policy and artifact fences. */
export const commit = internalMutation({
  args: {
    revisionId: v.string(),
    expectedArtifactHash: v.string(),
    expectedRecordHash: v.string(),
    expectedBindingHash: v.string(),
    expectedPolicyVersion: v.string(),
    checks: v.array(checkValidator),
  },
  handler: async (ctx, args) => {
    const revision = await ctx.db.query("editorial_revisions")
      .withIndex("by_key", (q) => q.eq("key", args.revisionId))
      .unique();
    if (!revision) return fail("NOT_FOUND", "That revision does not exist.");
    const record = await ctx.db.query("editorial_engine_records")
      .withIndex("by_ideaId", (q) => q.eq("ideaId", revision.ideaId))
      .unique();
    if (
      !record ||
      record.recordHash !== args.expectedRecordHash ||
      await sha256Hex(record.recordJson) !== args.expectedRecordHash ||
      await sha256Hex(JSON.stringify([record.envelopeJson, record.manifestJson])) !== args.expectedBindingHash
    ) {
      return fail("PRECONDITION_FAILED", "The pinned research record changed. Run checks again.");
    }
    return (await commandRepository(ctx)).applyTrustedChecks(
      args.revisionId,
      args.expectedArtifactHash,
      args.expectedPolicyVersion,
      args.checks,
    );
  },
});

/** Recheck the exact saved artifact against its immutable private intake in one transaction. */
export const auditSupplied = internalMutation({
  args: { revisionId: v.string(), expectedArtifactHash: v.string() },
  handler: async (ctx, args) => {
    const session = await editorialSession(ctx);
    if (session.principal?.capability !== "editorial_admin") return fail("FORBIDDEN", "Editorial access is required.");
    const revision = await ctx.db.query("editorial_revisions")
      .withIndex("by_key", q => q.eq("key", args.revisionId)).unique();
    if (!revision) return fail("NOT_FOUND", "That revision does not exist.");
    const archive = await ctx.db.query("editorial_supplied_research")
      .withIndex("by_ideaId", q => q.eq("ideaId", revision.ideaId)).unique();
    if (!archive || revision.submissionKey !== `manual:${archive.submissionId}` ||
        archive.recordHash !== await sha256Hex(archive.recordJson)) {
      return fail("PRECONDITION_FAILED", "The supplied revision has no matching validated research archive.");
    }
    const { findings, sourceOutcomes } = suppliedReceipts(archive.recordJson);
    const sourcesMatch = revision.sources.length > 0 && revision.sources.every(source =>
      sourceOutcomes.some(receipt => receipt.url === source.url && receipt.status === "fetched") &&
      findings.some(f => f.sourceId === source.id && f.url === source.url && f.retrievedAt === source.retrievedAt &&
        f.excerpt.trim() === source.excerpt && f.context.trim() === source.context));
    const observed = revision.claims.filter(claim => claim.kind !== "assumed");
    const claimsMatch = observed.length > 0 && observed.every(claim =>
      claim.sourceIds.length > 0 && claim.sourceIds.every(id =>
        findings.some(f => f.sourceId === id && f.excerpt.trim() === claim.text)));
    const passed = sourcesMatch && claimsMatch && !revision.quarantine && !findExecutableMarkup(revision.markdown).length;
    return (await commandRepository(ctx)).applyTrustedChecks(revision.key, args.expectedArtifactHash, LIVE_POLICY_VERSION, [{
      id: SUPPLIED_RECEIPT_AUDIT, label: "Supplied source receipts and markup", category: "safety",
      severity: "blocker", outcome: passed ? "pass" : "fail", locations: [],
      message: passed ? null : "The revision has unsafe markup or evidence that differs from its saved receipts.",
      policyVersion: LIVE_POLICY_VERSION, evaluatedHash: args.expectedArtifactHash, evaluatedAt: new Date().toISOString(),
      producer: "engine",
    }]);
  },
});
