import { describe, expect, test } from "vitest";
import { assess, digest, type Packet } from "../../lib/pain-engine/supplied";
import { writerPacket } from "../../lib/pain-engine/composition";

/*
 * Frozen, synthetic snapshots for the evidence decision. None of these
 * strings is a quotation from a customer. Run these separately from the
 * live pilot. An expected hold is a successful decision, never a draft.
 */
type Snapshot = [
  kind: "pain" | "alternative" | "contrary",
  text: string,
  group: string,
  job?: string,
];
type Case = {
  brief: string;
  buyer: string;
  job: string;
  snapshots: Snapshot[];
  decision?: "possible-duplicate" | "needs-clarification" | "needs-evidence";
  expected: "advance" | "hold";
};

const cases: Case[] = [
  {
    brief: "Summarize sender dispositions by mail domain",
    buyer: "Mail admin",
    job: "Review failed senders",
    snapshots: [
      [
        "pain",
        "I group rejected sender reports by domain in a sheet.",
        "admin A",
      ],
      [
        "pain",
        "I check each domain's sender dispositions before adjusting the policy.",
        "admin B",
      ],
    ],
    expected: "advance",
  },
  {
    brief: "Show trends from popular conversations",
    buyer: "Community moderator",
    job: "Decide what to moderate",
    snapshots: [
      [
        "alternative",
        "The dashboard counts replies across two platforms.",
        "vendor",
      ],
      ["alternative", "The leaderboard ranks posts by reactions.", "vendor"],
    ],
    expected: "hold",
  },
  {
    brief: "Compare plate proofs with press revisions",
    buyer: "Print lead",
    job: "Check proof revision",
    snapshots: [
      ["pain", "I sign the latest plate proof on paper.", "print lead A"],
      [
        "pain",
        "I review every corrected proof against the press queue.",
        "print lead B",
      ],
    ],
    expected: "advance",
  },
  {
    brief: "Unify rota notes from two forums",
    buyer: "Shift manager",
    job: "Review shift notes",
    snapshots: [
      ["pain", "I keep shift notes in a clipboard.", "same author"],
      [
        "pain",
        "I also described my shift clipboard on another forum.",
        "same author",
      ],
    ],
    expected: "hold",
  },
  {
    brief: "Verify a plate proof against its press revision",
    buyer: "Print lead",
    job: "Check proof revision",
    snapshots: [],
    decision: "possible-duplicate",
    expected: "hold",
  },
  {
    brief: "Compare impressions with signed print sheets",
    buyer: "Print lead",
    job: "Check proof revision",
    snapshots: [
      ["pain", "I check the signed sheet before press.", "lead A"],
      ["pain", "We compare press copies against the final signoff.", "lead B"],
    ],
    decision: "possible-duplicate",
    expected: "hold",
  },
  {
    brief: "Archive shipment labels",
    buyer: "Shop owner",
    job: "Find old labels",
    snapshots: [
      [
        "alternative",
        "Our label archive retains past shipments.",
        "software vendor",
      ],
    ],
    expected: "hold",
  },
  {
    brief: "Check freight quotes before dispatch",
    buyer: "Dispatcher",
    job: "Check a freight quote",
    snapshots: [
      ["pain", "I copy quotes into a dispatch sheet.", "dispatcher A"],
      [
        "pain",
        "I compare each carrier quote against the job sheet.",
        "dispatcher B",
      ],
      [
        "alternative",
        "Our freight quote reviewer supports manual comparison.",
        "vendor",
      ],
    ],
    expected: "advance",
  },
  {
    brief: "Review shift swaps before publishing the rota",
    buyer: "Shift lead",
    job: "Confirm swaps",
    snapshots: [
      ["pain", "I copy shift swap requests into our rota.", "lead A"],
      [
        "pain",
        "Our team checks the requested swap before updating the rota.",
        "lead B",
      ],
      [
        "contrary",
        "The existing rota app already handles our swaps.",
        "lead C",
      ],
    ],
    expected: "advance",
  },
  {
    brief: "Record client delivery handoffs",
    buyer: "Project lead",
    job: "Record handoff",
    snapshots: [
      ["pain", "I keep a delivery handoff diary.", "lead"],
      [
        "pain",
        "I check support response times.",
        "support",
        "Respond to support requests",
      ],
    ],
    expected: "hold",
  },
  {
    brief: "Check museum ticket exchanges",
    buyer: "Museum operator",
    job: "Review exchanges",
    snapshots: [],
    decision: "needs-evidence",
    expected: "hold",
  },
  {
    brief: "Review controlled orders",
    buyer: "Unknown",
    job: "Unknown",
    snapshots: [],
    decision: "needs-clarification",
    expected: "hold",
  },
];

describe("frozen supplied-brief research decisions", () => {
  for (const c of cases) {
    test(c.brief, () => {
      const sources = c.snapshots.map(([, text], i) => {
        const url = "https://example.org/record/" + i;
        return {
          id: digest(url),
          url,
          text,
          retrievedAt: "2026-11-29T00:00:00Z",
          status: "fetched" as const,
        };
      });
      const packet: Packet = {
        version: 1,
        revision: 1,
        id: digest(c.brief),
        originalText: c.brief,
        queries: [],
        sources,
        findings: [],
        decision: {
          status: "needs-evidence",
          reason: "Awaiting receipt assessment.",
        },
      };
      const run = () =>
        writerPacket(
          assess(packet, {
            findings: c.snapshots.map(
              ([kind, excerpt, independenceGroup, job], i) => ({
                kind,
                excerpt,
                independenceGroup,
                job: job ?? c.job,
                buyer: c.buyer,
                url: sources[i].url,
              }),
            ),
            decision: {
              status: c.decision ?? "ready-to-draft",
              reason: "Evaluate frozen receipts.",
            },
          }),
        );
      if (c.expected === "hold") expect(run).toThrow();
      else
        expect(run().findings.map((f) => f.excerpt)).toEqual(
          c.snapshots.map((s) => s[1]),
        );
    });
  }
});
