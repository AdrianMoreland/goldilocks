import type { Metal, StoreProduct } from "./store-types";

export type BasketKind = "either" | "coin" | "bar";

/** What a basket favours: the most metal per euro, coins that are easiest to sell back, or small pieces to give. */
export type BasketStrategy = "metal" | "resale" | "gift";
export const BASKET_STRATEGIES: readonly BasketStrategy[] = ["metal", "resale", "gift"];

export interface BasketRequest {
  metal: Metal;
  /** Euro the customer would like to spend. */
  budget: number;
  kind: BasketKind;
  strategy?: BasketStrategy;
}

/** Coins every dealer buys back without question. */
export const RESALE_MINTS = ["Royal Canadian Mint", "The Royal Mint", "US Mint", "Rand Refinery", "Austrian Mint", "Perth Mint"];
/** A gift piece weighs at most this (gold, platinum, palladium); silver pieces up to one ounce. */
const GIFT_MAX_GRAMS = 10;
const GIFT_MAX_GRAMS_SILVER = 31.2;
/** A gift basket holds at most this many of one piece, so it stays a mix. */
const GIFT_MAX_EACH = 5;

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
 * price and unavailable products are never suggested. Null when nothing fits. The "resale" strategy uses only
 * coins from well-known mints, largest first; "gift" uses small pieces, at most five of each.
 */
export function suggestBasket(products: StoreProduct[], { metal, budget, kind, strategy = "metal" }: BasketRequest): Basket | null {
  if (!Number.isFinite(budget) || budget <= 0) return null;
  const giftMax = metal === "silver" ? GIFT_MAX_GRAMS_SILVER : GIFT_MAX_GRAMS;
  const candidates = products
    .filter((p) => p.metal === metal && (kind === "either" || p.type === kind) && p.availability !== "unavailable" && p.sellPrice !== null && p.pricePerGram !== null && p.sellPrice > 0)
    .filter((p) => (strategy === "resale" ? p.type === "coin" && p.mint !== null && RESALE_MINTS.includes(p.mint) : strategy === "gift" ? p.weightGrams <= giftMax : true))
    .sort((a, b) => (strategy === "resale" ? b.weightGrams - a.weightGrams : 0) || a.pricePerGram! - b.pricePerGram! || b.weightGrams - a.weightGrams);

  let remaining = budget * (1 + BASKET_HEADROOM);
  const lines: BasketLine[] = [];
  for (const product of candidates) {
    if (lines.length === BASKET_MAX_LINES) break;
    const fits = Math.floor(cents(remaining) / product.sellPrice!);
    const quantity = strategy === "gift" ? Math.min(fits, GIFT_MAX_EACH) : fits;
    if (quantity < 1) continue;
    lines.push({ product, quantity });
    remaining -= quantity * product.sellPrice!;
  }
  if (!lines.length) return null;

  const total = cents(lines.reduce((sum, l) => sum + l.quantity * l.product.sellPrice!, 0));
  const grams = lines.reduce((sum, l) => sum + l.quantity * l.product.weightGrams, 0);
  return { lines, total, grams, perGram: cents(total / grams), over: cents(Math.max(0, total - budget)) };
}
