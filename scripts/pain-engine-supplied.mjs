#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { assess, collect, digest } from "../lib/pain-engine/supplied.ts";

import { loadReviewRecord } from "../lib/pain-engine/review.ts";
import { overlapHints } from "../lib/pain-engine/supplied-overlap.ts";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const root = path.join(repo, "tmp/pain-engine/supplied");
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: Object.fromEntries(
    ["brief", "id", "plan", "assessment", "slug"].map((key) => [
      key,
      { type: "string" },
    ]),
  ),
});
const [command] = positionals;
const commands = {
  start: ["brief"],
  "from-review": ["slug"],
  resume: ["id"],
  collect: ["id", "plan"],
  assess: ["id", "assessment"],
};

function input(file, limit) {
  if (!fs.statSync(file).isFile() || fs.statSync(file).size > limit)
    throw new Error("Expected a bounded input file.");
  return fs.readFileSync(file, "utf8");
}

function mainDir(id) {
  if (!/^[a-f0-9]{24}$/.test(id)) throw new Error("Invalid intake ID.");
  return path.join(root, id);
}

function latest(dir) {
  const snapshots = fs
    .readdirSync(dir)
    .filter((s) => /^packet-\d{8}\.json$/.test(s))
    .sort();
  return snapshots.length ? path.join(dir, snapshots.at(-1)) : null;
}

function save(dir, packet) {
  const file = path.join(
    dir,
    "packet-" + String(packet.revision).padStart(8, "0") + ".json",
  );
  const temp = path.join(dir, randomUUID() + ".tmp");
  fs.writeFileSync(temp, JSON.stringify(packet, null, 2), {
    flag: "wx",
    mode: 0o600,
  });
  try {
    // An immutable hard link publishes all bytes or none. Concurrent writers
    // from the same base revision cannot overwrite each other's work.
    fs.linkSync(temp, file);
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    if (packet.revision !== 1)
      throw new Error(
        "Packet changed concurrently. Resume and retry using the latest receipts.",
      );
  } finally {
    fs.unlinkSync(temp);
  }
  return file;
}

function selectedDiscovery(slug) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))
    throw Error("Supply the slug of the selected discovery record.");
  const record = loadReviewRecord(repo, slug);
  if (
    record.slug !== slug ||
    record.mode !== "live" ||
    record.status !== "approved"
  )
    throw Error("Select an approved live discovery brief before composing it.");
  if (record.submission)
    throw Error(
      "Resume the existing prepared or submitted editorial artifact.",
    );
  return {
    originalText: [
      record.publishOverrides?.title ?? record.draft.title,
      record.cluster.label,
      `Discovery brief: ${slug}`,
    ].join("\n"),
    discovery: {
      slug,
      sourceUrls: [...new Set(record.cluster.findings.map((f) => f.url))],
    },
  };
}

async function run() {
  const required = Object.hasOwn(commands, command) && commands[command];
  if (
    positionals.length !== 1 ||
    !required ||
    Object.keys(values).length !== required.length ||
    required.some((key) => !values[key])
  )
    throw new Error(
      "Use start --brief FILE, from-review --slug SLUG, resume --id ID, collect --id ID --plan FILE, or assess --id ID --assessment FILE.",
    );
  let file;
  if (command === "start" || command === "from-review") {
    const seed =
      command === "from-review"
        ? selectedDiscovery(values.slug)
        : { originalText: input(values.brief, 16_384) };
    const { originalText } = seed;
    if (!originalText.trim()) throw new Error("Supply a title or paragraph.");
    const id = digest(originalText);
    const dir = mainDir(id);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    file =
      latest(dir) ??
      save(dir, {
        version: 1,
        id,
        revision: 1,
        ...seed,
        policyVersion: "supplied-research-v1",
        overlaps: overlapHints(repo, root, id, originalText).filter(
          (hint) =>
            hint.origin !== "discovery-queue" ||
            hint.id !== seed.discovery?.slug,
        ),
        queries: [],
        sources: [],
        findings: [],
        decision: {
          status: "needs-evidence",
          reason:
            "Supply public accounts of this buyer's current workaround and evidence about alternatives.",
        },
      });
  } else {
    const dir = mainDir(values.id);
    file = latest(dir);
    if (!file) throw new Error("No saved packet.");
    if (command !== "resume") {
      const packet = JSON.parse(fs.readFileSync(file, "utf8"));
      const updated =
        command === "assess"
          ? assess(packet, JSON.parse(input(values.assessment, 150_000)))
          : await collect(packet, JSON.parse(input(values.plan, 50_000)));
      if (JSON.stringify(packet) !== JSON.stringify(updated))
        file = save(dir, { ...updated, revision: packet.revision + 1 });
    }
  }
  const { id, revision, decision } = JSON.parse(fs.readFileSync(file, "utf8"));
  console.log(JSON.stringify({ id, path: file, revision, decision }));
}
run().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
