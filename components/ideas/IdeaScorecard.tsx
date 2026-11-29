import { cardRatingContext, type RatingContext, type RatingScores } from "@/lib/ideas/rating-context";
import { ScoreBars } from "@/components/public/ScoreBars";
import { RatingDisclosure, UnscoredRating } from "./RatingDisclosure";

/** The public detail and member detail use exactly the catalogue's projection. */
export function IdeaScorecard({ idea }: { idea: {
  scores?: RatingScores;
  ratingContext?: RatingContext;
  publishedAt: number;
  source?: string;
} }) {
  const context = cardRatingContext(idea);
  return (
    <section aria-label="Idea research scorecard" className="my-6 space-y-2 rounded-xl border border-neutral-200 p-4">
      <h2 className="text-sm font-semibold text-neutral-900">Research scorecard</h2>
      {idea.scores ? (
        <>
          <ScoreBars scores={idea.scores} />
          <RatingDisclosure context={context} />
        </>
      ) : <UnscoredRating context={context} />}
    </section>
  );
}
