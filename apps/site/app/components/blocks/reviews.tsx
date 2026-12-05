export interface ReviewItem {
  author: string;
  /** 1 to 5. */
  rating: number;
  text: string;
  date?: string;
}

export interface ReviewsProps {
  heading: string;
  /** The source of the rating, such as "Trustpilot". */
  source: string;
  /** How many customers have rated, when known. */
  count?: number;
  /** When the count was taken, such as "December 2026". */
  asOf?: string;
  /** The average out of 5, when known. Never guessed. */
  score?: number;
  /** Customers per star, index 0 = 1 star, 4 = 5 stars; only shown when supplied. */
  distribution?: readonly [number, number, number, number, number];
  /** Real reviews only. */
  reviews?: readonly ReviewItem[];
  link?: { label: string; href: string };
}

function Stars({ rating }: { rating: number }) {
  return (
    <span className="inline-flex gap-0.5" role="img" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <svg key={n} aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" className={n <= Math.round(rating) ? "fill-gold text-gold" : "text-hairline fill-none"} stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
          <path d="m12 2.5 2.9 6.1 6.6.9-4.8 4.6 1.2 6.6L12 17.5l-5.9 3.2 1.2-6.6L2.5 9.5l6.6-.9z" />
        </svg>
      ))}
    </span>
  );
}

/**
 * Reviews (reui review-3 pattern): the score with a star distribution and recent reviews. It draws only what it is
 * given: with just a count it shows the count and the link, never a made-up score, bar or review.
 */
export function Reviews({ heading, source, count, asOf, score, distribution, reviews, link }: ReviewsProps) {
  const total = distribution?.reduce((a, b) => a + b, 0) ?? 0;
  return (
    <section aria-labelledby="reviews" className="px-4 py-12 sm:px-6 sm:py-16 lg:px-8 xl:px-20">
      <div className="mx-auto grid max-w-[1312px] gap-10 lg:grid-cols-[minmax(0,24rem)_1fr]">
        <div>
          <h2 id="reviews" className="text-3xl sm:text-4xl">
            {heading}
          </h2>
          <div className="mt-6 flex items-end gap-4">
            {score !== undefined ? (
              <>
                <p className="font-heading text-6xl leading-none tabular-nums">{score.toFixed(1)}</p>
                <div className="pb-1">
                  <Stars rating={score} />
                </div>
              </>
            ) : count !== undefined ? (
              <p className="font-heading text-6xl leading-none tabular-nums">{count}</p>
            ) : null}
          </div>
          {count !== undefined && (
            <p className="text-muted-foreground mt-3 text-sm">
              {score !== undefined ? `${count} ratings on ${source}` : `customers rated us on ${source}`}
              {asOf ? ` (${asOf})` : ""}.
            </p>
          )}
          {distribution && total > 0 && (
            <ul className="mt-6 flex flex-col gap-2" aria-label="Ratings by star">
              {[5, 4, 3, 2, 1].map((star) => {
                const n = distribution[star - 1]!;
                return (
                  <li key={star} className="flex items-center gap-3 text-sm tabular-nums">
                    <span className="w-12 shrink-0">{star} star{star > 1 ? "s" : ""}</span>
                    <span aria-hidden="true" className="bg-panel h-2 flex-1 overflow-hidden rounded-full">
                      <span className="bg-gold block h-full rounded-full" style={{ width: `${(n / total) * 100}%` }} />
                    </span>
                    <span className="text-muted-foreground w-10 shrink-0 text-right">{n}</span>
                  </li>
                );
              })}
            </ul>
          )}
          {link && (
            <a href={link.href} rel="noopener" className="text-gold-text focus-visible:ring-ring/50 mt-6 inline-flex min-h-11 items-center font-medium underline underline-offset-4 focus-visible:ring-[3px] focus-visible:outline-hidden">
              {link.label}
            </a>
          )}
        </div>
        {reviews && reviews.length > 0 && (
          <ul className="grid gap-4 sm:grid-cols-2">
            {reviews.map((r) => (
              <li key={`${r.author}-${r.text}`} className="bg-card border-hairline rounded-2xl border p-5">
                <Stars rating={r.rating} />
                <p className="mt-3 text-sm leading-6">{r.text}</p>
                <p className="text-muted-foreground mt-4 text-xs">
                  {r.author}
                  {r.date ? ` · ${r.date}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
