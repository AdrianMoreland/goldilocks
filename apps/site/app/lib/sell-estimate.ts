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
  /** Fineness printed on the product, parts per thousand (999.9), for the melt value. */
  fineness?: number;
}

/** Jewellery and scrap is taken in these three purities, gold only. Fineness is parts per thousand. */
export const JEWELLERY_PURITIES = [
  { carat: 21, fineness: 875 },
  { carat: 22, fineness: 917 },
  { carat: 24, fineness: 999 },
] as const;
export type JewelleryFineness = (typeof JEWELLERY_PURITIES)[number]["fineness"];

export const isJewelleryFineness = (n: unknown): n is JewelleryFineness => JEWELLERY_PURITIES.some((p) => p.fineness === n);

/**
 * What we pay per gram of gold jewellery, by fineness, in euro. null = no rate yet, so the line shows "Price on
 * request". The owner will supply these; they are not worked out from the spot price or the bullion rate here.
 */
export type JewelleryRates = Partial<Record<JewelleryFineness, number | null>>;
export const JEWELLERY_RATES: JewelleryRates = { 875: null, 917: null, 999: null };

/** The likely range around the estimate, plus or minus this percent. */
export const LIKELY_RANGE_PERCENT = 3;

export type SellItem =
  | { id: string; kind: "product"; product: EstimateProduct; quantity: number }
  | { id: string; kind: "custom"; metal: Metal; weight: number; unit: WeightUnit; quantity: number }
  | { id: string; kind: "jewellery"; metal: "gold"; weight: number; unit: WeightUnit; fineness: JewelleryFineness; quantity: number };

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

export function estimateLine(item: SellItem, rates: BuybackRates, jewelleryRates: JewelleryRates = JEWELLERY_RATES): LineEstimate {
  const quantity = clampQuantity(item.quantity);
  if (item.kind === "jewellery") {
    const each = valueOfWeightCents(weightToMilligrams(item.weight, item.unit), jewelleryRates[item.fineness]);
    return { id: item.id, cents: each === null ? null : each * quantity };
  }
  if (item.kind === "product") {
    const price = item.product.buybackPrice;
    return { id: item.id, cents: price == null || price <= 0 ? null : toCents(price) * quantity };
  }
  const each = valueOfWeightCents(weightToMilligrams(item.weight, item.unit), rates[item.metal]);
  return { id: item.id, cents: each === null ? null : each * quantity };
}

export function estimate(items: readonly SellItem[], rates: BuybackRates, jewelleryRates: JewelleryRates = JEWELLERY_RATES): Estimate {
  const lines = items.map((item) => estimateLine(item, rates, jewelleryRates));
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

/** Low and high ends of the likely range around a total, in cents: the total less and plus LIKELY_RANGE_PERCENT. */
export function likelyRange(totalCents: number, percent: number = LIKELY_RANGE_PERCENT): { low: number; high: number } {
  return { low: Math.floor((totalCents * (100 - percent)) / 100), high: Math.ceil((totalCents * (100 + percent)) / 100) };
}

/** Grams of one item of a line, or 0 when it has no weight. */
function gramsOf(item: SellItem): number {
  if (item.kind === "product") return item.product.weightGrams;
  return weightToMilligrams(item.weight, item.unit) / 1000;
}

/** Fineness of a line in parts per thousand, or null when it is not known. */
function finenessOf(item: SellItem): number | null {
  if (item.kind === "jewellery") return item.fineness;
  if (item.kind === "product") return item.product.fineness ?? null;
  return 1000;
}

/** Metal a line is made of. */
export const metalOf = (item: SellItem): Metal => (item.kind === "product" ? item.product.metal : item.metal);

/**
 * Melt value: the spot value of the fine metal in the items, in cents. It is a reference, not an offer. Lines whose
 * weight, fineness or metal has no spot price are left out and `complete` is false.
 */
export function meltValue(items: readonly SellItem[], spotPerOunce: Partial<Record<Metal, number>>): { cents: number; complete: boolean } {
  let cents = 0;
  let complete = true;
  for (const item of items) {
    const spot = spotPerOunce[metalOf(item)];
    const fineness = finenessOf(item);
    const grams = gramsOf(item);
    if (!spot || spot <= 0 || fineness == null || grams <= 0) {
      complete = false;
      continue;
    }
    cents += Math.floor(((grams * (fineness / 1000)) / GRAMS_PER_TROY_OUNCE) * toCents(spot)) * clampQuantity(item.quantity);
  }
  return { cents, complete };
}

/** The priced total of each metal, in cents, for the split bar. Metals with nothing priced are left out. */
export function splitByMetal(items: readonly SellItem[], lines: readonly LineEstimate[]): { metal: Metal; cents: number }[] {
  const totals = new Map<Metal, number>();
  items.forEach((item, i) => {
    const cents = lines[i]?.cents;
    if (cents == null) return;
    totals.set(metalOf(item), (totals.get(metalOf(item)) ?? 0) + cents);
  });
  return [...totals.entries()].map(([metal, cents]) => ({ metal, cents })).filter((t) => t.cents > 0);
}

/** A weight as text for a line: "12 g" or "1.5 oz". */
const trimNumber = (n: number) => String(Number(n.toFixed(3)));
export const formatEnteredWeight = (weight: number, unit: WeightUnit): string => `${trimNumber(weight)} ${unit}`;

/** What the visitor's list keeps in the browser: the item as picked, with prices left out (they are read fresh). */
export function serializeItems(items: readonly SellItem[]): string {
  return JSON.stringify(items.map((i) => (i.kind === "product" ? { ...i, product: { ...i.product, buybackPrice: null } } : i)));
}

const isMetal = (m: unknown): m is Metal => m === "gold" || m === "silver" || m === "platinum" || m === "palladium";
const isUnit = (u: unknown): u is WeightUnit => u === "g" || u === "oz";

/** Reads a saved list back, dropping anything that is not a well-formed line. Never throws. */
export function parseItems(raw: string | null): SellItem[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const out: SellItem[] = [];
  for (const row of data) {
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    if (typeof r.id !== "string" || typeof r.quantity !== "number") continue;
    const quantity = clampQuantity(r.quantity);
    if (r.kind === "jewellery" && typeof r.weight === "number" && weightToMilligrams(r.weight, isUnit(r.unit) ? r.unit : "g") > 0 && isUnit(r.unit) && isJewelleryFineness(r.fineness)) {
      out.push({ id: r.id, kind: "jewellery", metal: "gold", weight: r.weight, unit: r.unit, fineness: r.fineness, quantity });
    } else if (r.kind === "product" && r.product && typeof r.product === "object") {
      const p = r.product as Record<string, unknown>;
      if (typeof p.id === "string" && typeof p.name === "string" && isMetal(p.metal) && (p.type === "coin" || p.type === "bar") && typeof p.weightGrams === "number") {
        out.push({ id: r.id, kind: "product", quantity, product: { id: p.id, name: p.name, metal: p.metal, type: p.type, weightGrams: p.weightGrams, buybackPrice: null, fineness: typeof p.fineness === "number" ? p.fineness : undefined } });
      }
    }
  }
  return out;
}
