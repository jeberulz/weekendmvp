import { RATING_DIMENSIONS, type RatingContext } from "@/lib/ideas/rating-context";

const methodDescription: Record<RatingContext["method"], string> = {
  catalogue: "The catalogue assessment rates opportunity, pain, timing and weekend feasibility from the evidence linked below.",
  editorial: "An editor approved these four estimates on a ten-point scale. Each note explains the judgment and links to its evidence.",
  discovery: "The Pain Engine scores groups of public reports. Opportunity uses report and source counts. Pain uses the wording of the reports. Timing combines recency and evidence of spending on workarounds. Buildable uses keywords associated with a small prototype.",
  "research-engine": "The Idea Engine’s research writer estimated four ratings from the evidence collected for this idea.",
  ideabrowser: "This idea came from IdeaBrowser. Its historical record gives the numbers and leaves the calculation method unspecified.",
  unrecorded: "This idea has four saved historical ratings. Its scoring method is unrecorded.",
};

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });

function AssessmentDate({ context }: { context?: RatingContext }) {
  if (context?.assessedAt === undefined) return null;
  const date = new Date(context.assessedAt);
  return <p>Evidence assessed <time dateTime={date.toISOString()}>{dateFormat.format(date)}</time>.</p>;
}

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
        <AssessmentDate context={context} />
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
        {!ratings?.every((rating) => rating.confidence) && <p>Evidence confidence is shown where recorded.</p>}
      </div>
    </details>
  );
}

export function UnscoredRating({ context }: { context?: RatingContext }) {
  const reason = context?.withheldReason;
  let label = "Research assessment pending";
  if (reason && context.method !== "catalogue") label = "Research ratings withheld";
  if (reason && context.method === "catalogue" && context.assessedAt !== undefined) label = "Insufficient evidence";
  return (
    <details className="relative z-10 text-xs leading-5 text-home-ink-3">
      <summary className="w-fit cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-home-orange-ink">{label}</summary>
      <p className="mt-1">{reason ?? "This idea has no completed scorecard or recorded assessment date."}</p>
      <AssessmentDate context={context} />
    </details>
  );
}
