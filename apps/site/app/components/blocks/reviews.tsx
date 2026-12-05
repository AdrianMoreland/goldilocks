import { Star } from "../icons";

export interface ReviewItem {
  author: string;
  /** 1 to 5. */
  rating: number;
  title?: string;
  text: string;
  date?: string;
}

export interface ReviewsProps {
  eyebrow?: string;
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

function Stars({ rating, size = 16 }: { rating: number; size?: number }) {
  return (
    <span className="inline-flex gap-0.5" role="img" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={size} className={n <= Math.round(rating) ? "fill-gold text-gold" : "text-hairline fill-none"} />
      ))}
    </span>
  );
}

/**
 * Reviews (reui review-3): an eyebrow and heading, a summary card (score, stars, "based on", star bars, a button) and
 * a "Recent reviews" list beside it. It draws only what it is given. With just a count it shows the count and the
 * link in the card, and the card runs the full width; it never invents a score, a bar or a review.
 */
export function Reviews({ eyebrow = "Reviews", heading, source, count, asOf, score, distribution, reviews, link }: ReviewsProps) {
  const total = distribution?.reduce((a, b) => a + b, 0) ?? 0;
  const hasList = Boolean(reviews && reviews.length > 0);
  const basis = `${score !== undefined ? `Based on ${count} ratings on` : "Customers who rated us on"} ${source}${asOf ? ` (${asOf})` : ""}`;
  return (
    <section aria-labelledby="reviews" className="px-4 py-12 sm:px-6 sm:py-16 lg:px-8 xl:px-20">
      <div className="mx-auto max-w-[1312px]">
        <p className="text-muted-foreground text-xs font-medium tracking-[0.2em] uppercase">{eyebrow}</p>
        <h2 id="reviews" className="mt-2 text-3xl sm:text-4xl">
          {heading}
        </h2>
        <div className={`mt-8 grid gap-8 ${hasList ? "lg:grid-cols-[minmax(0,19rem)_1fr] lg:gap-10" : ""}`}>
          <div className={`bg-card border-hairline rounded-3xl border p-6 ${hasList ? "" : "flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between"}`}>
            <div>
              <div className="flex items-end gap-3">
                <p className="font-heading text-6xl leading-none tabular-nums">{score !== undefined ? score.toFixed(1) : count}</p>
                {score !== undefined && <p className="text-muted-foreground pb-1 text-sm">out of 5</p>}
              </div>
              {score !== undefined && (
                <div className="mt-3">
                  <Stars rating={score} />
                </div>
              )}
              {count !== undefined && <p className="text-muted-foreground mt-3 text-sm">{basis}.</p>}
            </div>
            {distribution && total > 0 && (
              <ul className="mt-6 flex flex-col gap-2" aria-label="Ratings by star">
                {[5, 4, 3, 2, 1].map((star) => {
                  const n = distribution[star - 1]!;
                  return (
                    <li key={star} className="text-muted-foreground flex items-center gap-3 text-xs tabular-nums">
                      <span className="w-6 shrink-0">{star}★</span>
                      <span aria-hidden="true" className="bg-muted h-1.5 flex-1 overflow-hidden rounded-full">
                        <span className="bg-foreground block h-full rounded-full" style={{ width: `${(n / total) * 100}%` }} />
                      </span>
                      <span className="w-10 shrink-0 text-right">{n}</span>
                    </li>
                  );
                })}
              </ul>
            )}
            {link && (
              <a href={link.href} rel="noopener" className={`bg-foreground text-background focus-visible:ring-ring/50 inline-flex h-11 items-center justify-center rounded-lg px-6 text-sm font-medium focus-visible:ring-[3px] focus-visible:outline-hidden ${hasList ? "mt-6 w-full" : "shrink-0"}`}>
                {link.label}
              </a>
            )}
          </div>
          {hasList && (
            <div>
              <h3 className="text-lg">Recent reviews</h3>
              <ul className="divide-hairline mt-2 divide-y">
                {reviews!.map((r) => (
                  <li key={`${r.author}-${r.text}`} className="py-6">
                    <div className="flex items-center gap-3">
                      <span aria-hidden="true" className="bg-gold-soft text-gold-text flex size-10 items-center justify-center rounded-full text-sm font-semibold">
                        {r.author.slice(0, 1).toUpperCase()}
                      </span>
                      <div>
                        <p className="text-sm font-medium">{r.author}</p>
                        <p className="text-muted-foreground flex items-center gap-2 text-xs">
                          <Stars rating={r.rating} size={13} />
                          {r.date}
                        </p>
                      </div>
                    </div>
                    {r.title && <p className="mt-3 font-medium">{r.title}</p>}
                    <p className="text-muted-foreground mt-2 text-sm leading-6">{r.text}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
