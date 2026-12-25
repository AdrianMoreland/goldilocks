import { computeHoldings, GRAMS_PER_TROY_OUNCE } from "@goldilocks/shared-types";

import type { CartLine } from "./cart";
import type { StoreProduct, TickerPrice } from "./store-types";

export interface HoldingValue {
  line: CartLine;
  /** Undefined when the product is no longer in the catalogue. */
  product: StoreProduct | undefined;
  /** Euro value of the metal at today's spot, or null without a product or a spot price. */
  value: number | null;
}

export interface PortfolioValue {
  lines: HoldingValue[];
  /** Null when there are no lines or any line has no value, so a part total is never shown as the whole. */
  total: number | null;
}

// computeHoldings returns money as printed text ("13,530.00").
const toNumber = (money: string) => Number(money.replace(/,/g, ""));

/**
 * What the metal in a set of pieces is worth at spot, valued the way a holdings recap is (computeHoldings). The
 * catalogue's weight is the fine metal weight. This is not a price anyone offers to buy at.
 */
export function portfolioValue(lines: CartLine[], products: StoreProduct[], spot: readonly TickerPrice[]): PortfolioValue {
  const byId = new Map(products.map((p) => [p.id, p]));
  const valued = lines.map((line): HoldingValue => {
    const product = byId.get(line.productId);
    const price = spot.find((s) => s.metal === product?.metal)?.price;
    if (!product || !price) return { line, product, value: null };
    const oz = ((product.weightGrams * line.quantity) / GRAMS_PER_TROY_OUNCE).toFixed(6);
    const result = computeHoldings([{ oz, cost: "0" }], price.toFixed(6));
    return { line, product, value: result ? toNumber(result.totalValue) : null };
  });
  const total = valued.length > 0 && valued.every((l) => l.value !== null) ? Math.round(valued.reduce((sum, l) => sum + l.value! * 100, 0)) / 100 : null;
  return { lines: valued, total };
}

export const WEIGHT_UNITS = ["g", "kg", "oz"] as const;
export type WeightUnit = (typeof WEIGHT_UNITS)[number];

const GRAMS_PER_UNIT: Record<WeightUnit, number> = { g: 1, kg: 1000, oz: GRAMS_PER_TROY_OUNCE };

/**
 * A typed weight: digits with an optional dot or comma decimal, nothing else, so "1/4" or "1e3" is never read as
 * another number. "1,000" is refused too: it could mean one or a thousand. Null when it is not a positive number.
 */
export function parseWeight(raw: string): number | null {
  const text = raw.trim();
  if (!/^(\d+([.,]\d*)?|[.,]\d+)$/.test(text) || /^[1-9]\d{0,2},\d{3}$/.test(text)) return null;
  const value = Number(text.replace(",", "."));
  return value > 0 ? value : null;
}

export const convertWeight = (value: number, from: WeightUnit, to: WeightUnit): number => (value * GRAMS_PER_UNIT[from]) / GRAMS_PER_UNIT[to];
