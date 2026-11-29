import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, it } from "vitest";

import { listReviewRecords } from "../../lib/pain-engine/review";

it("the fixture CLI produces isolated, explicitly synthetic reviews", () => {
  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "pain-engine-e2e-"));
  try {
    // Isolate the simulated checkout too: a regression must never write to a
    // developer's real review queue while the regression test is running.
    const repo = path.join(sandbox, "repo");
    for (const file of ["scripts/pain-engine-run.mjs", "engine/pain/fixtures", "lib/pain-engine"]) {
      const dest = path.join(repo, file);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.cpSync(file, dest, { recursive: true });
    }
    execFileSync(process.execPath, [
      "--experimental-strip-types", "scripts/pain-engine-run.mjs", "--fixture", "--top", "2",
    ], { cwd: repo, env: { ...process.env, TMPDIR: sandbox, TEMP: sandbox, TMP: sandbox } });

    expect(listReviewRecords(repo)).toHaveLength(0);
    const outputs = fs.readdirSync(sandbox).filter((name) => name.startsWith("pain-engine-fixture-"));
    expect(outputs).toHaveLength(1);
    const records = listReviewRecords(path.join(sandbox, outputs[0]));
    expect(records).toHaveLength(2);
    for (const record of records) {
      expect(record.mode).toBe("fixture");
      expect(record.status).toBe("pending");
      expect(record.runCostUsd).toBe(0);
      expect(record.draft.mdx).toContain("## Sources");
      expect(record.draft.evidence.length).toBeGreaterThan(0);
    }
  } finally {
    fs.rmSync(sandbox, { recursive: true, force: true });
  }
});
