import { createHash } from "node:crypto";
import { z } from "zod";
import { publicHttpUrlSchema } from "../editorial/contracts/primitives.ts";
import {
  htmlToText,
  publicOnlyFetch,
  sendWithRedirects,
  SourceFetchError,
} from "../engine/providers/sourceText.ts";

const bounded = (max: number) => z.string().trim().min(1).max(max);
const kind = z.enum(["pain", "alternative", "pricing", "contrary"]);
const query = z.object({ query: bounded(300), kind }).strict();
const publicUrl = z
  .string()
  .url()
  .max(1800)
  .pipe(publicHttpUrlSchema)
  .refine((value) => {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !url.port &&
      ![...url.searchParams.keys()].some((key) =>
        /^(access_token|token|api_key|apikey|secret|signature|x-amz-signature)$/i.test(
          key,
        ),
      )
    );
  }, "Supply a public HTTPS document without credentials.")
  .transform((input) => {
    const url = new URL(input);
    url.hash = "";
    return url.href;
  });
export const planSchema = z
  .object({
    queries: z.array(query).min(1).max(12),
    pages: z.array(z.object({ url: publicUrl }).strict()).max(16),
  })
  .strict();

const observation = z
  .object({
    url: publicUrl,
    excerpt: bounded(1200),
    kind,
    buyer: bounded(200),
    job: bounded(300),
    independenceGroup: bounded(200),
  })
  .strict();
const decision = z
  .object({
    status: z.enum([
      "needs-evidence",
      "ready-to-draft",
      "possible-duplicate",
      "needs-clarification",
    ]),
    reason: bounded(2000),
  })
  .strict();
export const assessmentSchema = z
  .object({
    findings: z.array(observation).max(50),
    decision,
  })
  .strict();

export const digest = (text: string) =>
  createHash("sha256").update(text).digest("hex").slice(0, 24);
export interface Source {
  id: string;
  url: string;
  status: "fetched" | "skipped" | "empty" | "unavailable";
  text: string;
  reason?: string;
  retrievedAt: string;
}
export interface Packet {
  version: 1;
  id: string;
  revision: number;
  originalText: string;
  queries: z.infer<typeof query>[];
  sources: Source[];
  findings: (z.infer<typeof observation> & {
    id: string;
    sourceId: string;
    context: string;
  })[];
  decision: z.infer<typeof decision>;
}

export async function fetchPage(
  url: string,
  signal: AbortSignal,
): Promise<Source> {
  const base = {
    id: digest(url),
    url,
    text: "",
    retrievedAt: new Date().toISOString(),
  };
  const target = new URL(url);
  if (
    target.protocol !== "https:" ||
    target.username ||
    target.password ||
    target.port ||
    /(^|\.)(reddit\.com|redd\.it)$/i.test(target.hostname)
  ) {
    return {
      ...base,
      status: "skipped",
      reason: "Outside the anonymous public HTTPS adapter.",
    };
  }
  try {
    const response = await sendWithRedirects(
      url,
      {
        method: "GET",
        headers: {
          Accept: "text/html, text/plain",
          "User-Agent": "WeekendMVP-PainEngine/1.0",
        },
      },
      { fetchImpl: publicOnlyFetch, signal, maxRedirects: 0 },
    );
    if (!response.ok) {
      await response.body?.cancel();
      return {
        ...base,
        status: "unavailable",
        reason: `HTTP ${response.status}`,
      };
    }
    const type = response.headers.get("content-type")?.split(";")[0]?.trim();
    if (type !== "text/html" && type !== "text/plain") {
      await response.body?.cancel();
      return {
        ...base,
        status: "skipped",
        reason: "Use a plain text or HTML source.",
      };
    }
    const raw = await response.text();
    const text = (type === "text/html" ? htmlToText(raw) : raw)
      .trim()
      .slice(0, 100_000);
    return text
      ? { ...base, status: "fetched", text }
      : { ...base, status: "empty", reason: "No visible text." };
  } catch (error) {
    return {
      ...base,
      status: "unavailable",
      reason:
        error instanceof SourceFetchError
          ? error.code
          : "Request failed or timed out.",
    };
  }
}

export async function collect(
  packet: Packet,
  input: unknown,
  fetcher = fetchPage,
): Promise<Packet> {
  const plan = planSchema.parse(input);
  const sources = new Map(packet.sources.map((source) => [source.url, source]));
  const pages = [...new Set(plan.pages.map((page) => page.url))];
  if (new Set([...sources.keys(), ...pages]).size > 40)
    throw new Error("Packet limit is 40 distinct pages.");
  const deadline = AbortSignal.timeout(60_000);
  for (const url of pages) {
    if (sources.get(url)?.status === "fetched") continue;
    sources.set(
      url,
      await fetcher(
        url,
        AbortSignal.any([deadline, AbortSignal.timeout(8000)]),
      ),
    );
  }
  const queries = [
    ...new Map(
      [...packet.queries, ...plan.queries].map((q) => [q.kind + q.query, q]),
    ).values(),
  ];
  if (queries.length > 48)
    throw new Error("Packet limit is 48 distinct queries.");
  const collected = [...sources.values()];
  if (
    JSON.stringify(collected) === JSON.stringify(packet.sources) &&
    JSON.stringify(queries) === JSON.stringify(packet.queries)
  )
    return packet;
  return {
    ...packet,
    queries,
    sources: collected,
    decision: {
      status: "needs-evidence",
      reason:
        "Assess retrieved passages for independent accounts of the same buyer and job.",
    },
  };
}

type PainFinding = Pick<
  Packet["findings"][number],
  "kind" | "buyer" | "job" | "excerpt" | "independenceGroup" | "sourceId"
>;

export function independentPainPair(
  findings: PainFinding[],
): [PainFinding, PainFinding] | null {
  const normal = (value: string) =>
    value.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
  const pains = findings.filter((f) => f.kind === "pain");
  for (const [index, a] of pains.entries()) {
    const b = pains
      .slice(index + 1)
      .find(
        (b) =>
          normal(a.buyer) === normal(b.buyer) &&
          normal(a.job) === normal(b.job) &&
          normal(a.independenceGroup) !== normal(b.independenceGroup) &&
          a.sourceId !== b.sourceId &&
          normal(a.excerpt) !== normal(b.excerpt),
      );
    if (b) return [a, b];
  }
  return null;
}

export function assess(packet: Packet, input: unknown): Packet {
  const assessment = assessmentSchema.parse(input);
  const findings = assessment.findings.map((finding) => {
    const source = packet.sources.find(
      (source) => source.url === finding.url && source.status === "fetched",
    );
    const at = source?.text.indexOf(finding.excerpt) ?? -1;
    if (!source || at < 0)
      throw new Error("Excerpt must exactly match a retrieved source.");
    return {
      ...finding,
      id: digest(source.id + "\n" + finding.excerpt),
      sourceId: source.id,
      context: source.text.slice(
        Math.max(0, at - 180),
        at + finding.excerpt.length + 180,
      ),
    };
  });
  if (new Set(findings.map((finding) => finding.id)).size !== findings.length)
    throw new Error("Duplicate finding.");
  if (assessment.decision.status === "ready-to-draft") {
    if (!independentPainPair(findings))
      throw new Error(
        "Need two independent observations of the same buyer and job.",
      );
  }
  return { ...packet, findings, decision: assessment.decision };
}
