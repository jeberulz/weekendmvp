import {
  assess,
  digest,
  type Packet,
} from "../../../lib/pain-engine/supplied.ts";
import {
  writerPacket,
  renderComposition,
} from "../../../lib/pain-engine/composition.ts";

export function compositionFixture() {
  const originalText =
    "Help a print shop reconcile plate proofs against the press queue.";
  const buyer = "Print shop lead";
  const job = "Check plate proofs before a press run";
  const rows = [
    [
      "pain",
      "We mark corrected plate proofs on a clipboard before the press starts.",
    ],
    [
      "pain",
      "I reconcile each new plate proof against the press queue by hand.",
    ],
    ["alternative", "Proof Desk includes a plate proof reviewer."],
    ["alternative", "Queue Board shows a press queue."],
    ["alternative", "Plate Check archives plate proofs."],
    ["pricing", "Proof Desk costs $42 per shop per month."],
    ["contrary", "We catch corrections during our existing signoff meeting."],
  ] as const;
  const sources = rows.map(([kind, text], i) => {
    const url =
      "https://vendor" + (kind === "pricing" ? 2 : i) + ".example.org/doc/" + i;
    return {
      id: digest(url),
      url,
      status: "fetched" as const,
      retrievedAt: "2026-11-29T00:00:00Z",
      text,
    };
  });
  const initial: Packet = {
    version: 1,
    id: digest(originalText),
    revision: 2,
    originalText,
    queries: [],
    sources,
    findings: [],
    decision: { status: "needs-evidence", reason: "Review excerpts." },
  };
  const packet = assess(initial, {
    findings: rows.map(([kind, excerpt], i) => ({
      url: sources[i].url,
      kind,
      excerpt,
      buyer,
      job,
      independenceGroup: "publisher-" + i,
    })),
    decision: {
      status: "ready-to-draft",
      reason:
        "Two independent shop leads report checking corrected proofs before a run.",
    },
  });
  const ids = packet.findings.map((f) => f.id);
  const draft = {
    version: 1,
    packetHash: writerPacket(packet).packetHash,
    model: null,
    title: "A plate proof checker for print shops",
    slug: "plate-proof-checker",
    buyer,
    job,
    wedge: "Flag a corrected proof before press signoff.",
    workflowTerms: ["plate proof", "press queue"],
    metadata: {
      description: "Test a checker for corrected proofs before press signoff.",
      category: "b2b",
      buildTime: "12",
      revenueGoal: "1k-month",
      tools: ["cursor", "claude"],
      audiences: ["developers", "weekend-builders"],
      og: null,
      highlights: null,
    },
    problem: [
      { kind: "observation", findingId: ids[0] },
      { kind: "observation", findingId: ids[1] },
    ],
    solution: [
      {
        kind: "proposal",
        text: "Give a press lead the last approved proof and the proposed correction side by side.",
      },
    ],
    steps: [
      "Load a plate proof from a sample sheet.",
      "Compare its revision with the press queue before signoff.",
    ],
    competitors: ["Proof Desk", "Queue Board", "Plate Check"].map(
      (name, i) => ({
        name,
        featureFindingId: ids[i + 2],
        priceFindingId: i === 0 ? ids[5] : null,
        positioning:
          "Compare the demonstrated feature against a simulated press run.",
      }),
    ),
    pricing: {
      price: "$20",
      buyer,
      unit: "shop per month",
      rationale:
        "Test whether fewer reconciliation steps justify a monthly fee.",
      test: "Show a sample correction and ask the lead to choose between the checker and the clipboard.",
    },
    stack: ["Use SQLite to retain a proof revision and press signoff."],
    prompts: [
      {
        title: "Project Setup",
        text: "Create the plate proof checker.\nUse Supabase Auth for email login.\nCreate the signoff screen.\n- plates(id, press_id)\n- proofs(id, plate_id, revision)\n- presses(id, shop_id)\nDo not build: billing or press integration.\nDone when: a lead can sign in and view the sample plate.",
      },
      {
        title: "Core Feature",
        text: "Build plate proof comparison.\nRead the press queue.\nLoad proof A.\nCompare it with revision B.\nShow the changed proof.\nDone when: the stale plate proof is marked before signoff.",
      },
      {
        title: "Landing Page",
        text: "Show the press signoff example.\nName the buyer.\nShow proof A.\nShow the correction.\nAdd a pilot request.\nDone when: a lead can request a sample signoff.",
      },
      {
        title: "Branding Package",
        text: "Use a design or image tool to draw a proof stamp.\nDone when: the stamp stays legible on a printed proof.",
      },
    ],
    gaps: ["The frequency of plate corrections is unknown."],
  };
  const critique = {
    version: 1,
    model: null,
    artifactHash: renderComposition(packet, draft).artifactHash,
    verdict: "ready-for-review",
    scores: {
      buyer: 2,
      evidence: 2,
      differentiation: 1,
      commercial: 1,
      feasibility: 2,
      prompts: 2,
    },
    objections: [],
  };
  return { packet, draft, critique };
}
