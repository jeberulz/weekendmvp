import { RATING_DIMENSIONS, type RatingContext } from "@/lib/ideas/rating-context";

const methodDescription: Record<RatingContext["method"], string> = {
  editorial: "An editor approved these four estimates on a ten-point scale. Each note explains the judgment and links to its evidence.",
  discovery: "The Pain Engine scores groups of public reports. Opportunity uses report and source counts. Pain uses the wording of the reports. Timing combines recency and evidence of spending on workarounds. Buildable uses keywords associated with a small prototype.",
  "research-engine": "The Idea Engine’s research writer estimated four ratings from the evidence collected for this idea.",
  ideabrowser: "This idea came from IdeaBrowser. The saved record does not specify how each number was calculated.",
  unrecorded: "This idea has four saved ratings. Its scoring method is unrecorded.",
};

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });

export function RatingDisclosure({ context }: { context?: RatingContext }) {
  const ratings = context?.ratings;
  const timestamp = context?.releasedAt ?? context?.publishedAt;
  return (
    <details className="relative z-10 text-xs leading-5 text-home-ink-3">
      <summary className="w-fit cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-home-orange-ink">
        About these research scores
      </summary>
      <div className="mt-2 space-y-2">
        <p>{methodDescription[context?.method ?? "unrecorded"]}</p>
        {timestamp !== undefined && (
          <p>{context?.releasedAt !== undefined ? "Revision published" : "Idea published"}{" "}
            <time dateTime={new Date(timestamp).toISOString().slice(0, 10)}>{dateFormat.format(timestamp)}</time>.
          </p>
        )}
        {ratings?.length ? (
          <dl className="space-y-2">
            {ratings.map((rating) => (
              <div key={rating.dimension}>
                <dt className="font-semibold text-home-ink">{RATING_DIMENSIONS[rating.dimension]}</dt>
                <dd>
                  {rating.rationale}
                  {rating.confidence && <span className="block font-medium">Evidence confidence · {rating.confidence}</span>}
                  <ul className="flex flex-wrap gap-x-3" aria-label={`${RATING_DIMENSIONS[rating.dimension]} sources`}>
                    {rating.sources.map((url) => (
                      <li key={url}>
                        <a href={url} className="break-all underline underline-offset-2 hover:text-home-ink">{new URL(url).hostname}</a>
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
            ))}
          </dl>
        ) : <p>This card has no recorded evidence for the individual ratings.</p>}
        {!ratings?.every((rating) => rating.confidence) && <p>Evidence confidence is shown where an editor recorded it.</p>}
      </div>
    </details>
  );
}

export function UnscoredRating({ context }: { context?: RatingContext }) {
  return context?.withheldReason ? (
    <details className="relative z-10 text-xs leading-5 text-home-ink-3">
      <summary className="w-fit cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-home-orange-ink">Research ratings withheld</summary>
      <p className="mt-1">{context.withheldReason}</p>
    </details>
  ) : <p className="text-xs text-home-ink-3">Not scored yet</p>;
}
