// The sell estimator's maths. Money is integer cents and weight is integer milligrams, so a total never drifts the
// way float sums do. An estimate only: the final price is set after testing and weighing at the branch.
import type { Metal, ProductType } from "./store-types";

export const GRAMS_PER_TROY_OUNCE = 31.1034768;
export const MAX_QUANTITY = 999;
export type WeightUnit = "g" | "oz";

/** What the estimator needs of a catalogue product. */
export interface EstimateProduct {
  id: string;
  name: string;
  metal: Metal;
  type: ProductType;
  weightGrams: number;
  /** Whole euro we pay for it, or null when the catalogue has none. */
  buybackPrice: number | null;
}

export type SellItem =
  | { id: string; kind: "product"; product: EstimateProduct; quantity: number }
  | { id: string; kind: "custom"; metal: Metal; weight: number; unit: WeightUnit; quantity: number };

export interface LineEstimate {
  id: string;
  /** Estimated cents for the whole line, or null when the price is on request. */
  cents: number | null;
}

export interface Estimate {
  lines: LineEstimate[];
  /** Sum of the priced lines, in cents. */
  totalCents: number;
  /** At least one line has no price, so the total leaves it out. */
  hasUnpriced: boolean;
  /** Every line is unpriced (or there are none): there is no total to show. */
  hasTotal: boolean;
}

/** True when the catalogue offers at least one buyback figure (a per-gram rate or a product price). */
export function hasPricedData(rates: BuybackRates, products: readonly { buybackPrice: number | null }[]): boolean {
  return Object.values(rates).some((r) => r != null && r > 0) || products.some((p) => p.buybackPrice != null && p.buybackPrice > 0);
}

export const toCents = (euro: number): number => Math.round(euro * 100);

export const clampQuantity = (n: number): number => (Number.isFinite(n) ? Math.min(MAX_QUANTITY, Math.max(1, Math.round(n))) : 1);

/** A weight entered in g or oz, in whole milligrams. 0 for anything that is not a positive number. */
export function weightToMilligrams(weight: number, unit: WeightUnit): number {
  if (!Number.isFinite(weight) || weight <= 0) return 0;
  return Math.round(weight * (unit === "oz" ? GRAMS_PER_TROY_OUNCE : 1) * 1000);
}

/** Cents for a weight at a per-gram rate, rounded down (what we pay is never rounded up). */
export function valueOfWeightCents(milligrams: number, perGram: number | null | undefined): number | null {
  if (perGram == null || !Number.isFinite(perGram) || perGram <= 0) return null;
  if (milligrams <= 0) return null;
  return Math.floor((milligrams * toCents(perGram)) / 1000);
}

/** Per-gram rate for each metal, taken from the catalogue's spot rows. */
export type BuybackRates = Partial<Record<Metal, number | null>>;

export function estimateLine(item: SellItem, rates: BuybackRates): LineEstimate {
  const quantity = clampQuantity(item.quantity);
  if (item.kind === "product") {
    const price = item.product.buybackPrice;
    return { id: item.id, cents: price == null || price <= 0 ? null : toCents(price) * quantity };
  }
  const each = valueOfWeightCents(weightToMilligrams(item.weight, item.unit), rates[item.metal]);
  return { id: item.id, cents: each === null ? null : each * quantity };
}

export function estimate(items: readonly SellItem[], rates: BuybackRates): Estimate {
  const lines = items.map((item) => estimateLine(item, rates));
  const priced = lines.filter((l): l is LineEstimate & { cents: number } => l.cents !== null);
  return {
    lines,
    totalCents: priced.reduce((sum, l) => sum + l.cents, 0),
    hasUnpriced: priced.length < lines.length,
    hasTotal: priced.length > 0,
  };
}

const euro = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Cents as euro text, "€1,234.50". */
export const formatCents = (cents: number): string => euro.format(cents / 100);
