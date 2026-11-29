import { RateLimiter } from "@convex-dev/rate-limiter";
import type { FunctionArgs } from "convex/server";
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import { components, internal } from "./_generated/api";
import { httpAction, type ActionCtx } from "./_generated/server";
import { createSynthesisProvider } from "../lib/engine/providers/openai";
import { toMicroUsd } from "../lib/engine/cost";
import { estimateSynthesisUsd } from "../lib/engine/providers/pricing";
import { scorecardInstructions, scorecardOutputTokens } from "../lib/catalogue-scorecards/rubric";

const issuer = "https://token.actions.githubusercontent.com";
const audience = "weekendmvp-catalogue-scorecards";
const workflow = "jeberulz/weekendmvp/.github/workflows/catalogue-scorecards.yml@refs/heads/main";
const jwks = createRemoteJWKSet(new URL(issuer + "/.well-known/jwks"));
const cloudUrl = "https://first-squirrel-244.eu-west-1.convex.cloud";
const limiter = new RateLimiter(components.rateLimiter, {
  catalogueWorkerCalls: { kind: "fixed window", period: 60_000, rate: 180 },
  catalogueWorkerMicroUsd: {
    kind: "fixed window", start: Date.UTC(2026, 0, 1), period: 6 * 3_600_000, rate: 2_500_000,
  },
});
const bytes = new TextEncoder();
type Operation = "inventory" | "apply" | "model";

export async function verifyWorker(token: string, getKey: JWTVerifyGetKey = jwks) {
  const { payload } = await jwtVerify(token, getKey, {
    algorithms: ["RS256"], issuer, audience, requiredClaims: ["iat", "exp", "nbf"], maxTokenAge: "10m",
  });
  return payload.aud === audience && payload.repository_id === "1122684691" &&
    payload.repository_owner_id === "2697815" && payload.workflow_ref === workflow &&
    (payload.job_workflow_ref === undefined || payload.job_workflow_ref === workflow) &&
    payload.ref === "refs/heads/main" && (payload.event_name === "schedule" || payload.event_name === "workflow_dispatch");
}

class HttpError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

async function readBody(req: Request, limit: number): Promise<unknown> {
  if (Number(req.headers.get("content-length")) > limit) throw new HttpError(413, "Request exceeds the size limit.");
  if (!req.body) throw new HttpError(400, "Expected a JSON object.");
  const reader = req.body.getReader();
  const decoder = new TextDecoder();
  let length = 0;
  let json = "";
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      length += chunk.value.byteLength;
      if (length > limit) {
        await reader.cancel();
        throw new HttpError(413, "Request exceeds the size limit.");
      }
      json += decoder.decode(chunk.value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
  try { return JSON.parse(json + decoder.decode()); }
  catch { throw new HttpError(400, "Invalid JSON."); }
}

async function model(ctx: ActionCtx, payload: Record<string, unknown>) {
  const { slug, inputHash, phase, prompt } = payload;
  if (typeof slug !== "string" || slug.length > 200 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ||
      typeof inputHash !== "string" || !/^[a-f0-9]{64}$/.test(inputHash) ||
      (phase !== "assess" && phase !== "critic") || typeof prompt !== "string" ||
      !prompt.trim() || bytes.encode(prompt).length > 21_000) throw new HttpError(400, "Invalid assessment request.");
  if (!process.env.OPENAI_API_KEY?.trim()) throw new HttpError(503, "Assessment provider unavailable.");
  if (!await ctx.runQuery(internal.catalogueScorecards.modelEligible, { slug, inputHash })) {
    throw new HttpError(409, "Idea is no longer eligible for this assessment.");
  }
  const instructions = scorecardInstructions[phase];
  const maxOutputTokens = scorecardOutputTokens[phase];
  // Charge the maximum before any network call. Failed, concurrent and
  // retried requests cannot refund a request the provider might have received.
  const cost = estimateSynthesisUsd({
    inputTokens: bytes.encode(instructions).length + bytes.encode(prompt).length + 200,
    cachedInputTokens: 0, outputTokens: maxOutputTokens,
  });
  const reserved = await limiter.limit(ctx, "catalogueWorkerMicroUsd", { count: toMicroUsd(cost) });
  if (!reserved.ok) throw new HttpError(429, "Catalogue assessment budget reached.");
  const provider = createSynthesisProvider({
    fetchImpl: (url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(90_000) }),
  });
  const result = await provider.complete({ instructions, input: prompt, maxOutputTokens });
  return { text: result.value.text, usd: result.cost.usd };
}

export function scorecardEndpoint(operation: Operation) {
  return httpAction(async (ctx, req) => {
    if (process.env.CONVEX_CLOUD_URL !== cloudUrl) return new Response(null, { status: 404 });
    const header = req.headers.get("authorization") ?? "";
    const token = header.length <= 16_384 && /^Bearer ([A-Za-z0-9._-]+)$/.exec(header)?.[1];
    if (!token || !await verifyWorker(token).catch(() => false)) return new Response(null, { status: 401 });
    try {
      if (!(await limiter.limit(ctx, "catalogueWorkerCalls")).ok) throw new HttpError(429, "Request rate limit reached.");
      const payload = await readBody(req, operation === "apply" ? 512_000 : operation === "model" ? 96_000 : 8_192);
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new HttpError(400, "Expected a JSON object.");
      let result;
      if (operation === "inventory") {
        result = await ctx.runQuery(internal.catalogueScorecards.inventory, payload as FunctionArgs<typeof internal.catalogueScorecards.inventory>);
      } else if (operation === "apply") {
        result = await ctx.runMutation(internal.catalogueScorecards.apply, payload as FunctionArgs<typeof internal.catalogueScorecards.apply>);
      } else {
        result = await model(ctx, payload as Record<string, unknown>);
      }
      return Response.json(result, { headers: { "cache-control": "no-store" } });
    } catch (e) {
      if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
      // Internal errors can include rejected source packets. Return a bounded response.
      return Response.json({ error: "Catalogue operation failed." }, { status: 503 });
    }
  });
}
