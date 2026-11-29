import { load } from "cheerio";

/** Assert the semantic public reader is deployed, then check post-write content
 * inside its actual scorecard (never accept matching values elsewhere in HTML). */
export async function verifyScorecardPage(slug, assessment, fetcher = fetch) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))
    throw Error("Invalid public idea slug.");
  const url = "https://www.weekendmvp.app/ideas/" + slug;
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt > 0)
      await new Promise((resolve) => setTimeout(resolve, 4000 * attempt));
    const response = await fetcher(url, {
      signal: AbortSignal.timeout(12000),
      redirect: "error",
      cache: "no-store",
    });
    if (!response.ok) {
      await response.body?.cancel();
      continue;
    }
    const $ = load(await response.text());
    const card = $('section[aria-label="Idea research scorecard"]');
    if (card.length !== 1) continue;
    if (!assessment) return;
    if (assessment.scores === null) {
      if (card.text().includes(assessment.withheldReason)) return;
      continue;
    }
    const rows = card
      .find("dl")
      .first()
      .children()
      .map((_, e) =>
        Number(
          $(e)
            .find("dd")
            .first()
            .clone()
            .children()
            .remove()
            .end()
            .text()
            .trim(),
        ),
      )
      .get();
    if (
      rows.length !== 4 ||
      !["opportunity", "pain", "timing", "builder_confidence"].every(
        (axis, i) => assessment.scores[axis] === rows[i],
      )
    )
      continue;
    const details = card.find("details");
    const links = new Set(
      details
        .find("a")
        .map((_, a) => $(a).attr("href"))
        .get(),
    );
    if (
      assessment.ratings.every(
        (r) =>
          details.text().includes(r.rationale) &&
          r.sources.every((url) => links.has(url)),
      )
    )
      return;
  }
  throw Error(
    "Canonical public reader did not serve the expected scorecard for " +
      slug +
      ". Batch stopped.",
  );
}
