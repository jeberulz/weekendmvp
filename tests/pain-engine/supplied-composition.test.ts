import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { describe, expect, test } from "vitest";
import { splitSections } from "../../lib/editorial/domain/structure";
import { measureContent } from "../../lib/editorial/domain/counts";
import { prepareSuppliedIntake } from "../../lib/editorial/engine/supplied-submission";
import {
  renderComposition,
  validateComposition,
  writerPacket,
} from "../../lib/pain-engine/composition";
import { compositionFixture } from "./fixtures/supplied-composition";
import { digest } from "../../lib/pain-engine/supplied";

describe("supplied article acceptance policy", () => {
  test("reader sections and prompts round-trip with no invented market measurements or price", () => {
    const { packet, draft, critique } = compositionFixture();
    const article = validateComposition(packet, draft, critique);
    expect(splitSections(article.markdown).blocks.map((s) => s.key)).toEqual([
      "problem",
      "solution",
      "competition",
      "business-model",
      "tech-stack",
      "prompts",
      "sources",
    ]);
    expect(measureContent(article.markdown).prompts).toBe(4);
    expect(article.markdown).toContain("Price unverified.");
    expect(article.markdown).toContain("$42 per shop per month.");
    expect(article.markdown).toContain(
      "Proposed test price: $20 per shop per month",
    );
    expect(
      article.sources.every((s) => s.verification.status === "unverified"),
    ).toBe(true);
    expect(article.contraryEvidence).toHaveLength(1);
    const paraphrase = {
      ...draft,
      buyer: "A different recipient",
      job: "A different workflow",
    };
    expect(renderComposition(packet, paraphrase)).toMatchObject({
      buyer: packet.findings[0].buyer,
      job: packet.findings[0].job,
    });
  });
  test("version 2 derives card values and attributed rationales from the same reviewed assessments", async () => {
    const { packet, draft, critique } = compositionFixture();
    const findingIds = [packet.findings[0].id];
    const rating = {
      score: 4,
      rationale: "A lead already checks proofs by hand.",
      findingIds,
    };
    const scorecard = {
      status: "rated",
      opportunity: { ...rating, score: 5 },
      pain: { ...rating, score: 7 },
      timing: rating,
      builder_confidence: { ...rating, score: 8 },
    };
    const revision = { ...draft, version: 2, scorecard };
    const article = renderComposition(packet, revision);
    expect(article.metadata.scores).toEqual({
      opportunity: 5,
      pain: 7,
      timing: 4,
      builder_confidence: 8,
    });
    expect(article.markdown).toContain("Editorial estimates");
    expect(article.markdown).toContain(
      "Pain 7/10. A lead already checks proofs by hand.",
    );
    expect(article.markdown).toContain(packet.findings[0].url);
    expect(article.claims.find((c) => c.id === "rating-pain")).toMatchObject({
      kind: "assumed",
      sourceIds: [packet.findings[0].sourceId],
      verification: { status: "not_applicable" },
    });
    const intake = await prepareSuppliedIntake(
      JSON.stringify({
        packet,
        draft: revision,
        critique: { ...critique, artifactHash: article.artifactHash },
      }),
    );
    const envelope = JSON.parse(intake.envelope);
    expect(envelope.metadata.scores).toEqual(article.metadata.scores);
    expect(envelope.claims).toContainEqual(
      expect.objectContaining({
        id: "rating-pain",
        kind: "assumed",
        sourceIds: [packet.findings[0].sourceId],
      }),
    );
    expect(intake.summary.assumptions).toContain(
      "Pain 7/10. A lead already checks proofs by hand.",
    );
    expect(envelope.markdown).toContain(
      article.claims.find((c) => c.id === "rating-pain")!.anchorText,
    );
    expect(() => validateComposition(packet, revision, critique)).toThrow(
      /different draft/,
    );
    expect(() =>
      renderComposition(packet, {
        ...revision,
        scorecard: {
          ...scorecard,
          timing: { ...rating, findingIds: ["unknown"] },
        },
      }),
    ).toThrow(/Unknown finding/);
    expect(() =>
      renderComposition(packet, {
        ...revision,
        metadata: { ...draft.metadata, scores: article.metadata.scores },
      }),
    ).toThrow(/raw metadata scores/);
    expect(() =>
      renderComposition(packet, {
        ...revision,
        scorecard: { ...scorecard, timing: undefined },
      }),
    ).toThrow();
    const unscored = renderComposition(packet, {
      ...revision,
      scorecard: {
        status: "unscored",
        reason: "No dated trigger for changing proof software.",
      },
    });
    expect(unscored.metadata.scores).toBeUndefined();
    expect(unscored.markdown).toContain("No dated trigger");
    expect(() =>
      renderComposition(packet, {
        ...draft,
        metadata: { ...draft.metadata, scores: article.metadata.scores },
      }),
    ).toThrow(/raw metadata scores/);
    const legacy = renderComposition(packet, draft);
    expect(legacy.markdown).not.toContain("Research ratings");
    expect(legacy.metadata.scores).toBeUndefined();
  });
  test("new compositions require rated confidence and an independent, section-bound depth review", async () => {
    const { packet, draft, critique } = compositionFixture();
    const rating = {
      score: 5,
      confidence: "moderate",
      rationale:
        "Two leads check proofs by hand; neither measured the time saved.",
      findingIds: packet.findings.slice(0, 2).map((f) => f.id),
    };
    const revision = {
      ...draft,
      version: 3,
      steps: [
        ...draft.steps,
        "If the revision is missing, pause signoff and ask the lead to reload the signed proof.",
      ],
      competitors: draft.competitors.map((c) => ({
        ...c,
        positioning:
          "A shop already reviewing revisions in the queue can keep its existing signoff routine.",
      })),
      pricing: {
        ...draft.pricing,
        rationale:
          "Assume a shop pays $20. If monthly support takes an hour at $25, that shop costs $5 more than it pays before hosting.",
        test: "Run for two weeks and proceed only if two of five shops pay to keep using the checker.",
      },
      stack: [
        "Compare uploaded plate proofs in SQLite; defer live press integration until a pilot shop pays.",
      ],
      scorecard: {
        status: "rated",
        opportunity: rating,
        pain: rating,
        timing: rating,
        builder_confidence: rating,
      },
    };
    const article = renderComposition(packet, revision);
    const depthEvidence = {
      buyerWorkaround: packet.findings[0].excerpt,
      workedCase: revision.steps[1],
      exceptionAndRecovery: revision.steps[2],
      incumbentTradeoff: revision.competitors[0].positioning,
      ownerEconomics: revision.pricing.rationale,
      pilotDecision: revision.pricing.test,
      weekendBoundary: revision.stack[0],
    };
    const current = {
      ...critique,
      version: 2,
      depthEvidence,
      artifactHash: article.artifactHash,
    };
    expect(article.markdown).toContain(
      "Confidence: moderate. [vendor0.example.org]",
    );
    const intake = await prepareSuppliedIntake(
      JSON.stringify({ packet, draft: revision, critique: current }),
    );
    expect(JSON.parse(intake.envelope).metadata.scores.timing).toBe(5);
    expect(() =>
      renderComposition(packet, {
        ...revision,
        scorecard: {
          ...revision.scorecard,
          timing: { ...rating, confidence: undefined },
        },
      }),
    ).toThrow();
    expect(() =>
      validateComposition(packet, revision, {
        ...critique,
        artifactHash: article.artifactHash,
      }),
    ).toThrow(/depth review/);
    for (const changes of [
      { pilotDecision: "Proceed because everybody liked the pilot." },
      { incumbentTradeoff: revision.pricing.test },
      { exceptionAndRecovery: depthEvidence.workedCase },
    ]) {
      expect(() =>
        validateComposition(packet, revision, {
          ...current,
          depthEvidence: { ...depthEvidence, ...changes },
        }),
      ).toThrow(/distinct reader-facing passage/);
    }
  });
  test("receipt and competitor mapping reject altered context, amount and source identity", () => {
    const { packet, draft } = compositionFixture();
    draft.competitors[0].positioning = "It costs $24 per year.";
    expect(() => renderComposition(packet, draft)).toThrow(/figures/);
    draft.competitors[0].positioning = "Compare the two.";
    draft.competitors[0].featureFindingId = "forged";
    expect(() => renderComposition(packet, draft)).toThrow(/Unknown finding/);
    packet.findings[0].context = "Unsupported text";
    expect(() => writerPacket(packet)).toThrow(/context/);
  });
  test("workflow nouns, the article rubric and hash pin can independently block promotion", () => {
    const { packet, draft, critique } = compositionFixture();
    critique.artifactHash = "0".repeat(64);
    expect(() => validateComposition(packet, draft, critique)).toThrow(
      /different draft/,
    );
    critique.artifactHash = renderComposition(packet, draft).artifactHash;
    critique.scores.evidence = 1;
    expect(() => validateComposition(packet, draft, critique)).toThrow(/hold/);
    draft.prompts[1].text =
      "Create a dashboard to run tasks.\nDone when: results appear.";
    expect(() => renderComposition(packet, draft)).toThrow(/domain terms/);
  });
  test("the opening cannot substitute two copies of a single report for the independent packet evidence", () => {
    const { packet, draft } = compositionFixture();
    const original = packet.findings[0];
    const url = "https://syndication.example.org/press";
    const source = { ...packet.sources[0], url, id: digest(url) };
    packet.sources.push(source);
    const copy = {
      ...original,
      url,
      sourceId: source.id,
      id: digest(source.id + "\n" + original.excerpt),
      independenceGroup: "mirror",
    };
    packet.findings.push(copy);
    draft.problem[1] = { kind: "observation", findingId: copy.id };
    draft.packetHash = writerPacket(packet).packetHash;
    expect(() => renderComposition(packet, draft)).toThrow(
      /Opening needs two independent/,
    );
  });
  test("independent reports, duplicate decisions and decisive outages stop drafts", () => {
    const { packet } = compositionFixture();
    packet.findings[1].independenceGroup = packet.findings[0].independenceGroup;
    expect(() => writerPacket(packet)).toThrow(/independent/);
    packet.sources[1].status = "unavailable";
    expect(() => writerPacket(packet)).toThrow(/retrieved source/);
    packet.decision.status = "possible-duplicate";
    expect(() => writerPacket(packet)).toThrow();
  });
  test("CLI binds a persisted writer pass, targeted repair and independent critique", () => {
    const { packet, draft: oldDraft, critique } = compositionFixture();
    const draft = {
      ...oldDraft,
      version: 2,
      scorecard: {
        status: "unscored",
        reason: "Source dates for timing are missing.",
      },
    };
    packet.originalText += " " + randomUUID();
    packet.id = digest(packet.originalText);
    draft.packetHash = writerPacket(packet).packetHash;
    const dir = path.join(process.cwd(), "tmp/pain-engine/supplied", packet.id);
    fs.mkdirSync(dir, { recursive: true });
    const save = (name: string, object: unknown) => {
      const file = path.join(dir, name + ".json");
      fs.writeFileSync(file, JSON.stringify(object));
      return file;
    };
    const run = (...args: string[]) =>
      JSON.parse(
        execFileSync(
          process.execPath,
          [
            "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON",
            "--experimental-strip-types",
            "scripts/pain-engine-compose.mjs",
            packet.id,
            ...args,
          ],
          { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
        ),
      );
    try {
      save("packet-00000002", packet);
      const writerPath = run("writer-prompt");
      expect(
        JSON.parse(fs.readFileSync(writerPath, "utf8")).schema.properties
          .scorecard,
      ).toBeDefined();
      expect(() =>
        run(
          "draft",
          save("obsolete", { ...oldDraft, packetHash: draft.packetHash }),
        ),
      ).toThrow();
      expect(() => run("draft", save("old-rated-policy", draft))).toThrow();
      expect(run("writer-prompt")).toBe(writerPath);
      // Simulate a packet whose immutable writer prompt predates version 3.
      const oldWriter = JSON.parse(fs.readFileSync(writerPath, "utf8"));
      oldWriter.version = "supplied-buyer-first-v2";
      oldWriter.instructions = "Previously issued instructions";
      fs.writeFileSync(writerPath, JSON.stringify(oldWriter));
      expect(run("writer-prompt")).toBe(writerPath);
      expect(JSON.parse(fs.readFileSync(writerPath, "utf8")).instructions).toBe(
        oldWriter.instructions,
      );
      const first = run("draft", save("writer", draft));
      expect(fs.existsSync(run("critic-prompt"))).toBe(true);
      const repair = {
        ...critique,
        artifactHash: first.artifactHash,
        verdict: "repair",
        objections: [
          {
            severity: "blocking",
            location: "pricing",
            findingId: null,
            reason: "Pilot needs a time limit.",
            change: "Specify the pilot duration.",
          },
        ],
      };
      run("critique", save("first-critique", repair));
      expect(() => run("review")).toThrow();
      draft.pricing.test += " Revisit the choice after a week.";
      const second = run("draft", save("repair", draft));
      expect(second.artifactHash).not.toBe(first.artifactHash);
      critique.artifactHash = second.artifactHash;
      run("critique", save("final-critique", critique));
      const imported = JSON.parse(fs.readFileSync(run("review").file, "utf8"));
      expect(
        validateComposition(imported.packet, imported.draft, imported.critique)
          .artifactHash,
      ).toBe(second.artifactHash);
      draft.title += " again";
      expect(() => run("draft", save("third", draft))).toThrow();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }, 30000);
});
