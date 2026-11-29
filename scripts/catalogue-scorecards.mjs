#!/usr/bin/env node
import { isDeepStrictEqual } from "node:util";
import { ConvexHttpClient } from "convex/browser";
import { execFileSync, spawnSync } from "node:child_process";
import {
  appendFile,
  mkdir,
  readFile,
  rename,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import {
  AssessmentFailure,
  assessIdea,
  sha,
} from "../lib/catalogue-scorecards/assessment.mjs";
import { SYNTHESIS_MODEL } from "../lib/engine/providers/pricing.ts";
import { verifyScorecardPage } from "../lib/catalogue-scorecards/verify-page.mjs";
import { budgetedModel } from "../lib/catalogue-scorecards/model.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const { positionals, values: opts } = parseArgs({
  allowPositionals: true,
  options: {
    deployment: { type: "string" },
    oidc: { type: "boolean" },
    out: { type: "string" },
    limit: { type: "string" },
    "max-usd": { type: "string" },
    slugs: { type: "string" },
    plan: { type: "string" },
    "run-id": { type: "string" },
  },
});
const command = positionals[0];
if (
  !["inventory", "plan", "apply", "canary", "rollback", "auto"].includes(
    command,
  ) ||
  positionals.length !== 1
) {
  throw Error("Expected inventory, plan, canary, apply, auto or rollback.");
}
const deployment = opts.deployment;
if (
  !deployment ||
  !/^[a-z][a-z0-9-]+$/.test(deployment) ||
  ["prod", "dev", "vibrant-jackal-308"].includes(deployment)
)
  throw Error("Specify the exact deployment name.");
const out = path.resolve(opts.out ?? "tmp/catalogue-scorecards");
const planFile = path.resolve(opts.plan ?? path.join(out, "plan.json"));
const maxUsd = Number(opts["max-usd"] ?? 0);
const limit = Number(opts.limit ?? (command === "auto" ? 8 : 1000));
if (
  !Number.isFinite(maxUsd) ||
  maxUsd < 0 ||
  !Number.isInteger(limit) ||
  limit < 1
)
  throw Error("Invalid limit or model budget.");
const allowedSlugs = opts.slugs?.split(",");
if (allowedSlugs?.some((s) => !/^([a-z0-9]+-)*[a-z0-9]+$/.test(s)))
  throw Error("Invalid idea slug.");
if (
  opts["run-id"] &&
  (command !== "rollback" ||
    !allowedSlugs?.length ||
    !/^[A-Za-z0-9:_./-]{1,128}$/.test(opts["run-id"]))
) {
  throw Error("Rollback by run ID requires an exact run ID and --slugs.");
}
const prod = "first-squirrel-244";
const keyDeployment = process.env.CONVEX_DEPLOY_KEY?.split("|")[0];
if (keyDeployment && !keyDeployment.endsWith(":" + deployment))
  throw Error("Deployment credential does not match requested target.");
if (opts.oidc && deployment !== prod)
  throw Error("Hosted worker targets the live WeekendMVP catalogue.");
await mkdir(out, { recursive: true, mode: 0o700 });

async function save(file, data) {
  const tmp = file + "." + process.pid + ".tmp";
  await writeFile(tmp, JSON.stringify(data, null, 2) + "\n", { mode: 0o600 });
  await rename(tmp, file);
}
async function request(operation, args) {
  if (!opts.oidc) {
    const json = JSON.stringify(args);
    if (Buffer.byteLength(json) > 115000)
      throw Error("Operator batch exceeds the CLI argument budget.");
    const raw = spawnSync(
      path.join(root, "node_modules/.bin/convex"),
      [
        "run",
        "--deployment",
        deployment,
        "catalogueScorecards:" + operation,
        json,
      ],
      {
        cwd: root,
        encoding: "utf8",
        maxBuffer: 8_000_000,
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    if (raw.status !== 0)
      throw Error(
        "Convex " +
          operation +
          " failed on " +
          deployment +
          ". No further operations attempted.",
      );
    return JSON.parse(raw.stdout);
  }
  if (operation === "rollback")
    throw Error("Rollback requires the scoped operator CLI.");
  const url = new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);
  url.searchParams.set("audience", "weekendmvp-catalogue-scorecards");
  const jwt = await fetch(url, {
    headers: {
      Authorization: "Bearer " + process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN,
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!jwt.ok) throw Error("GitHub did not issue the workflow identity.");
  const response = await fetch(
    "https://first-squirrel-244.eu-west-1.convex.site/catalogue-scorecards/" +
      operation,
    {
      method: "POST",
      headers: {
        authorization: "Bearer " + (await jwt.json()).value,
        "content-type": "application/json",
      },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(100000),
    },
  );
  if (!response.ok)
    throw Error("Catalogue " + operation + " returned HTTP " + response.status);
  return response.json();
}
async function inventory() {
  const rows = [];
  let cursor = null;
  do {
    const page = await request("inventory", { cursor, limit: 12 });
    rows.push(...page.items);
    cursor = page.cursor;
    if (!page.done && !cursor) throw Error("Unreadable catalogue cursor.");
  } while (cursor);
  return rows;
}
const summary = (list) =>
  Object.fromEntries(
    [...new Set(list.map((x) => x.status))].map((s) => [
      s,
      list.filter((x) => x.status === s).length,
    ]),
  );
async function buildPlan() {
  const all = await inventory();
  const now = Date.now();
  const rows = all.map((row) => ({
    ...row,
    status: row.preserve
      ? "preserved"
      : row.ratingContext?.method === "catalogue" &&
          !row.stale &&
          row.ratingContext.rubricVersion === "catalogue-v1" &&
          now - row.ratingContext.assessedAt < (row.scores ? 90 : 14) * 86400000
        ? "current"
        : "due",
  }));
  const inventoryReport = rows.map(
    ({
      slug,
      source,
      inputHash,
      stateHash,
      bodyHash,
      bodyMode,
      scores,
      ratingContext,
      status,
    }) => ({
      slug,
      source,
      inputHash,
      stateHash,
      bodyHash,
      bodyMode,
      scores,
      method: ratingContext?.method ?? null,
      status,
    }),
  );
  await save(path.join(out, "inventory.json"), {
    deployment,
    checkedAt: now,
    items: inventoryReport,
  });
  console.log("Inventory", JSON.stringify(summary(inventoryReport)));
  if (command === "inventory") return;
  const model = budgetedModel(
    maxUsd,
    opts.oidc ? (args) => request("model", args) : null,
  );
  const useModel =
    maxUsd > 0 && (opts.oidc || Boolean(process.env.OPENAI_API_KEY?.trim()));
  const plan = {
    version: 1,
    deployment,
    runId: "catalogue-" + now + "-" + process.pid,
    checkedAt: now,
    model: useModel ? SYNTHESIS_MODEL : null,
    rubric: "catalogue-v1",
    items: [],
    decisions: [],
  };
  // Rotate repeatedly deferred rows across unattended runs. Unchanged accepted
  // rows leave the due set until the underlying input or freshness changes.
  const due = rows.filter(
    (row) =>
      row.status === "due" &&
      (!allowedSlugs || allowedSlugs.includes(row.slug)),
  );
  if (command === "auto")
    due.sort((a, b) =>
      sha(Math.floor(now / (6 * 60 * 60 * 1000)) + a.slug).localeCompare(
        sha(Math.floor(now / (6 * 60 * 60 * 1000)) + b.slug),
      ),
    );
  for (const row of due.slice(0, limit)) {
    if (!/^([a-z0-9]+-)*[a-z0-9]+$/.test(row.slug))
      throw Error("Unexpected catalogue slug.");
    let body = row.body;
    if (row.bodyMode === "mdx") {
      try {
        body = await readFile(
          path.join(root, "content/ideas", row.slug + ".mdx"),
          "utf8",
        );
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
        body = null;
      }
    }
    let result;
    if (typeof body !== "string" || sha(body) !== row.bodyHash)
      result = {
        status: "deferred",
        reason: "Working copy differs from deployed article.",
      };
    else {
      let record = null;
      try {
        record = JSON.parse(
          await readFile(
            path.join(root, "engine/records", row.slug + ".json"),
            "utf8",
          ),
        );
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
      try {
        result = await assessIdea({
          idea: row,
          body,
          record,
          model: useModel ? model.complete : null,
        });
      } catch (error) {
        // Operational errors must never erase earlier estimates.
        result = {
          status: "deferred",
          reason: error.message?.includes("budget exhausted")
            ? "Run model budget exhausted."
            : error instanceof AssessmentFailure
              ? error.message
              : "Evidence or model verification unavailable. Retry required.",
        };
        console.warn(row.slug, result.reason);
      }
    }
    plan.decisions.push({
      slug: row.slug,
      status: result.status,
      reason: result.reason ?? result.assessment?.withheldReason ?? null,
      verification: result.verification ?? "deferred",
      sources: result.sources ?? [],
    });
    if (result.status === "deferred")
      console.warn("Deferred", row.slug, result.reason);
    if (result.assessment)
      plan.items.push({
        slug: row.slug,
        inputHash: row.inputHash,
        stateHash: row.stateHash,
        assessment: result.assessment,
        evidence: result.evidence,
      });
    if (result.reason === "Run model budget exhausted.") break;
  }
  plan.reservedOrSpentUsd = model.spent();
  await save(planFile, plan);
  console.log(
    "Plan",
    JSON.stringify(summary(plan.decisions)),
    "USD",
    model.spent().toFixed(4),
    planFile,
  );
  return plan;
}
async function publicRow(slug) {
  if (deployment === prod) {
    const client = new ConvexHttpClient(
      "https://first-squirrel-244.eu-west-1.convex.cloud",
    );
    return client.query("ideas:bySlug", { slug });
  }
  return JSON.parse(
    execFileSync(
      path.join(root, "node_modules/.bin/convex"),
      [
        "run",
        "--deployment",
        deployment,
        "ideas:bySlug",
        JSON.stringify({ slug }),
      ],
      { cwd: root, encoding: "utf8" },
    ),
  );
}
async function verifyViews(row) {
  const served = await publicRow(row.slug);
  const views = [served, row.readerCheck?.member, row.readerCheck?.public];
  if (
    views.some(
      (view) =>
        !view ||
        !isDeepStrictEqual(view.scores ?? null, row.scores) ||
        !isDeepStrictEqual(view.ratingContext ?? null, row.ratingContext),
    )
  ) {
    throw Error(
      "Public/member scorecard disagreement for " +
        row.slug +
        ". Remaining writes stopped.",
    );
  }
}
async function priorCanaries() {
  const previous = (await inventory()).filter(
    (row) => row.ratingContext?.method === "catalogue" && !row.stale,
  );
  for (let i = 0; i < previous.length; i += 8) {
    await Promise.all(
      previous.slice(i, i + 8).map(async (row) => {
        await verifyViews(row);
        if (deployment === prod)
          await verifyScorecardPage(row.slug, {
            scores: row.scores,
            ratings: row.ratingContext.ratings,
            withheldReason: row.ratingContext.withheldReason,
          });
      }),
    );
  }
}
async function activate(plan) {
  if (
    plan.version !== 1 ||
    plan.deployment !== deployment ||
    !Array.isArray(plan.items)
  )
    throw Error("Plan does not match this target.");
  const selected = plan.items.filter(
    (i) => !allowedSlugs || allowedSlugs.includes(i.slug),
  );
  if (command !== "rollback" && selected.length) {
    if (deployment === prod) await verifyScorecardPage(selected[0].slug);
    await priorCanaries();
  }
  const canaries = [];
  if (command !== "rollback")
    for (const i of [
      selected.find((i) => i.assessment.scores),
      selected.find((i) => !i.assessment.scores),
      ...selected,
    ]) {
      if (i && !canaries.includes(i) && canaries.length < 3) canaries.push(i);
    }
  const batches =
    command === "rollback"
      ? selected
      : [
          ...canaries,
          ...(command === "canary"
            ? []
            : selected.filter((i) => !canaries.includes(i))),
        ];
  const receipts = [];
  for (let index = 0; index < batches.length; index++) {
    const item = batches[index];
    const args =
      command === "rollback"
        ? { runId: plan.runId, slugs: [item.slug] }
        : { runId: plan.runId, items: [item] };
    const result = await request(
      command === "rollback" ? "rollback" : "apply",
      args,
    );
    receipts.push(...result.items);
    console.log(
      plan.runId,
      result.items.map((r) => r.slug + "=" + r.status).join(" "),
    );
    await save(path.join(out, command + "-receipts.json"), {
      deployment,
      runId: plan.runId,
      items: receipts,
    });
    if (index === canaries.length - 1 && command !== "rollback") {
      const readback = await inventory();
      for (const canary of canaries) {
        const status = receipts.find((r) => r.slug === canary.slug)?.status;
        if (!["applied", "duplicate"].includes(status))
          throw Error("Canary changed before activation. Replan the batch.");
        const row = readback.find((r) => r.slug === canary.slug);
        const a = canary.assessment;
        const sameScores = Object.keys(a.scores ?? {}).every(
          (k) => a.scores[k] === row?.scores?.[k],
        );
        if (
          !row ||
          row.stale ||
          row.inputHash !== canary.inputHash ||
          row.ratingContext?.method !== "catalogue" ||
          Boolean(row.scores) !== Boolean(a.scores) ||
          !sameScores ||
          row.ratingContext.assessedAt !== a.checkedAt ||
          (a.withheldReason &&
            row.ratingContext.withheldReason !== a.withheldReason) ||
          !a.ratings.every((r) =>
            row.ratingContext.ratings?.some(
              (x) =>
                x.dimension === r.dimension &&
                x.rationale === r.rationale &&
                x.confidence === r.confidence &&
                x.sources.join(" ") === r.sources.join(" "),
            ),
          )
        )
          throw Error("Canary readback mismatch. Remaining batch stopped.");
        await verifyViews(row);
        if (deployment === prod) await verifyScorecardPage(row.slug, a);
      }
    }
  }
  console.log("Receipts", JSON.stringify(summary(receipts)));
}
if (command === "rollback" && opts["run-id"]) {
  await activate({
    version: 1,
    deployment,
    runId: opts["run-id"],
    items: allowedSlugs.map((slug) => ({ slug })),
  });
} else if (["canary", "apply", "rollback"].includes(command))
  await activate(JSON.parse(await readFile(planFile, "utf8")));
else {
  const plan = await buildPlan();
  if (command === "auto") {
    const counts = summary(plan.decisions);
    if (process.env.GITHUB_STEP_SUMMARY) {
      await appendFile(
        process.env.GITHUB_STEP_SUMMARY,
        "### Catalogue assessment\n\nRun " +
          plan.runId +
          " assessed " +
          plan.decisions.length +
          " due ideas. Decisions: " +
          JSON.stringify(counts) +
          ". Reserved or spent USD " +
          plan.reservedOrSpentUsd.toFixed(4) +
          ".\n",
      );
    }
    if (plan.decisions.length && !plan.items.length)
      throw Error(
        "Every selected idea was deferred. No scorecards activated; inspect the assessment report and retry.",
      );
    await activate(plan);
  }
}
