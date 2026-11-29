/// <reference types="vite/client" />

import { register as registerRateLimiter } from "@convex-dev/rate-limiter/test";
import { convexTest, type TestConvex } from "convex-test";
import { ratingAnnotationForRevision } from "./ratingAnnotations";
import { prepareSuppliedIntake } from "../../lib/editorial/engine/supplied-submission";
import { compositionFixture } from "../../tests/pain-engine/fixtures/supplied-composition";
import { renderComposition, writerPacket } from "../../lib/pain-engine/composition";
import { digest } from "../../lib/pain-engine/supplied";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { defaultIdeaFilter } from "../../lib/editorial/contracts/commands";
import type { CommandResult } from "../../lib/editorial/contracts/errors";
import { receiptSplitter } from "../../lib/editorial/fixtures/articles/catalog";
import { buildFixtureEnvelope } from "../../lib/editorial/fixtures/envelopes";
import { api, internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import schema from "../schema";

const modules = import.meta.glob("/convex/**/*.ts");

/*
 * The public editorial functions with real identities (WP46-E4c): who may
 * call them, what a refusal writes, and what the live environment refuses.
 * Functions run in convex-test, one transaction at a time.
 */

const OWNER_EMAIL = "owner@example.test";
const START = Date.parse("2026-10-01T09:00:00Z");
const MINUTE = 60 * 1000;

type Member = { userId: Id<"users">; sessionId: Id<"authSessions"> };

function code(result: CommandResult<unknown>): string {
  return result.ok ? "OK" : result.error.code;
}

function value<T>(result: CommandResult<T>): T {
  if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
  return result.value;
}

/**
 * An account as Convex Auth leaves it. Email-link sign-in and a Google
 * sign-in whose address Google verified both record a verified email; an
 * account without one can never be bound.
 */
async function member(t: TestConvex<typeof schema>, email: string, provider = "email", verified = true): Promise<Member> {
  return await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {
      email,
      ...(verified ? { emailVerificationTime: 1 } : {}),
      name: "Owner Name",
    });
    await ctx.db.insert("authAccounts", { userId, provider, providerAccountId: `${provider}-${email}` });
    const sessionId = await ctx.db.insert("authSessions", { userId, expirationTime: START + 30 * 24 * 60 * MINUTE });
    return { userId, sessionId };
  });
}

/** A fresh sign-in: Convex Auth creates a new session for it. */
async function signInAgain(t: TestConvex<typeof schema>, who: Member): Promise<Member> {
  const sessionId = await t.run(async (ctx) =>
    ctx.db.insert("authSessions", { userId: who.userId, expirationTime: Date.now() + 30 * 24 * 60 * MINUTE }),
  );
  return { ...who, sessionId };
}

function as(t: TestConvex<typeof schema>, who: Member | null) {
  return who ? t.withIdentity({ subject: `${who.userId}|${who.sessionId}`, issuer: "https://convex.test" }) : t;
}

async function world() {
  vi.stubEnv("SUPER_ADMIN_BOOTSTRAP_EMAIL", OWNER_EMAIL);
  const t = convexTest(schema, modules);
  registerRateLimiter(t);
  const owner = await member(t, OWNER_EMAIL);
  const customer = await member(t, "customer@example.test", "email");
  expect((await t.mutation(internal.admin.superAdmin.bootstrapOwner, {})).outcome).toBe("bound");
  const envelope = await buildFixtureEnvelope(receiptSplitter, {
    submissionId: "functions-sub-1",
    nowMs: START,
    policyVersion: "wp45-policy-test",
    producer: "engine",
    mode: "live",
  });
  const imported = value(
    await t.mutation(internal.editorial.service.importSubmission, {
      envelope: JSON.stringify(envelope),
      producer: "engine",
      authority: "none",
    }),
  );
  return { t, owner, customer, ...imported };
}

async function auditCount(t: TestConvex<typeof schema>) {
  return await t.run(async (ctx) => (await ctx.db.query("editorial_audit").take(500)).length);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(START);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("who may use the workspace", () => {
  test("the session check reveals the capability only to its holder", async () => {
    const { t, owner, customer } = await world();
    const nowMs = Date.now();
    expect(await t.query(api.editorial.reads.session, { nowMs })).toEqual({ signedIn: false, editor: null });
    expect(await as(t, customer).query(api.editorial.reads.session, { nowMs })).toEqual({ signedIn: true, editor: null });
    const mine = await as(t, owner).query(api.editorial.reads.session, { nowMs });
    expect(mine.editor).toMatchObject({
      displayName: "Owner Name",
      signInMethod: "email",
      email: OWNER_EMAIL,
      strongAuthFresh: true,
    });
  });

  test("every read refuses anonymous and customer callers without data", async () => {
    const { t, owner, customer, ideaId, revisionId } = await world();
    const nowMs = Date.now();
    const page = { cursor: null, pageSize: 10, nowMs };
    for (const [who, expected] of [
      [null, "UNAUTHENTICATED"],
      [customer, "FORBIDDEN"],
    ] as const) {
      const reader = as(t, who);
      const reads: CommandResult<unknown>[] = [
        await reader.query(api.editorial.reads.queueSummary, { nowMs }),
        await reader.query(api.editorial.reads.listIdeas, { filter: defaultIdeaFilter("library"), ...page }),
        await reader.query(api.editorial.reads.getIdea, { ideaId, nowMs }),
        await reader.query(api.editorial.reads.getRevision, { ideaId, revisionId, nowMs }),
        await reader.query(api.editorial.reads.listReleases, { filter: { group: "all", ideaId: null }, ...page }),
        await reader.query(api.editorial.reads.listTrash, page),
        await reader.query(api.editorial.reads.listActivity, { filter: { ideaId: null, outcome: null }, ...page }),
        await reader.query(api.editorial.reads.settings, { nowMs }),
      ];
      for (const result of reads) {
        expect(code(result)).toBe(expected);
        expect(JSON.stringify(result)).not.toContain(receiptSplitter.title);
      }
    }
    expect(code(await as(t, owner).query(api.editorial.reads.getIdea, { ideaId, nowMs }))).toBe("OK");
  });

  test("commands refuse outsiders; anonymous calls write nothing; customer refusals are recorded up to a limit", async () => {
    const { t, customer, ideaId, revisionId } = await world();
    const attempt = (who: Member | null) =>
      as(t, who).mutation(api.editorial.commands.setCandidateDecision, {
        ideaId,
        expectedVersion: 1,
        input: { decision: "accepted", rationale: "Forged" },
      });
    const before = await auditCount(t);
    for (let index = 0; index < 5; index += 1) expect(code(await attempt(null))).toBe("UNAUTHENTICATED");
    expect(await auditCount(t)).toBe(before);

    const others = [
      () => as(t, customer).mutation(api.editorial.commands.saveDraft, {
        ideaId,
        revisionId,
        baseVersion: 1,
        patch: { title: "Forged" },
        idempotencyKey: "forged-key-0001",
      }),
      () => as(t, customer).mutation(api.editorial.commands.trashIdea, { ideaId, expectedVersion: 1, reason: "Forged" }),
      () => as(t, customer).mutation(api.editorial.commands.prepareRelease, {
        revisionId,
        expectedLiveReleaseId: null,
        idempotencyKey: "forged-key-0002",
      }),
    ];
    for (const other of others) expect(code(await other())).toBe("FORBIDDEN");
    for (let index = 0; index < 25; index += 1) expect(code(await attempt(customer))).toBe("FORBIDDEN");
    const denied = await t.run(async (ctx) =>
      (await ctx.db.query("editorial_audit").withIndex("by_outcome", (q) => q.eq("outcome", "denied")).take(100)).length,
    );
    expect(denied).toBe(20);
    const idea = await t.run(async (ctx) =>
      ctx.db
        .query("editorial_ideas")
        .withIndex("by_key", (q) => q.eq("key", ideaId))
        .unique(),
    );
    expect(idea?.candidate.state).toBe("new");
    expect(idea?.title).toBe(receiptSplitter.title);
  });

  test("a refusal keeps a caller's ids only when they are well-formed", async () => {
    const { t, customer, ideaId } = await world();
    const oversized = "r".repeat(100_000);
    const refused = await as(t, customer).mutation(api.editorial.commands.markReviewed, {
      revisionId: oversized,
      reviewItemId: "section:problem",
      dependencyHash: "0".repeat(64),
      note: null,
    });
    expect(code(refused)).toBe("FORBIDDEN");
    expect(code(await as(t, customer).mutation(api.editorial.commands.trashIdea, { ideaId, expectedVersion: 1, reason: "Forged" }))).toBe(
      "FORBIDDEN",
    );
    const denied = await t.run(async (ctx) =>
      ctx.db
        .query("editorial_audit")
        .withIndex("by_outcome", (q) => q.eq("outcome", "denied"))
        .take(10),
    );
    expect(denied).toHaveLength(2);
    expect(denied[0].revisionId).toBeNull();
    expect(JSON.stringify(denied)).not.toContain("r".repeat(100));
    expect(denied[1].ideaId).toBe(ideaId);
  });

  test("a Google account binds once Google's verified email is recorded, and not before", async () => {
    vi.stubEnv("SUPER_ADMIN_BOOTSTRAP_EMAIL", "google-owner@example.test");
    const t = convexTest(schema, modules);
    registerRateLimiter(t);
    // Signed in before the Google mapping kept the verified-email claim.
    const owner = await member(t, "google-owner@example.test", "google", false);
    expect(await t.mutation(internal.admin.superAdmin.bootstrapOwner, {})).toEqual({
      outcome: "refused",
      reason: "no_verified_account",
    });
    // The next Google sign-in records it; bootstrap then binds that account.
    await t.run(async (ctx) => ctx.db.patch("users", owner.userId, { emailVerificationTime: 2 }));
    expect((await t.mutation(internal.admin.superAdmin.bootstrapOwner, {})).outcome).toBe("bound");
    const mine = await as(t, owner).query(api.editorial.reads.session, { nowMs: Date.now() });
    expect(mine.editor).toMatchObject({ signInMethod: "google" });

    // An email link later signed in to the same account: Google stays the
    // method used to confirm it's you.
    await t.run(async (ctx) =>
      ctx.db.insert("authAccounts", {
        userId: owner.userId,
        provider: "email",
        providerAccountId: "google-owner@example.test",
      }),
    );
    const linked = await as(t, owner).query(api.editorial.reads.session, { nowMs: Date.now() });
    expect(linked.editor).toMatchObject({ signInMethod: "google" });
  });

  test("forged identities are anonymous, and revocation ends access at the next request", async () => {
    const { t, owner, customer, ideaId } = await world();
    const nowMs = Date.now();
    const forged = t.withIdentity({ subject: `${owner.userId}|${customer.sessionId}`, issuer: "https://convex.test" });
    expect(code(await forged.query(api.editorial.reads.getIdea, { ideaId, nowMs }))).toBe("UNAUTHENTICATED");
    await t.mutation(internal.admin.superAdmin.revokeSuperAdmin, { reason: "Rotating the owner account" });
    expect(code(await as(t, owner).query(api.editorial.reads.getIdea, { ideaId, nowMs }))).toBe("FORBIDDEN");
    expect(await as(t, owner).query(api.editorial.reads.session, { nowMs })).toEqual({ signedIn: true, editor: null });
  });

  test("arguments are validated before any work", async () => {
    const { t, owner, ideaId, revisionId } = await world();
    await expect(
      as(t, owner).mutation(api.editorial.commands.saveDraft, {
        ideaId,
        revisionId,
        baseVersion: 1,
        // @ts-expect-error -- unknown patch field
        patch: { title: "x", approvedBy: "owner" },
        idempotencyKey: "invalid-key-0001",
      }),
    ).rejects.toThrow();
    await expect(
      as(t, owner).mutation(api.editorial.commands.approveRevision, {
        revisionId,
        artifactHash: "x",
        // @ts-expect-error -- the attestation must be literally true
        input: { attest: false, note: null },
      }),
    ).rejects.toThrow();
  });
});

describe("strong authentication is a recent sign-in", () => {
  test("a session older than ten minutes must sign in again before trash", async () => {
    const { t, owner, ideaId } = await world();
    vi.setSystemTime(START + 11 * MINUTE);
    const nowMs = Date.now();
    const stale = await as(t, owner).query(api.editorial.reads.session, { nowMs });
    expect(stale.editor?.strongAuthFresh).toBe(false);
    const version = value(await as(t, owner).query(api.editorial.reads.getIdea, { ideaId, nowMs })).idea.version;
    const refused = await as(t, owner).mutation(api.editorial.commands.trashIdea, { ideaId, expectedVersion: version, reason: "Parked" });
    expect(code(refused)).toBe("REAUTH_REQUIRED");

    const fresh = await signInAgain(t, owner);
    expect((await as(t, fresh).query(api.editorial.reads.session, { nowMs })).editor?.strongAuthFresh).toBe(true);
    const trashed = await as(t, fresh).mutation(api.editorial.commands.trashIdea, { ideaId, expectedVersion: version, reason: "Parked" });
    expect(code(trashed)).toBe("OK");
  });
});

describe("the live environment", () => {
  test("the owner can review imported work, while checks and publishing say they are not connected", async () => {
    const { t, owner, ideaId, revisionId } = await world();
    const nowMs = Date.now();
    const editor = as(t, owner);
    const queue = value(await editor.query(api.editorial.reads.listIdeas, { filter: defaultIdeaFilter("queue"), cursor: null, pageSize: 10, nowMs }));
    expect(queue.items.map((item) => item.id)).toEqual([ideaId]);
    expect(value(await editor.mutation(api.editorial.commands.setCandidateDecision, {
      ideaId,
      expectedVersion: 1,
      input: { decision: "accepted", rationale: "Worth editing" },
    })).version).toBe(2);
    const draftId = value(await editor.mutation(api.editorial.commands.createRevision, {
      ideaId,
      fromRevisionId: revisionId,
      idempotencyKey: "fork-key-0001",
    })).revisionId;
    let draft = value(await editor.query(api.editorial.reads.getRevision, { ideaId, revisionId: draftId, nowMs }));
    // Without a trusted receipt, the engine's verification was not trusted.
    expect(draft.sources.every((source) => source.verification.status === "unverified")).toBe(true);
    const saved = value(await editor.mutation(api.editorial.commands.saveDraft, {
      ideaId,
      revisionId: draftId,
      baseVersion: draft.version,
      patch: { title: "Receipt splitter, edited" },
      idempotencyKey: "save-key-0001",
    }));
    expect(saved.version).toBe(draft.version + 1);
    const conflict = await editor.mutation(api.editorial.commands.saveDraft, {
      ideaId,
      revisionId: draftId,
      baseVersion: draft.version,
      patch: { title: "Stale tab" },
      idempotencyKey: "save-key-0002",
    });
    expect(code(conflict)).toBe("VERSION_CONFLICT");
    draft = value(await editor.query(api.editorial.reads.getRevision, { ideaId, revisionId: draftId, nowMs }));
    const item = draft.reviewItems[0];
    expect(code(await editor.mutation(api.editorial.commands.markReviewed, {
      revisionId: draftId,
      reviewItemId: item.id,
      dependencyHash: item.dependencyHash,
      note: null,
    }))).toBe("OK");

    const checks = await editor.mutation(api.editorial.commands.runChecks, { revisionId: draftId, expectedArtifactHash: draft.hashes.artifact });
    expect(code(checks)).toBe("PRECONDITION_FAILED");
    expect(checks.ok ? "" : checks.error.message).toMatch(/authenticated engine audit/);
    const approval = await editor.mutation(api.editorial.commands.approveRevision, {
      revisionId: draftId,
      artifactHash: draft.hashes.artifact,
      input: { attest: true, note: null },
    });
    expect(code(approval)).toBe("APPROVAL_BLOCKED");
    const prepare = await editor.mutation(api.editorial.commands.prepareRelease, {
      revisionId: draftId,
      expectedLiveReleaseId: null,
      idempotencyKey: "prepare-key-0001",
    });
    expect(code(prepare)).toBe("PRECONDITION_FAILED");
    expect(prepare.ok ? "" : prepare.error.message).toMatch(/Publishing remains disabled/);

    const activity = value(await editor.query(api.editorial.reads.listActivity, {
      filter: { ideaId, outcome: null },
      cursor: null,
      pageSize: 3,
      nowMs,
    }));
    expect(activity.total).toBeNull();
    expect(activity.items).toHaveLength(3);
    expect(activity.items[0].ideaTitle).toBe("Receipt splitter, edited");
    const next = value(await editor.query(api.editorial.reads.listActivity, {
      filter: { ideaId, outcome: null },
      cursor: activity.nextCursor,
      pageSize: 50,
      nowMs,
    }));
    const seen = new Set([...activity.items, ...next.items].map((entry) => entry.id));
    expect(seen.size).toBe(activity.items.length + next.items.length);

    const settings = value(await editor.query(api.editorial.reads.settings, { nowMs }));
    expect(settings.mode).toBe("live");
    expect(settings.publishing.readiness).toBe("unavailable");
    expect(settings.capability.verified).toBe(true);
  });

  test("the owner can verify an unverified claim, and the editor authority round-trips", async () => {
    const { t, owner, ideaId, revisionId } = await world();
    const nowMs = Date.now();
    const editor = as(t, owner);
    value(
      await editor.mutation(api.editorial.commands.setCandidateDecision, {
        ideaId,
        expectedVersion: 1,
        input: { decision: "accepted", rationale: "Worth editing" },
      }),
    );
    const draft = value(await editor.query(api.editorial.reads.getRevision, { ideaId, revisionId, nowMs }));
    // The import trusted no receipt, so every material claim landed unverified.
    const claim = draft.claims.find((candidate) => candidate.verification.status === "unverified");
    expect(claim).toBeDefined();
    if (!claim) return;
    const verified = value(
      await editor.mutation(api.editorial.commands.verifyClaim, {
        revisionId,
        claimId: claim.id,
        note: "Checked against the source.",
      }),
    );
    expect(verified.claimId).toBe(claim.id);
    const after = value(await editor.query(api.editorial.reads.getRevision, { ideaId, revisionId, nowMs }));
    const stored = after.claims.find((candidate) => candidate.id === claim.id);
    expect(stored?.verification.status).toBe("verified");
    expect(stored?.verificationAuthority).toBe("editor");
    expect(stored?.verification.reason).toBe("Checked against the source.");
    // A second verification is refused; the claim is already verified.
    expect(
      code(
        await editor.mutation(api.editorial.commands.verifyClaim, {
          revisionId,
          claimId: claim.id,
          note: null,
        }),
      ),
    ).toBe("INVALID_TRANSITION");
  });

  test("the receiver refuses fixture envelopes and malformed JSON", async () => {
    const { t } = await world();
    const fixture = await buildFixtureEnvelope(receiptSplitter, {
      submissionId: "functions-fixture",
      nowMs: START,
      policyVersion: "wp45-policy-test",
      producer: "engine",
    });
    const refusedMode = await t.mutation(internal.editorial.service.importSubmission, {
      envelope: JSON.stringify(fixture),
      producer: "engine",
      authority: "none",
    });
    expect(code(refusedMode)).toBe("MODE_REJECTED");
    const malformed = await t.mutation(internal.editorial.service.importSubmission, {
      envelope: "{not json",
      producer: "engine",
      authority: "none",
    });
    expect(code(malformed)).toBe("INVALID_SUBMISSION");
  });

  test("operator controls are recorded and the worker seam ignores unknown releases", async () => {
    const { t, owner } = await world();
    const nowMs = Date.now();
    expect(await t.mutation(internal.editorial.service.setKillSwitch, { engaged: true, reason: "Incident drill" })).toEqual({
      engaged: true,
    });
    const settings = value(await as(t, owner).query(api.editorial.reads.settings, { nowMs }));
    expect(settings.publishing.killSwitchEngaged).toBe(true);
    expect(await t.mutation(internal.editorial.service.workerAdvance, {
      releaseId: "rel_unknown",
      report: { kind: "completed" },
    })).toEqual({ moved: false });
  });
});

describe("supplied research in the private review workspace", () => {
  test("persists once and lets the editor review and approve the exact artifact", async () => {
    const { t, owner, customer } = await world();
    const input = compositionFixture();
    // Real pages routinely have whitespace around the quote in its source context.
    input.packet.sources[0].text = "  " + input.packet.sources[0].text + "\n";
    input.packet.findings[0].context = input.packet.sources[0].text;
    input.draft.packetHash = writerPacket(input.packet).packetHash;
    input.critique.artifactHash = renderComposition(input.packet, input.draft).artifactHash;
    const ingest = (data: typeof input) => t.action(internal.editorial.ingest.importSuppliedDraft, {
      reviewJson: JSON.stringify(data),
    });
    const receipt = value(await ingest(input));
    const { ideaId, revisionId, artifactHash } = receipt;
    expect(receipt.outcome).toBe("created");
    expect(value(await ingest(input))).toEqual({ ...receipt, outcome: "duplicate" });
    const oldCritique = { ...input.critique, verdict: "hold" };
    await expect(ingest({ ...input, critique: oldCritique })).rejects.toThrow(/repair or an editorial hold/);
    // Same original input after a revised critique returns the original receipt.
    expect(value(await ingest({ ...input, critique: { ...input.critique, scores: {
      ...input.critique.scores, commercial: 2,
    } } }))).toEqual({ ...receipt, outcome: "existing_brief" });
    const nowMs = Date.now();
    const editor = as(t, owner);
    for (const caller of [t, as(t, customer)]) {
      expect((await caller.query(api.editorial.reads.getIdea, { ideaId, nowMs })).ok).toBe(false);
    }
    const detail = value(await editor.query(api.editorial.reads.getIdea, { ideaId, nowMs }));
    expect(detail.suppliedResearch).toMatchObject({ revisionId, artifactHash, originalText: input.packet.originalText });
    expect(detail.revisions).toHaveLength(1);
    expect(detail.idea.publication).toBe("never_published");
    value(await editor.mutation(api.editorial.commands.setCandidateDecision, {
      ideaId, expectedVersion: detail.idea.version, input: { decision: "accepted", rationale: "Reviewed the workflow." },
    }));
    const read = async () => value(await editor.query(api.editorial.reads.getRevision, { ideaId, revisionId, nowMs }));
    let revision = await read();
    expect(revision.hashes.artifact).toBe(artifactHash);
    expect(revision.sources.every(s => s.verificationAuthority === "none")).toBe(true);
    for (const claim of revision.claims.filter(c => c.kind !== "assumed")) {
      value(await editor.mutation(api.editorial.commands.verifyClaim, {
        revisionId, claimId: claim.id, note: "Checked the synthetic source.",
      }));
    }
    revision = await read();
    for (const item of revision.reviewItems) {
      value(await editor.mutation(api.editorial.commands.markReviewed, {
        revisionId, reviewItemId: item.id, dependencyHash: item.dependencyHash, note: null,
      }));
    }
    for (const issue of (await read()).issues.filter(i => i.resolvable && i.severity === "warning")) {
      value(await editor.mutation(api.editorial.commands.resolveIssue, {
        revisionId, issueId: issue.id, dependencyHash: issue.dependencyHash, note: "Reviewed the assumption.",
      }));
    }
    const approval = await editor.mutation(api.editorial.commands.approveRevision, {
      revisionId, artifactHash, input: { attest: true, note: null },
    });
    expect(approval).toMatchObject({ ok: true });
    expect(await t.run(ctx => ctx.db.query("editorial_public_pointers").take(1))).toHaveLength(0);
  }, 30_000);

  test("a reviewed replacement preserves prior receipts and creates exactly one private, unapproved revision", async () => {
    const { t, owner } = await world();
    const input = compositionFixture();
    const action = internal.editorial.ingest.importSuppliedDraft;
    const base = value(await t.action(action, { reviewJson: JSON.stringify(input) }));
    const rating = { score: 5, rationale: "The operator reports comparing each proof with the queue.", findingIds: [input.packet.findings[0].id] };
    const draft = { ...input.draft, version: 2, scorecard: {
      status: "rated", opportunity: rating, pain: rating, timing: rating, builder_confidence: rating,
    } };
    const reviewJson = JSON.stringify({ ...input, draft, critique: {
      ...input.critique, artifactHash: renderComposition(input.packet, draft).artifactHash,
    } });
    const reviewedArtifactHash = JSON.parse((await prepareSuppliedIntake(reviewJson)).envelope).artifactHash as string;
    const replacement = {
      ideaId: base.ideaId, baseRevisionId: base.revisionId, baseArtifactHash: base.artifactHash, reviewedArtifactHash,
    };
    const ratingAnnotation = { artifactHash: reviewedArtifactHash, confidenceByDimension: { timing: "low" as const } };
    const args = { reviewJson, replacement, ratingAnnotation };
    expect(code(await t.action(action, { ...args, replacement: { ...replacement, baseArtifactHash: "0".repeat(64) } }))).toBe("PRECONDITION_FAILED");
    await expect(t.action(action, { ...args, replacement: { ...replacement, ideaId: "idea_wrong" } })).rejects.toThrow(/does not match/);
    await expect(t.action(action, { ...args, replacement: { ...replacement, reviewedArtifactHash: base.artifactHash } })).rejects.toThrow(/does not match/);
    await expect(t.action(action, { ...args, ratingAnnotation: { ...ratingAnnotation, artifactHash: base.artifactHash } })).rejects.toThrow(/exact reviewed artifact/);
    await expect(t.action(action, { ...args, ratingAnnotation: { ...ratingAnnotation, confidenceByDimension: {} } })).rejects.toThrow(/exact reviewed artifact/);

    const saved = value(await t.action(action, args));
    expect(saved).toMatchObject({ outcome: "created", ideaId: base.ideaId, artifactHash: reviewedArtifactHash });
    expect(value(await t.action(action, args))).toEqual({ ...saved, outcome: "duplicate" });
    await expect(t.action(action, { ...args, ratingAnnotation: undefined })).rejects.toThrow(/different archived/);
    // A different packet cannot use the stale base even after another caller wins.
    const changed = { ...draft, title: "Print shop plate proof comparison" };
    const otherJson = JSON.stringify({ ...input, draft: changed, critique: {
      ...input.critique, artifactHash: renderComposition(input.packet, changed).artifactHash,
    } });
    const otherHash = JSON.parse((await prepareSuppliedIntake(otherJson)).envelope).artifactHash as string;
    expect(code(await t.action(action, { reviewJson: otherJson, replacement: { ...replacement, reviewedArtifactHash: otherHash } }))).toBe("PRECONDITION_FAILED");

    const editor = as(t, owner);
    for (const receipt of [base, saved]) {
      const { revisionId, artifactHash } = receipt;
      const view = value(await editor.query(api.editorial.reads.getRevision, { ideaId: base.ideaId, revisionId, nowMs: Date.now() }));
      expect(view.suppliedResearch).toMatchObject({ revisionId, artifactHash });
      expect(view.parentRevisionId).toBe(revisionId === base.revisionId ? null : base.revisionId);
      expect(view.approval).toBeNull();
      expect(view.checks).toHaveLength(0);
      value(await editor.action(api.editorial.checks.run, { revisionId, expectedArtifactHash: artifactHash }));
    }
    const detail = value(await editor.query(api.editorial.reads.getIdea, { ideaId: base.ideaId, nowMs: Date.now() }));
    expect(detail.revisions).toHaveLength(2);
    expect(detail.suppliedResearch?.artifactHash).toBe(reviewedArtifactHash);
    expect(detail.idea.publication).toBe("never_published");
    expect(await t.run(ctx => ctx.db.query("editorial_public_pointers").take(1))).toHaveLength(0);
    expect(await t.run(ctx => ctx.db.query("editorial_public_versions").take(1))).toHaveLength(0);
    expect(await t.run(ctx => ctx.db.query("editorial_supplied_research")
      .withIndex("by_revisionId", q => q.eq("revisionId", saved.revisionId)).unique())).toMatchObject({ ratingAnnotation });

    // The signed-in editor can fork and save scored content. The fork keeps
    // the source archive, while the supplemental rating belongs to the exact submission.
    const original = value(await editor.query(api.editorial.reads.getRevision, {
      ideaId: base.ideaId, revisionId: saved.revisionId, nowMs: Date.now(),
    }));
    const fork = value(await editor.mutation(api.editorial.commands.createRevision, {
      ideaId: base.ideaId, fromRevisionId: saved.revisionId, idempotencyKey: "fork-rated-revision",
      carry: { title: original.title, markdown: original.markdown, metadata: original.metadata },
    }));
    value(await editor.mutation(api.editorial.commands.saveDraft, {
      ideaId: base.ideaId, revisionId: fork.revisionId, baseVersion: 1, idempotencyKey: "save-rated-revision",
      patch: { metadata: { ...original.metadata, scores: { ...original.metadata.scores!, timing: 4 } } },
    }));
    const forkView = value(await editor.query(api.editorial.reads.getRevision, {
      ideaId: base.ideaId, revisionId: fork.revisionId, nowMs: Date.now(),
    }));
    expect(forkView.metadata.scores?.timing).toBe(4);
    expect(forkView.suppliedResearch?.revisionId).toBe(saved.revisionId);
    expect(forkView.hashes.artifact).not.toBe(reviewedArtifactHash);
    expect(await t.run(ctx => ratingAnnotationForRevision(ctx, fork.revisionId, forkView.hashes.artifact))).toBeNull();
    expect(await t.run(ctx => ratingAnnotationForRevision(ctx, saved.revisionId, forkView.hashes.artifact))).toBeNull();
    expect(await t.run(ctx => ratingAnnotationForRevision(ctx, saved.revisionId, reviewedArtifactHash))).toEqual(ratingAnnotation);
  });

  test("rollback audit binds the saved supplied evidence, caller and revision hash", async () => {
    const { t, owner, customer } = await world();
    const { revisionId, artifactHash } = value(await t.action(internal.editorial.ingest.importSuppliedDraft, {
      reviewJson: JSON.stringify(compositionFixture()),
    }));
    const editor = as(t, owner);
    const args = { revisionId, expectedArtifactHash: artifactHash };
    expect(code(await as(t, customer).action(api.editorial.checks.run, args))).toBe("FORBIDDEN");
    expect(code(await editor.action(api.editorial.checks.run, { ...args, expectedArtifactHash: "0".repeat(64) }))).toBe("STALE_REVIEW_TARGET");
    value(await editor.action(api.editorial.checks.run, args));
    const saved = await t.run(ctx => ctx.db.query("editorial_revisions")
      .withIndex("by_key", q => q.eq("key", revisionId)).unique());
    expect(saved?.checks).toMatchObject([{ id: "supplied-receipt-audit", outcome: "pass", evaluatedHash: artifactHash }]);
    await t.run(async ctx => {
      const row = saved!;
      await ctx.db.patch(row._id, { sources: row.sources.map((source, index) =>
        index === 0 ? { ...source, excerpt: "New wording outside the archived evidence." } : source) });
    });
    const { hashes } = value(await editor.query(api.editorial.reads.getRevision, {
      ideaId: saved!.ideaId, revisionId, nowMs: Date.now(),
    }));
    value(await editor.action(api.editorial.checks.run, { revisionId, expectedArtifactHash: hashes.artifact }));
    const changed = value(await editor.query(api.editorial.reads.getRevision, {
      ideaId: saved!.ideaId, revisionId, nowMs: Date.now(),
    }));
    expect(changed.checks).toMatchObject([{ id: "supplied-receipt-audit", outcome: "fail" }]);
    expect(changed.issues.some(issue => issue.id === "check:supplied-receipt-audit" && issue.severity === "blocker")).toBe(true);
    await t.run(async ctx => {
      const record = await ctx.db.query("editorial_supplied_research").unique();
      await ctx.db.patch(record!._id, { recordJson: "{}" });
    });
    expect(code(await editor.action(api.editorial.checks.run, args))).toBe("PRECONDITION_FAILED");
  });

  test("a different brief proposing the same slug recovers its own conflict receipt on retry", async () => {
    const { t } = await world();
    const input = compositionFixture();
    const call = () => t.action(internal.editorial.ingest.importSuppliedDraft, { reviewJson: JSON.stringify(input) });
    const first = value(await call());
    input.packet.originalText += " Research a second shop.";
    input.packet.id = digest(input.packet.originalText);
    input.draft.packetHash = writerPacket(input.packet).packetHash;
    input.critique.artifactHash = renderComposition(input.packet, input.draft).artifactHash;
    const next = value(await call());
    expect(next.outcome).toBe("slug_conflict");
    expect(next.ideaId).not.toBe(first.ideaId);
    expect(value(await call())).toEqual(next);
  });
});
