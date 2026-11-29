import { readFile, stat } from "node:fs/promises";
import { parseArgs } from "node:util";
import { ConvexHttpClient } from "convex/browser";
import { internal } from "../convex/_generated/api.js";

const { values } = parseArgs({ options: {
  input: { type: "string" },
  target: { type: "string" },
} });
if (!values.input || !values.target) {
  throw new Error("Use --input PATH_TO_REVIEW_INPUT --target EXACT_CONVEX_ORIGIN.");
}
const backend = process.env.EDITORIAL_ENGINE_CONVEX_URL;
const key = process.env.EDITORIAL_ENGINE_ADMIN_KEY;
const cloud = /^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.convex\.cloud$/;
const local = /^http:\/\/(127\.0\.0\.1|localhost):\d+$/;
if (!backend || !key || values.target !== backend || (!cloud.test(backend) && !local.test(backend))) {
  throw new Error("Supply the configured Convex origin as --target and set its editorial deployment key.");
}
if ((await stat(values.input)).size > 8_000_000) throw new Error("Review packet exceeds the intake size limit.");
const client = new ConvexHttpClient(backend);
client.setAdminAuth(key);
const result = await client.action(internal.editorial.ingest.importSuppliedDraft, {
  reviewJson: await readFile(values.input, "utf8"),
});
if (!result.ok) throw new Error(`Private intake refused: ${result.error.code}`);
const receipt = result.value;
const privatePath = `/admin/editorial/ideas/${receipt.ideaId}?revision=${receipt.revisionId}&tab=preview&inspector=evidence`;
console.log(JSON.stringify({ ...receipt, privatePath }, null, 2));
