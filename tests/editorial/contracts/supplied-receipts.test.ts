import { describe, expect, test } from "vitest";
import { suppliedReceipts } from "../../../lib/editorial/domain/supplied-receipts";
import { compositionFixture } from "../../pain-engine/fixtures/supplied-composition";

describe("private source passages", () => {
  test("keeps each excerpt, context and use when findings share a single page", () => {
    const input = compositionFixture();
    const source = input.packet.sources[2];
    const price = input.packet.findings[5];
    price.sourceId = source.id;
    price.url = source.url;
    const outage = {
      ...source,
      id: "missing",
      url: "https://example.org/offline",
      status: "unavailable",
      reason: "HTTP 503",
    };
    const read = suppliedReceipts(
      JSON.stringify({
        ...input,
        packet: { ...input.packet, sources: [...input.packet.sources, outage] },
      }),
    );
    const onPage = read.findings.filter((f) => f.sourceId === source.id);
    expect(onPage.map((f) => [f.excerpt, f.usedIn])).toEqual([
      [
        "Proof Desk includes a plate proof reviewer.",
        ["Proof Desk comparison"],
      ],
      ["Proof Desk costs $42 per shop per month.", ["Proof Desk pricing"]],
    ]);
    expect(onPage[1].context).toBe(price.context);
    expect(read.sourceOutcomes).toHaveLength(input.packet.sources.length + 1);
    expect(read.sourceOutcomes).toContainEqual({
      url: outage.url,
      status: "unavailable",
      reason: "HTTP 503",
    });
  });
});
