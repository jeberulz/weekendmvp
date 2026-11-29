import fs from "node:fs";
import path from "node:path";
import { listReviewRecords } from "./review.ts";

const stop = new Set(
  "that with from their this which when will would could idea they want through where them helps into your customer customers business simple tool software app".split(
    " ",
  ),
);
function terms(text: string): Set<string> {
  return new Set(
    (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(
      (term) => term.length > 2 && !stop.has(term),
    ),
  );
}

/** Local retrieval hints. The editor compares buyer, job and mechanism in each
 * result, then checks the authenticated queue before submitting a candidate. */
export function overlapHints(
  repo: string,
  suppliedDir: string,
  id: string,
  brief: string,
) {
  const candidates: { origin: string; id: string; text: string }[] = [];
  const catalogue = path.join(repo, "content/ideas");
  for (const name of fs
    .readdirSync(catalogue)
    .filter((s) => s.endsWith(".mdx"))) {
    const text = fs
      .readFileSync(path.join(catalogue, name), "utf8")
      .slice(0, 1800);
    candidates.push({ origin: "catalogue", id: name.slice(0, -4), text });
  }
  for (const record of listReviewRecords(repo)) {
    candidates.push({
      origin: "discovery-queue",
      id: record.slug,
      text: record.draft.title + " " + record.cluster.label,
    });
  }
  for (const name of fs
    .readdirSync(suppliedDir)
    .filter((s) => s !== id && /^[a-f0-9]{24}$/.test(s))) {
    const file = path.join(suppliedDir, name, "packet-00000001.json");
    if (fs.existsSync(file))
      candidates.push({
        origin: "supplied-queue",
        id: name,
        text: JSON.parse(fs.readFileSync(file, "utf8")).originalText,
      });
  }
  const briefTerms = terms(brief);
  const normalized = (s: string) =>
    s.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
  return candidates
    .flatMap((candidate) => {
      const candidateTerms = terms(candidate.text);
      const sharedTerms = [...briefTerms].filter((term) =>
        candidateTerms.has(term),
      );
      const exact = normalized(candidate.text) === normalized(brief);
      return exact ||
        (sharedTerms.length >= 2 &&
          sharedTerms.length / briefTerms.size >= 0.18)
        ? [{ origin: candidate.origin, id: candidate.id, exact, sharedTerms }]
        : [];
    })
    .sort(
      (a, b) =>
        Number(b.exact) - Number(a.exact) ||
        b.sharedTerms.length - a.sharedTerms.length ||
        a.id.localeCompare(b.id),
    )
    .slice(0, 10);
}
