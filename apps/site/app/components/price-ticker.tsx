import { useRef } from "react";
import { Link } from "react-router";

import { en } from "../i18n/en";
import { RefreshPricesButton } from "./refresh-prices-button";
import { formatEuro, formatEuroCents, formatSignedPercent } from "../lib/format";
import type { PriceState, TickerPrice } from "../lib/store-types";

export interface PriceTickerProps {
  /** Null until the first response arrives. */
  prices: TickerPrice[] | null;
  state?: PriceState;
}

/** A price whose changed digits roll in from below when it moves; unchanged digits stay still. */
export function RollingNumber({ text }: { text: string }) {
  const previous = useRef(text);
  const before = previous.current;
  previous.current = text;
  // The first differing position and everything after it roll; a longer or shorter number rolls as a whole.
  let from = 0;
  if (before.length === text.length) while (from < text.length && before[from] === text[from]) from++;
  const changed = before !== text;
  return (
    <span className="inline-flex overflow-hidden align-bottom">
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {text.slice(0, changed ? from : text.length)}
        {changed &&
          text
            .slice(from)
            .split("")
            .map((ch, i) => (
              <span key={`${text}-${i}`} className="digit-roll">
                {ch}
              </span>
            ))}
      </span>
    </span>
  );
}

/** A 24-hour line for one metal. Its direction is also in the text (never colour alone). */
export function Sparkline({ points, width = 56, height = 16 }: { points: number[]; width?: number; height?: number }) {
  if (points.length < 2) return null;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const d = points.map((p, i) => `${((i / (points.length - 1)) * width).toFixed(1)},${(height - 1 - ((p - min) / span) * (height - 2)).toFixed(1)}`).join(" ");
  const up = points[points.length - 1]! >= points[0]!;
  return (
    <svg aria-hidden="true" width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={`shrink-0 ${up ? "text-emerald-400 dark:text-emerald-700" : "text-red-400 dark:text-red-700"}`}>
      <polyline fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" points={d} />
    </svg>
  );
}

const direction = (points: number[]) => {
  if (points.length < 2) return en.ticker.flat;
  const delta = points[points.length - 1]! - points[0]!;
  return delta > 0 ? en.ticker.up : delta < 0 ? en.ticker.down : en.ticker.flat;
};

/**
 * The strip of live metal prices above the header: price with rolling digits, day change and a 24-hour sparkline.
 * Every move carries a sign as well as a colour. On a phone the strip scrolls sideways instead of wrapping.
 */
export function PriceTicker({ prices, state = "live" }: PriceTickerProps) {
  return (
    <div role="region" aria-label={en.ticker.label} className="bg-inverse text-inverse-foreground relative flex w-full max-w-full min-w-0 items-center gap-x-6 overflow-x-auto px-4 py-1.5 pointer-coarse:py-0 text-xs font-medium whitespace-nowrap tabular-nums [scrollbar-width:none] sm:px-6 lg:px-8 print:hidden">
      {state === "stale" && (
        <span className="flex shrink-0 items-center gap-3">
          {en.ticker.stale}
          <RefreshPricesButton compact />
        </span>
      )}
      {prices === null ? (
        <span>{en.ticker.loading}</span>
      ) : (
        prices.map((p) => (
          <Link key={p.metal} to={`/prices/${p.metal}/`} className="flex shrink-0 items-center gap-2 hover:underline pointer-coarse:min-h-11">
            <span className="font-semibold">{p.label}</span>
            <RollingNumber text={p.metal === "silver" ? formatEuroCents(p.price) : formatEuro(p.price)} />
            <span className={p.changePercent < 0 ? "text-red-400 dark:text-red-700" : p.changePercent > 0 ? "text-emerald-400 dark:text-emerald-700" : ""}>{formatSignedPercent(p.changePercent)}</span>
            {p.history && p.history.length > 1 && (
              <>
                <Sparkline points={p.history} />
                <span className="sr-only">{en.ticker.trend(p.label, direction(p.history))}</span>
              </>
            )}
          </Link>
        ))
      )}
    </div>
  );
}
