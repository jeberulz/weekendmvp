import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import {
  collect,
  assess,
  digest,
  type Packet,
} from "../../lib/pain-engine/supplied.ts";

const originalText = "A mobile farrier coordinating hoof-care appointments";
const initial: Packet = {
  version: 1,
  id: digest(originalText),
  originalText,
  revision: 1,
  queries: [],
  sources: [],
  findings: [],
  decision: { status: "needs-evidence", reason: "Find farriers." },
};
const plan = {
  queries: [{ kind: "pain", query: "farrier appointment calendar" }],
  pages: ["one", "two", "popular"].map((host) => ({
    url: `https://${host}.example/`,
  })),
};
const quotes = [
  "I call each stable about hoof-care appointments.",
  "I keep farrier bookings on paper.",
  "A popular game review.",
];
const buyerJob = { kind: "pain", buyer: "farrier", job: "book visits" };

describe("supplied research receipts", () => {
  it.each([
    "https://name:password@site.example/",
    "https://internal.local/",
    "file:///etc",
    "https://site.example/?access_token=private",
  ])("rejects unsafe URLs before fetching or saving any page", async (url) => {
    let requests = 0;
    await expect(
      collect(
        initial,
        { ...plan, pages: [...plan.pages, { url }] },
        async () => {
          requests++;
          throw Error("Unexpected request.");
        },
      ),
    ).rejects.toThrow();
    expect(requests).toBe(0);
  });
  it("retains only selected, exact observations and resumes without refetching completed pages", async () => {
    const packet = await collect(initial, plan, async (url) => ({
      id: digest(url),
      url,
      status: "fetched",
      retrievedAt: "2026-11-29",
      text: quotes[plan.pages.findIndex((page) => page.url === url)],
    }));
    const findings = packet.sources.slice(0, 2).map((source, i) => ({
      ...buyerJob,
      url: source.url,
      excerpt: quotes[i],
      independenceGroup: String(i),
    }));
    const decision = {
      status: "ready-to-draft",
      reason: "Two working farriers describe manual booking.",
    };
    const result = assess(packet, { findings, decision });
    expect(result.findings.map((f) => f.excerpt)).toEqual(quotes.slice(0, 2));
    expect(
      await collect(result, plan, async () => {
        throw new Error("unexpected fetch");
      }),
    ).toBe(result);
    for (const changed of [
      { excerpt: "I love this product." },
      { job: "sell saddles" },
      { independenceGroup: "0" },
      { kind: "pricing" },
    ]) {
      expect(() =>
        assess(packet, {
          decision,
          findings: [findings[0], { ...findings[1], ...changed }],
        }),
      ).toThrow();
    }
  });
});

describe("supplied idea CLI", () => {
  let sandbox: string;
  const cli = (...args: string[]) =>
    JSON.parse(
      execFileSync(
        process.execPath,
        [
          "--experimental-strip-types",
          "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON",
          path.join(sandbox, "scripts/pain-engine-supplied.mjs"),
          ...args,
        ],
        { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
      ),
    );
  function file(name: string, text: string) {
    const dest = path.join(sandbox, name);
    fs.writeFileSync(dest, text);
    return dest;
  }
  beforeAll(() => {
    sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "supplied-cli-"));
    fs.mkdirSync(path.join(sandbox, "scripts"));
    fs.copyFileSync(
      "scripts/pain-engine-supplied.mjs",
      path.join(sandbox, "scripts/pain-engine-supplied.mjs"),
    );
    fs.symlinkSync(path.resolve("lib"), path.join(sandbox, "lib"));
    fs.mkdirSync(path.join(sandbox, "content/ideas"), { recursive: true });
    file("content/ideas/stable-bookings.mdx", "Farrier appointment calendar");
  });
  afterAll(() => fs.rmSync(sandbox, { recursive: true, force: true }));
  it("resumes an approved discovery as a research lead with its original source links", () => {
    const slug = "plate-proof-example";
    const dir = "engine/pain/review";
    fs.mkdirSync(path.join(sandbox, dir), { recursive: true });
    const record = {
      slug,
      mode: "live",
      status: "approved",
      draft: { title: "Plate proofs" },
      cluster: {
        label: "Signoff during a press run",
        findings: [{ url: "https://print.example/proofs" }],
      },
    };
    const select = () => cli("from-review", "--slug", slug);
    const store = (overrides: object) =>
      file(
        dir + "/" + slug + ".json",
        JSON.stringify({ ...record, ...overrides }),
      );
    store({});
    const result = select();
    expect(select()).toEqual(result);
    expect(JSON.parse(fs.readFileSync(result.path, "utf8"))).toMatchObject({
      discovery: { slug, sourceUrls: ["https://print.example/proofs"] },
      decision: { status: "needs-evidence" },
      findings: [],
    });
    for (const override of [
      { status: "pending" },
      { status: "rejected" },
      { mode: "fixture" },
      { submission: { status: "prepared" } },
    ]) {
      store(override);
      expect(select).toThrow();
    }
  });
  it("runs start, collection, hold, restart and resume through the CLI in an isolated queue", () => {
    const text = originalText + "\n";
    const brief = file("original.txt", text);
    const started = cli("start", "--brief", brief);
    expect(JSON.parse(fs.readFileSync(started.path, "utf8")).originalText).toBe(
      text,
    );
    const collection = file(
      "plan.json",
      JSON.stringify({
        ...plan,
        pages: [{ url: "https://www.reddit.com/r/example" }],
      }),
    );
    const collected = cli("collect", "--id", started.id, "--plan", collection);
    const receipt = JSON.parse(fs.readFileSync(collected.path, "utf8"));
    expect(receipt.sources[0].status).toBe("skipped");
    const decision = {
      status: "needs-evidence",
      reason: "No working farrier supplied a retrievable account.",
    };
    const assessment = file(
      "assessment.json",
      JSON.stringify({ decision, findings: [] }),
    );
    const held = cli("assess", "--id", started.id, "--assessment", assessment);
    expect(held.decision).toEqual(decision);
    expect(cli("resume", "--id", started.id)).toEqual(held);
    expect(cli("start", "--brief", brief)).toEqual(held);
    expect(() => cli("resume", "--id", "../outside")).toThrow();
    expect(fs.existsSync(started.path)).toBe(true);
  }, 15_000);
});
