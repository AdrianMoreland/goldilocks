import { GRAMS_PER_OUNCE } from "./filters";
import type { StoreProduct, TickerPrice } from "./store-types";

export interface PriceFactsFigures {
  /** Euro, cent precision: the product's fine weight at the public spot price. */
  metalValue: number;
  /** Euro per troy ounce, the figure the metal value was worked from. */
  spot: number;
  /** Sell price less metal value; null when the price is not above it (a last known price against a newer spot). */
  aboveMetal: number | null;
}

/**
 * Display figures behind a price, from the public catalogue only. The price itself is shown as sent, never recomputed.
 * The catalogue's weight is the fine metal weight, so fineness is not applied again (as in premiumOverSpot).
 */
export function priceFacts(product: Pick<StoreProduct, "metal" | "weightGrams" | "sellPrice">, spot: readonly TickerPrice[]): PriceFactsFigures | null {
  const price = spot.find((s) => s.metal === product.metal)?.price;
  if (product.sellPrice === null || !price || product.weightGrams <= 0) return null;
  const metalValue = Math.round((price / GRAMS_PER_OUNCE) * product.weightGrams * 100) / 100;
  const above = Math.round((product.sellPrice - metalValue) * 100) / 100;
  return { metalValue, spot: price, aboveMetal: above > 0 ? above : null };
}
