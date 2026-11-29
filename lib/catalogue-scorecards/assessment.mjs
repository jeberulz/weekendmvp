import { createHash } from "node:crypto";
import { z } from "zod";
import { publicHttpUrlSchema } from "../editorial/contracts/primitives.ts";
import {
  publicOnlyFetch,
  sendWithRedirects,
} from "../engine/providers/sourceText.ts";
import { fetchPage } from "../pain-engine/supplied.ts";

export const axes = ["opportunity", "pain", "timing", "builder_confidence"];
export const sha = (text) => createHash("sha256").update(text).digest("hex");
const plain = (min, max) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .regex(/^[^<>\n\r]*$/);
const rationale = plain(30, 480);
const citation = z.strictObject({ id: z.string(), excerpt: plain(20, 240) });
const rated = z.strictObject({
  dimension: z.enum(axes),
  score: z.int().min(0).max(10),
  confidence: z.enum(["low", "moderate", "high"]),
  rationale,
  citations: z.array(citation).min(1).max(3),
});
const candidateSchema = z.discriminatedUnion("status", [
  z.strictObject({
    status: z.literal("rated"),
    ratings: z.array(rated).length(4),
  }),
  z.strictObject({ status: z.literal("withheld"), reason: plain(20, 500) }),
]);
const criticSchema = z.strictObject({
  passes: z.boolean(),
  reason: plain(10, 500),
});
const modelJson = (text) =>
  JSON.parse(text.trim().replace(/^\x60{3}(?:json)?\s*|\s*\x60{3}$/g, ""));
const normalize = (text) => text.replace(/\s+/g, " ").trim();
function safeUrl(value) {
  if (!publicHttpUrlSchema.safeParse(value).success) return null;
  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    url.port ||
    /weekendmvp\.app$|(^|\.)ideabrowser\.com$/i.test(url.hostname) ||
    [...url.searchParams.keys()].some((k) =>
      /token|key|secret|signature|password/i.test(k),
    )
  )
    return null;
  url.hash = "";
  return url.href;
}
/** Old idea scores must never reach the assessor as supporting evidence. */
export function researchLinks(body) {
  const urls = [...body.matchAll(/https:\/\/[^\s)\]<>\x60"'{}]+/gi)]
    .map((m) => safeUrl(m[0]))
    .filter(Boolean);
  return [...new Set(urls)].slice(0, 12);
}
export function archiveSources(record, slug) {
  if (
    record?.contractVersion !== 2 ||
    record?.mode !== "live" ||
    record?.brief?.slug !== slug
  )
    return [];
  const pages = new Map();
  for (const item of record.evidence?.accepted ?? []) {
    const url = safeUrl(item.sourceUrl);
    const receipt = record.evidence.sources?.find(
      (s) =>
        s.status === "read" &&
        s.url === item.sourceUrl &&
        s.retrievedAt === item.retrievedAt &&
        Number.isFinite(Date.parse(s.retrievedAt)) &&
        Date.parse(s.retrievedAt) <= Date.now() &&
        /^[a-f0-9]{64}$/.test(s.textSha256),
    );
    if (!receipt) continue;
    if (
      !url ||
      typeof item.excerpt !== "string" ||
      sha(item.excerpt) !== item.excerptSha256
    )
      continue;
    const source = pages.get(url) ?? { url, text: "", date: item.retrievedAt };
    source.text += "\n" + item.excerpt;
    pages.set(url, source);
  }
  return [...pages.values()];
}
function relevantText(text, idea) {
  const words = [
    ...new Set(
      (idea.title + " " + idea.description).toLowerCase().match(/[a-z]{4,}/g) ??
        [],
    ),
  ];
  const clean = normalize(text);
  // Keep actual contiguous source passages and some surrounding context. Navigation at
  // the top of a long vendor page should not displace the buyer's words further down.
  const chunks = clean.match(/.{1,650}(?:\s|$)/gu) ?? [];
  const best = chunks
    .map((value, index) => ({
      value,
      index,
      hits: words.filter((w) => value.toLowerCase().includes(w)).length,
    }))
    .sort((a, b) => b.hits - a.hits || a.index - b.index)
    .slice(0, 3)
    .sort((a, b) => a.index - b.index);
  return best.map((x) => x.value.trim()).join("\n");
}
// Discovery produces leads. Only the fetched underlying page may support a rating.
export async function discoveryLinks(idea) {
  const terms = idea.title
    .replace(/[^\p{L}\p{N} -]+/gu, " ")
    .split(/\s+/)
    .filter(
      (w) =>
        w.length > 2 &&
        !/^(for|the|and|with|from|tool|app|platform|software|powered|ideas?)$/i.test(
          w,
        ),
    )
    .slice(0, 5);
  if (!terms.length) return [];
  const url = new URL("https://hn.algolia.com/api/v1/search");
  url.search = new URLSearchParams({
    query: terms.join(" "),
    tags: "story",
    hitsPerPage: "4",
  }).toString();
  const resp = await sendWithRedirects(
    url.href,
    { method: "GET" },
    {
      fetchImpl: publicOnlyFetch,
      signal: AbortSignal.timeout(7000),
      maxRedirects: 0,
    },
  );
  if (!resp.ok) {
    await resp.body?.cancel();
    throw Error("Public source discovery is unavailable");
  }
  const data = await resp.json();
  if (!Array.isArray(data.hits))
    throw Error("Public discovery response was incomplete");
  return [
    ...new Set(
      data.hits
        .flatMap((hit) => [
          typeof hit.url === "string" && safeUrl(hit.url),
          /^\d+$/.test(hit.objectID) &&
            "https://news.ycombinator.com/item?id=" + hit.objectID,
        ])
        .filter(Boolean),
    ),
  ].slice(0, 6);
}
export async function collectSources(
  idea,
  body,
  record,
  fetcher = fetchPage,
  discover = discoveryLinks,
) {
  const pages = archiveSources(record, idea.slug);
  const urls = researchLinks(body)
    .filter((u) => !pages.some((p) => p.url === u))
    .slice(0, 8);
  const results = [];
  for (let i = 0; i < urls.length; i += 4) {
    results.push(
      ...(await Promise.all(
        urls.slice(i, i + 4).map((u) => fetcher(u, AbortSignal.timeout(7000))),
      )),
    );
  }
  let discoveryFailure = 0;
  if (pages.length + results.filter((s) => s.status === "fetched").length < 2) {
    try {
      const extra = (await discover(idea)).filter((u) => !urls.includes(u));
      results.push(
        ...(await Promise.all(
          extra.map((u) => fetcher(u, AbortSignal.timeout(7000))),
        )),
      );
    } catch {
      discoveryFailure = 1;
    }
  }
  const available = results.filter((s) => s.status === "fetched");
  pages.push(
    ...available.map((s) => ({
      url: s.url,
      text: s.text,
      date: s.retrievedAt,
    })),
  );
  const sources = pages
    .slice(0, 10)
    .map((p, i) => ({
      id: "s" + (i + 1),
      url: p.url,
      observedAt: p.date,
      text: relevantText(p.text, idea),
    }))
    .filter((p) => p.text.length >= 20);
  return {
    sources,
    unavailable:
      discoveryFailure +
      results.filter(
        (s) =>
          s.status === "unavailable" &&
          !/^HTTP (404|410)$/.test(s.reason ?? ""),
      ).length,
    links: results.length,
  };
}
export function validateCandidate(value, sources) {
  const candidate = candidateSchema.parse(value);
  if (candidate.status === "withheld") return { candidate, evidence: [] };
  const evidence = new Map();
  const hosts = new Set();
  candidate.ratings.forEach((r, i) => {
    if (r.dimension !== axes[i])
      throw Error("Score dimensions differ from the rubric");
    for (const c of r.citations) {
      const s = sources.find((s) => s.id === c.id);
      if (!s || !s.text.split("\n").some((p) => p.includes(c.excerpt)))
        throw Error("Source quotation did not match the retrieved passage");
      evidence.set(s.url + "\n" + c.excerpt, {
        url: s.url,
        excerpt: c.excerpt,
      });
      hosts.add(new URL(s.url).hostname.replace(/^www\./, ""));
    }
  });
  if (hosts.size < 2)
    throw Error("The four estimates need independently supported evidence");
  return { candidate, evidence: [...evidence.values()] };
}
// Only controlled diagnostic strings may reach the public Actions log.
export class AssessmentFailure extends Error {}

async function readDecision(model, phase, packet, idea, validate) {
  const format =
    phase === "critic"
      ? "Return only passes (boolean) and reason (10–500 characters, one plain-text line)."
      : "Withheld: return only status and reason (20–500 characters, one plain-text line). Rated: return status and ratings. Use citation keys id and excerpt, and confidence low, moderate or high.";
  for (let attempt = 0; attempt < 2; attempt++) {
    const prompt = JSON.stringify({ ...packet, responseFormat: format });
    if (Buffer.byteLength(prompt) > 21000)
      throw new AssessmentFailure(
        phase + ": input exceeds the model request limit.",
      );
    let reply;
    try {
      reply = await model(phase, prompt, idea);
    } catch (error) {
      if (error.message?.includes("budget exhausted")) throw error;
      const status = /^Catalogue model returned HTTP (\d{3})$/.exec(
        error.message,
      )?.[1];
      throw new AssessmentFailure(
        phase +
          ": model request failed" +
          (status ? " (HTTP " + status + ")" : "") +
          ".",
      );
    }
    try {
      return validate(modelJson(reply));
    } catch (error) {
      // Disagreement and invalid evidence are substantive, not formatting errors.
      if (!(error instanceof SyntaxError || error instanceof z.ZodError)) {
        throw new AssessmentFailure(phase + ": evidence validation failed.");
      }
      const issue = error instanceof z.ZodError ? error.issues[0] : null;
      // Paths here are declared schema fields or array indices.
      const detail = issue
        ? issue.code + " at " + (issue.path.join(".") || "root")
        : "invalid JSON";
      if (attempt === 1)
        throw new AssessmentFailure(
          phase + ": " + detail + " after one retry.",
        );
      packet = { ...packet, previousFormatError: detail };
    }
  }
}

export async function assessIdea({
  idea,
  body,
  record,
  model,
  now = Date.now(),
  fetcher,
  discover,
}) {
  const { sources, unavailable, links } = await collectSources(
    idea,
    body,
    record,
    fetcher,
    discover,
  );
  const dates = sources.map(({ url, observedAt }) => ({
    url,
    observedAt: observedAt ?? null,
  }));
  const withheld = (reason, verification) => ({
    sources: dates,
    verification,
    status: "withheld",
    assessment: {
      scores: null,
      ratings: [],
      withheldReason: reason,
      checkedAt: now,
    },
    evidence: [],
  });
  if (sources.length < 2) {
    if (unavailable > 0)
      return {
        status: "deferred",
        reason: "Evidence retrieval incomplete; retry.",
      };
    const reason =
      links === 0 && !sources.length
        ? "The published research contains no eligible external receipts for this buyer. Opportunity, pain, timing and weekend feasibility need corroboration."
        : "The available source material does not independently support all four estimates for this idea.";
    return withheld(reason, "insufficient-independent-sources");
  }
  if (!model)
    return {
      status: "deferred",
      reason:
        "The collected evidence awaits the scoring and verification passes.",
    };
  const scope = body
    .split(/^##\s+AI Prompts/im)[0]
    .slice(0, 8000)
    .split(/\n\s*\n/)
    .filter((p) => !/(score|rating|\d+\s*\/\s*10)/i.test(p))
    .slice(0, 7)
    .join("\n")
    .slice(0, 2200);
  const payload = {
    idea: { title: idea.title, description: idea.description, scope },
    sources,
  };
  while (
    Buffer.byteLength(JSON.stringify(payload)) > 14500 &&
    payload.sources.length > 2
  )
    payload.sources.pop();
  const { candidate, evidence } = await readDecision(
    model,
    "assess",
    payload,
    idea,
    (value) => validateCandidate(value, payload.sources),
  );
  // Include contrary passages as well as quoted evidence in the independent check.
  const verdict = await readDecision(
    model,
    "critic",
    { ...payload, candidate },
    idea,
    (value) => criticSchema.parse(value),
  );
  if (!verdict.passes)
    return {
      status: "deferred",
      reason:
        "Independent assessment disagreed; retry with refreshed evidence.",
    };
  if (candidate.status === "withheld")
    return unavailable
      ? {
          status: "deferred",
          reason: "Withholding depends on unavailable evidence; retry.",
        }
      : withheld(candidate.reason, "independent-critic-accepted");
  const ratings = candidate.ratings.map(
    ({ dimension, rationale, confidence, citations }) => ({
      dimension,
      rationale,
      confidence,
      sources: [
        ...new Set(
          citations.map((c) => payload.sources.find((s) => s.id === c.id).url),
        ),
      ],
    }),
  );
  return {
    status: "rated",
    verification: "exact-quotes-and-independent-critic",
    sources: dates,
    evidence,
    assessment: {
      ratings,
      scores: Object.fromEntries(
        candidate.ratings.map((r) => [r.dimension, r.score]),
      ),
      checkedAt: now,
    },
  };
}
