// @vitest-environment node
import { beforeAll, expect, test, vi } from "vitest";
import { convexTest } from "convex-test";
import { register as registerRateLimiter } from "@convex-dev/rate-limiter/test";
import schema from "./schema";
import { estimateSynthesisUsd, SYNTHESIS_MODEL } from "../lib/engine/providers/pricing";
import { scorecardInstructions, scorecardOutputTokens } from "../lib/catalogue-scorecards/rubric";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { verifyWorker } from "./catalogueScorecardWorker";

const identity = {
  repository_id: "1122684691",
  repository_owner_id: "2697815",
  workflow_ref: "jeberulz/weekendmvp/.github/workflows/catalogue-scorecards.yml@refs/heads/main",
  ref: "refs/heads/main",
  event_name: "schedule",
};
let keys: Awaited<ReturnType<typeof generateKeyPair>>;
let getKey: ReturnType<typeof createLocalJWKSet>;
beforeAll(async () => {
  keys = await generateKeyPair("RS256");
  getKey = createLocalJWKSet({ keys: [{ ...await exportJWK(keys.publicKey), kid: "fixture" }] });
});
async function token(claims: Record<string, unknown> = {}) {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({
    ...identity, iss: "https://token.actions.githubusercontent.com", aud: "weekendmvp-catalogue-scorecards",
    iat: now, nbf: now, exp: now + 300, ...claims,
  }).setProtectedHeader({ alg: "RS256", kid: "fixture" }).sign(keys.privateKey);
}
test("only the authorized main-branch workflow can submit", async () => {
  expect(await verifyWorker(await token(), getKey)).toBe(true);
  expect(await verifyWorker(await token({ event_name: "workflow_dispatch" }), getKey)).toBe(true);
  for (const other of [
    { workflow_ref: "other/workflow" }, { event_name: "pull_request_target" }, { ref: "refs/heads/feature" },
    { repository_id: "1" }, { repository_owner_id: "1" }, { job_workflow_ref: "other/reusable" },
    { aud: "another-service" }, { exp: 1 }, { nbf: Date.now() }, { iss: "https://example.test" },
  ]) {
    const approved = await verifyWorker(await token(other), getKey).catch(() => false);
    expect(approved).toBe(false);
  }
});


test("the hosted route gates the deployment, authenticates before dispatch and bounds the body", async () => {
  const t = convexTest(schema, import.meta.glob("/convex/**/*.ts"));
  registerRateLimiter(t);
  const url = "/catalogue-scorecards/inventory";
  const headers = { authorization: "Bearer " + await token(), "content-type": "application/json" };
  const request = { method: "POST", headers, body: JSON.stringify({ cursor: null, limit: 5 }) };
  const fixtureKey = { ...await exportJWK(keys.publicKey), kid: "fixture" };
  let paidRequests = 0;
  vi.stubGlobal("fetch", vi.fn(async (resource: string, init?: RequestInit) => {
    if (init?.method === "POST") {
      expect(new URL(resource).pathname).toBe("/v1/responses");
      expect(JSON.parse(init?.body as string).model).toBe(SYNTHESIS_MODEL);
      paidRequests++;
      return Response.json({ output_text: "fixture" });
    }
    expect(resource).toBe("https://token.actions.githubusercontent.com/.well-known/jwks");
    return Response.json({ keys: [fixtureKey] });
  }));
  try {
    vi.stubEnv("CONVEX_CLOUD_URL", "https://other.convex.cloud");
    expect((await t.fetch(url, request)).status).toBe(404);
    vi.stubEnv("CONVEX_CLOUD_URL", "https://first-squirrel-244.eu-west-1.convex.cloud");
    expect((await t.fetch(url, { ...request, headers: {} })).status).toBe(401);
    expect((await t.fetch(url, { ...request, body: "x".repeat(8_193) })).status).toBe(413);
    const inventory = await t.fetch(url, request);
    expect(inventory.status).toBe(200);
    expect(await inventory.json()).toEqual({ items: [], done: true, cursor: null });
    expect((await t.fetch("/catalogue-scorecards/rollback", request)).status).toBe(404);
    const model = await t.fetch("/catalogue-scorecards/model", { ...request, body: "{}" });
    expect(model.status).toBe(400);

    const slug = "ai-zoning-intelligence";
    await t.run(ctx => ctx.db.insert("ideas", { slug, title: "Local zoning", description: "Compare zoning changes.",
      publishedAt: 1, category: "automation", buildTime: "6", revenueGoal: "1k", applicationCategory: "BusinessApplication",
      tools: ["cursor"], audiences: ["developers"], bodyMode: "mdx" }));
    const { items: [row] } = await (await t.fetch(url, request)).json();
    vi.stubEnv("OPENAI_API_KEY", "local-fixture");
    const prompt = "z".repeat(20_000);
    const body = { slug, inputHash: row.inputHash, phase: "assess", prompt };
    const submit = (args: typeof body) => t.fetch("/catalogue-scorecards/model", { ...request, body: JSON.stringify(args) });
    expect((await submit({ ...body, inputHash: "0".repeat(64) })).status).toBe(409);
    const perCall = Math.ceil(estimateSynthesisUsd({
      inputTokens: new TextEncoder().encode(prompt + scorecardInstructions.assess).length + 200,
      outputTokens: scorecardOutputTokens.assess, cachedInputTokens: 0,
    }) * 1_000_000);
    const callsPerWindow = Math.floor(2_500_000 / perCall);
    for (let i = 0; i < callsPerWindow; i++) expect((await submit(body)).status).toBe(200);
    expect((await submit(body)).status).toBe(429);
    expect(paidRequests).toBe(callsPerWindow);
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
}, 25_000);
