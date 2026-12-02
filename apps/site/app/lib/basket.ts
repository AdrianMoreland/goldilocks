import type { Metal, StoreProduct } from "./store-types";

export type BasketKind = "either" | "coin" | "bar";

export interface BasketRequest {
  metal: Metal;
  /** Euro the customer would like to spend. */
  budget: number;
  kind: BasketKind;
}

export interface BasketLine {
  product: StoreProduct;
  quantity: number;
}

export interface Basket {
  lines: BasketLine[];
  total: number;
  grams: number;
  /** Euro per gram across the whole basket. */
  perGram: number;
  /** Euro above the budget (0 when within it). */
  over: number;
}

/** A basket may go this far above the amount asked for, so a good piece is not missed by a few euro. */
export const BASKET_HEADROOM = 0.05;
export const BASKET_MAX_LINES = 3;

const cents = (n: number) => Math.round(n * 100) / 100;

/**
 * One suggested basket for an amount: greedily take the best price-per-gram products of that metal (and type) that
 * still fit, as many of each as fit, in at most three lines, going at most 5% over the amount. Products without a
 * price and unavailable products are never suggested. Null when nothing fits.
 */
export function suggestBasket(products: StoreProduct[], { metal, budget, kind }: BasketRequest): Basket | null {
  if (!Number.isFinite(budget) || budget <= 0) return null;
  const candidates = products
    .filter((p) => p.metal === metal && (kind === "either" || p.type === kind) && p.availability !== "unavailable" && p.sellPrice !== null && p.pricePerGram !== null && p.sellPrice > 0)
    .sort((a, b) => a.pricePerGram! - b.pricePerGram! || b.weightGrams - a.weightGrams);

  let remaining = budget * (1 + BASKET_HEADROOM);
  const lines: BasketLine[] = [];
  for (const product of candidates) {
    if (lines.length === BASKET_MAX_LINES) break;
    const quantity = Math.floor(cents(remaining) / product.sellPrice!);
    if (quantity < 1) continue;
    lines.push({ product, quantity });
    remaining -= quantity * product.sellPrice!;
  }
  if (!lines.length) return null;

  const total = cents(lines.reduce((sum, l) => sum + l.quantity * l.product.sellPrice!, 0));
  const grams = lines.reduce((sum, l) => sum + l.quantity * l.product.weightGrams, 0);
  return { lines, total, grams, perGram: cents(total / grams), over: cents(Math.max(0, total - budget)) };
}
