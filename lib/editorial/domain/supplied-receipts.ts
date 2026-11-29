import { z } from "zod";
import { publicHttpUrlSchema } from "../contracts/primitives";

const archive = z.object({
  packet: z.object({
    findings: z.array(
      z.object({
        id: z.string(),
        sourceId: z.string(),
        excerpt: z.string(),
        context: z.string(),
        kind: z.string(),
        buyer: z.string(),
        job: z.string(),
      }),
    ),
    sources: z.array(
      z.object({
        id: z.string(),
        url: publicHttpUrlSchema,
        retrievedAt: z.string(),
        status: z.string(),
        reason: z.string().optional(),
      }),
    ),
  }),
  draft: z.object({
    problem: z.array(z.object({ findingId: z.string().optional() })),
    solution: z.array(z.object({ findingId: z.string().optional() })),
    competitors: z.array(
      z.object({
        name: z.string(),
        featureFindingId: z.string(),
        priceFindingId: z.string().nullable(),
      }),
    ),
  }),
});

/** The archive belongs to the imported revision, including when later edits change its claims. */
export function suppliedReceipts(recordJson: string) {
  const { packet, draft } = archive.parse(JSON.parse(recordJson));
  const bySource = new Map(packet.sources.map((source) => [source.id, source]));
  const findings = packet.findings.map((finding) => {
    const source = bySource.get(finding.sourceId);
    if (!source)
      throw new Error("A saved finding has no matching source document.");
    const usedIn = [];
    if (draft.problem.some((block) => block.findingId === finding.id))
      usedIn.push("The Problem");
    if (draft.solution.some((block) => block.findingId === finding.id))
      usedIn.push("The Solution");
    for (const competitor of draft.competitors) {
      if (competitor.featureFindingId === finding.id)
        usedIn.push(competitor.name + " comparison");
      if (competitor.priceFindingId === finding.id)
        usedIn.push(competitor.name + " pricing");
    }
    return {
      ...finding,
      url: source.url,
      retrievedAt: source.retrievedAt,
      usedIn,
    };
  });
  const sourceOutcomes = packet.sources.map((s) => ({
    url: s.url,
    status: s.status,
    reason: s.reason ?? null,
  }));
  return { findings, sourceOutcomes };
}
