/**
 * Presentation of standalone rating blocks emitted by previous writers. The
 * published manuscript remains the source for revision and evidence hashes.
 */
export function legacyScoreProse(markdown: string) {
  const lines = markdown.split("\n");
  const boilerplate = /^Research via community sources\. Opportunity score (?:10|[0-9])\/10, pain score (?:10|[0-9])\/10, timing score (?:10|[0-9])\/10\.$/;
  const discovery = /^Verdict: \*\*(?:BUILD|PIVOT|PASS)\*\* — composite [\d.]+\/10\. Opportunity \d+\/10 \([^)]{1,40}\), Problem \d+\/10 \([^)]{1,40}\), Feasibility \d+\/10 \([^)]{1,40}\), Why Now \d+\/10 \([^)]{1,40}\)\./;
  const rating = /\b(?:10|[0-9])\/10\b/;
  const dimension = /\b(?:opportunity|pain|timing|buildability|builder confidence)\b/i;
  let fence = "";
  let hasHistoricalRatings = false;
  const kept: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const delimiter = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence) {
      if (delimiter?.startsWith(fence) && line.trim() === delimiter) fence = "";
    } else if (delimiter) {
      fence = delimiter;
    } else if (line === "### Scorecard" && lines[i + 1] === "" && discovery.test(lines[i + 2] ?? "")) {
      i += 2;
      continue;
    } else if (boilerplate.test(line)) {
      continue;
    } else if (rating.test(line) && dimension.test(line)) {
      hasHistoricalRatings = true;
    }
    kept.push(line);
  }
  return { markdown: kept.join("\n"), hasHistoricalRatings };
}
