import { z } from "zod";

import { draftSchema, validateComposition } from "../../pain-engine/composition";
import { editorialSubmissionSchema } from "../contracts/submission";
import { submissionArtifactHash } from "../domain/artifact";
import { findExecutableMarkup } from "../domain/executable-markup";
import { canonicalJson, sha256Hex } from "../domain/hash";

const reviewInput = z.strictObject({
  packet: z.object({
    version: z.literal(1), id: z.string(), revision: z.number(), originalText: z.string(),
    queries: z.array(z.object({ query: z.string(), kind: z.string() })),
    sources: z.array(z.object({
      id: z.string(), url: z.string(), retrievedAt: z.string(),
      status: z.string(), reason: z.string().max(2000).optional(), text: z.string(),
    })).max(40),
    findings: z.array(z.object({
      id: z.string(), sourceId: z.string(), url: z.string(), excerpt: z.string(),
      context: z.string(), buyer: z.string(), job: z.string(), independenceGroup: z.string(), kind: z.string(),
    })),
    decision: z.object({ status: z.string(), reason: z.string() }),
  }),
  draft: draftSchema,
  critique: z.record(z.string(), z.json()),
});

/** Only excerpt-bearing receipts, hashes and authoring inputs enter the private database. */
export async function prepareSuppliedIntake(reviewJson: string) {
  if (Buffer.byteLength(reviewJson) > 8_000_000) throw new Error("Review packet exceeds the intake size limit.");
  const input = reviewInput.parse(JSON.parse(reviewJson));
  const composition = validateComposition(input.packet, input.draft, input.critique);
  if (findExecutableMarkup(composition.markdown).length) throw new Error("The draft contains executable markup.");
  const { title, slug, buyer, job, wedge, metadata, claims, sources, markdown } = composition;
  const originalText = composition.originalText;
  const briefHash = await sha256Hex(originalText.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " "));
  const envelope = editorialSubmissionSchema.parse({
    contractVersion: 1, submissionId: `supplied_${briefHash.slice(0, 48)}`, producer: "manual",
    mode: "live", engineRunId: null, engineContractVersion: null, artifactHash: "0".repeat(64), title,
    proposedSlug: slug, buyer, job, wedge, metadata, markdown, sources, claims,
    recommendation: "unknown", recommendationReasons: [], checks: [], legacy: null,
  });
  // Hash the canonical DTO. Text validators trim surrounding whitespace in
  // source contexts, so hashing the writer output can differ from the receiver.
  envelope.artifactHash = await submissionArtifactHash(envelope);
  const archivedSources = await Promise.all(input.packet.sources.map(async ({ text, ...receipt }) => ({
    ...receipt, retrievedTextHash: await sha256Hex(text),
  })));
  const archived = z.json().parse({ ...input, critique: composition.critique, packet: { ...input.packet, sources: archivedSources } });
  return {
    envelope: JSON.stringify(envelope),
    recordJson: canonicalJson(archived),
    summary: {
      originalText,
      assumptions: composition.assumptions,
      gaps: composition.gaps,
      contraryEvidence: composition.contraryEvidence,
      critique: composition.critique.objections.map((finding) => `${finding.location} · ${finding.severity}: ${finding.reason}. ${finding.change}`),
    },
  };
}
