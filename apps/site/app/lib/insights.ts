import { BRANCHES, SUPPLIER_ORDER_DAYS, type BranchCode } from "../config/company";
import { estimateCollectionDate } from "./dates";
import { applyFilters, GRAMS_PER_OUNCE, type StoreFilterState } from "./filters";
import { AVAILABILITIES, METALS, PRODUCT_TYPES, type Availability, type Metal, type ProductType, type StoreProduct, type TickerPrice } from "./store-types";

/**
 * Premium over spot in percent: how far the price sits above the value of the metal it holds. The catalogue's weight
 * is the fine metal weight (a Krugerrand is listed at 31.1 g), so fineness is not applied again. Null without a price.
 */
export function premiumOverSpot(product: Pick<StoreProduct, "metal" | "weightGrams" | "sellPrice">, spot: readonly TickerPrice[]): number | null {
  const price = spot.find((s) => s.metal === product.metal)?.price;
  if (product.sellPrice === null || !price || product.weightGrams <= 0) return null;
  const metalValue = (price / GRAMS_PER_OUNCE) * product.weightGrams;
  return Math.round((product.sellPrice / metalValue - 1) * 1000) / 10;
}

/**
 * The earliest collection date shown on a card: the soonest branch holding the product. Supplier orders and
 * unavailable products have no date here (their badge says the supplier time).
 */
export function earliestReady(product: Pick<StoreProduct, "availability" | "branches">, now: Date): Date | null {
  if (product.availability !== "in-stock" || product.branches.length === 0) return null;
  const lead = Math.min(...BRANCHES.filter((b) => product.branches.includes(b.code)).map((b) => b.collectionLeadDays));
  return Number.isFinite(lead) ? estimateCollectionDate(now, lead) : null;
}

/** When a supplier order could be collected, at the latest of the quoted supplier days. */
export const supplierReady = (now: Date, leadDays = 1) => estimateCollectionDate(new Date(now.getTime() + SUPPLIER_ORDER_DAYS.max * 86_400_000), leadDays);

export interface FacetCounts {
  metals: Record<Metal, number>;
  types: Record<ProductType, number>;
  availability: Record<Availability, number>;
  mints: Record<string, number>;
  branches: Record<BranchCode, number>;
  inStock: number;
}

const countBy = <K extends string>(keys: readonly K[], products: StoreProduct[], has: (p: StoreProduct, k: K) => boolean) =>
  Object.fromEntries(keys.map((k) => [k, products.filter((p) => has(p, k)).length])) as Record<K, number>;

/**
 * How many products each filter option would show, given every other active filter. An option's own group is left
 * out, so ticking a second metal shows what it adds rather than zero.
 */
export function facetCounts(products: StoreProduct[], filters: StoreFilterState, mints: string[]): FacetCounts {
  const without = (patch: Partial<StoreFilterState>) => applyFilters(products, { ...filters, ...patch });
  return {
    metals: countBy(METALS, without({ metals: [] }), (p, k) => p.metal === k),
    types: countBy(PRODUCT_TYPES, without({ types: [] }), (p, k) => p.type === k),
    availability: countBy(AVAILABILITIES, without({ availability: [] }), (p, k) => p.availability === k),
    mints: countBy(mints, without({ mints: [] }), (p, k) => p.mint === k),
    branches: countBy(
      BRANCHES.map((b) => b.code),
      without({ branch: null }),
      (p, k) => p.branches.includes(k),
    ),
    inStock: without({ availability: [] }).filter((p) => p.availability === "in-stock").length,
  };
}

/** True when the In-stock-only switch is on: availability narrowed to in stock and nothing else. */
export const isInStockOnly = (filters: StoreFilterState) => filters.availability.length === 1 && filters.availability[0] === "in-stock";

const sameWeight = (a: number, b: number) => Math.abs(a - b) <= Math.max(0.15, b * 0.01);

export interface SimilarProduct {
  product: StoreProduct;
  /** Euro above (positive) or below (negative) the product being viewed. */
  delta: number;
}

/** Other priced products of the same metal and weight, cheapest first, for "Similar" in the details panel. */
export function similarProducts(product: StoreProduct, products: StoreProduct[], limit = 3): SimilarProduct[] {
  if (product.sellPrice === null) return [];
  return products
    .filter((p) => p.id !== product.id && p.metal === product.metal && sameWeight(p.weightGrams, product.weightGrams) && p.sellPrice !== null && p.availability !== "unavailable")
    .sort((a, b) => a.sellPrice! - b.sellPrice! || a.name.localeCompare(b.name))
    .slice(0, limit)
    .map((p) => ({ product: p, delta: Math.round(p.sellPrice! - product.sellPrice!) }));
}

/**
 * Other sizes of the same product family (same metal, type and mint), one per weight, for the weight buttons in the
 * details panel. Includes the product itself. Empty when the product has no mint (the family cannot be told).
 */
export function sizeSiblings(product: StoreProduct, products: StoreProduct[]): StoreProduct[] {
  if (!product.mint) return [];
  const family = products.filter((p) => p.metal === product.metal && p.type === product.type && p.mint === product.mint);
  const byWeight = new Map<number, StoreProduct>();
  for (const p of family) {
    const key = Math.round(p.weightGrams * 10) / 10;
    const current = byWeight.get(key);
    const better = p.id === product.id || (current?.id !== product.id && (!current || (p.pricePerGram ?? Infinity) < (current.pricePerGram ?? Infinity)));
    if (!current || better) byWeight.set(key, p);
  }
  const siblings = [...byWeight.values()].sort((a, b) => b.weightGrams - a.weightGrams);
  return siblings.length > 1 ? siblings : [];
}

export interface BiggerBar {
  bar: StoreProduct;
  /** How many of the small bars it replaces. */
  count: number;
  /** Euro saved, from the two prices as served. */
  saving: number;
}

/**
 * The larger bar (same metal, mint and fineness, the same total weight as `count` of these) that saves the most, or
 * null. An in-stock line is only offered an in-stock bar. Coins are left out: their sizes are not interchangeable.
 */
export function biggerBarSwap(product: StoreProduct, quantity: number, products: StoreProduct[]): BiggerBar | null {
  if (product.type !== "bar" || !product.mint || product.sellPrice === null || product.availability === "unavailable") return null;
  let best: BiggerBar | null = null;
  for (const bar of products) {
    if (bar.type !== "bar" || bar.metal !== product.metal || bar.mint !== product.mint || bar.purity !== product.purity || bar.sellPrice === null) continue;
    if (bar.availability === "unavailable" || (product.availability === "in-stock" && bar.availability !== "in-stock")) continue;
    const count = Math.round(bar.weightGrams / product.weightGrams);
    if (count < 2 || count > quantity || !sameWeight(count * product.weightGrams, bar.weightGrams)) continue;
    const saving = Math.round((count * product.sellPrice - bar.sellPrice) * 100) / 100;
    if (saving > 0 && (!best || saving > best.saving)) best = { bar, count, saving };
  }
  return best;
}

/** "1 oz", "1/2 oz", "100 g": the label of a weight button. */
export function weightLabel(grams: number): string {
  const oz = grams / GRAMS_PER_OUNCE;
  for (const [value, label] of [[1, "1"], [0.5, "1/2"], [0.25, "1/4"], [0.1, "1/10"], [2, "2"], [5, "5"], [10, "10"]] as const) {
    if (Math.abs(oz - value) <= value * 0.01) return `${label} oz`;
  }
  return grams >= 1000 ? `${Math.round(grams / 100) / 10} kg` : `${Math.round(grams * 10) / 10} g`;
}

export interface RangeTile {
  key: "gold-coins" | "gold-bars" | "silver" | "pgm";
  metals: Metal[];
  types: ProductType[];
  count: number;
  /** Lowest price in the range, whole euro, or null when nothing has a price. */
  from: number | null;
}

const TILES: Omit<RangeTile, "count" | "from">[] = [
  { key: "gold-coins", metals: ["gold"], types: ["coin"] },
  { key: "gold-bars", metals: ["gold"], types: ["bar"] },
  { key: "silver", metals: ["silver"], types: [] },
  { key: "pgm", metals: ["platinum", "palladium"], types: [] },
];

/** The four shop-by-range tiles in the hero, with live counts and from-prices. */
export function rangeTiles(products: StoreProduct[]): RangeTile[] {
  return TILES.map((tile) => {
    const inRange = products.filter((p) => tile.metals.includes(p.metal) && (!tile.types.length || tile.types.includes(p.type)) && p.availability !== "unavailable");
    const prices = inRange.flatMap((p) => (p.sellPrice === null ? [] : [p.sellPrice]));
    return { ...tile, count: inRange.length, from: prices.length ? Math.min(...prices) : null };
  });
}

/** The first in-stock, priced products in a given order, for the empty-cart shortcuts. */
export const popularPicks = (sorted: StoreProduct[], limit = 3) => sorted.filter((p) => p.availability === "in-stock" && p.sellPrice !== null).slice(0, limit);
