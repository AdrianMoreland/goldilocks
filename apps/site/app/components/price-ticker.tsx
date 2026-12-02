import { Link } from "react-router";

import { en } from "../i18n/en";
import { formatEuro, formatEuroCents, formatSignedPercent } from "../lib/format";
import type { PriceState, TickerPrice } from "../lib/store-types";

export interface PriceTickerProps {
  /** Null until the first response arrives. */
  prices: TickerPrice[] | null;
  state?: PriceState;
}

/** A one-line strip of live metal prices above the header. Every move carries a sign as well as a position, never colour alone. */
export function PriceTicker({ prices, state = "live" }: PriceTickerProps) {
  return (
    <div role="region" aria-label={en.ticker.label} className="bg-inverse text-inverse-foreground flex flex-wrap items-center gap-x-6 gap-y-1 px-4 py-1.5 text-xs font-medium tabular-nums sm:px-6 lg:px-8 print:hidden">
      {state === "stale" ? (
        <span>{en.ticker.stale}</span>
      ) : prices === null ? (
        <span>{en.ticker.loading}</span>
      ) : (
        prices.map((p) => (
          <Link key={p.metal} to={`/prices/${p.metal}/`} className="hover:underline">
            <span>{p.label}</span> {p.metal === "silver" ? formatEuroCents(p.price) : formatEuro(p.price)} {formatSignedPercent(p.changePercent)}
          </Link>
        ))
      )}
    </div>
  );
}
