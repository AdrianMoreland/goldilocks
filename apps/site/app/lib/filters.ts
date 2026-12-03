import { isBranchCode, type BranchCode } from "../config/company";
import { AVAILABILITIES, METALS, PRODUCT_TYPES, type Availability, type Metal, type ProductType, type StoreProduct } from "./store-types";

export const SORTS = ["recommended", "per-gram", "price-asc", "price-desc", "weight"] as const;
export type SortKey = (typeof SORTS)[number];
export const VIEWS = ["grid", "table"] as const;
export type ViewMode = (typeof VIEWS)[number];

export type Range = [number, number];

export interface StoreFilterState {
  /** Free text: name, mint, metal, type and weights such as "1 oz" or "100 g". */
  search: string;
  metals: Metal[];
  types: ProductType[];
  /** Collect from: only products in stock at this branch. Null means any branch. */
  branch: BranchCode | null;
  mints: string[];
  availability: Availability[];
  /** Grams. Null means the full extent of the catalogue. */
  weight: Range | null;
  /** Euro. Null means the full extent of the catalogue. */
  price: Range | null;
}

export interface StoreQuery {
  filters: StoreFilterState;
  sort: SortKey;
  view: ViewMode;
}

export const emptyFilters = (): StoreFilterState => ({ search: "", metals: [], types: [], branch: null, mints: [], availability: [], weight: null, price: null });

export interface Bounds {
  weight: Range;
  price: Range;
}

/** The extent of the catalogue, used as the slider ends. Prices of unpriced products are ignored. */
export function boundsOf(products: StoreProduct[]): Bounds {
  const weights = products.map((p) => p.weightGrams);
  const prices = products.flatMap((p) => (p.sellPrice === null ? [] : [p.sellPrice]));
  return {
    weight: weights.length ? [Math.floor(Math.min(...weights)), Math.ceil(Math.max(...weights))] : [0, 1],
    price: prices.length ? [Math.floor(Math.min(...prices)), Math.ceil(Math.max(...prices))] : [0, 1],
  };
}

export const mintsOf = (products: StoreProduct[]): string[] =>
  [...new Set(products.flatMap((p) => (p.mint ? [p.mint] : [])))].sort((a, b) => a.localeCompare(b));

const pick = <T extends string>(values: string[], allowed: readonly T[]): T[] => allowed.filter((a) => values.includes(a));

function parseRange(raw: string | null): Range | null {
  if (!raw) return null;
  const [a, b] = raw.split("-").map(Number);
  if (a === undefined || b === undefined || !Number.isFinite(a) || !Number.isFinite(b)) return null;
  return a <= b ? [a, b] : [b, a];
}

const list = (params: URLSearchParams, key: string) => params.getAll(key).flatMap((v) => v.split(",")).filter(Boolean);

export function parseQuery(params: URLSearchParams): StoreQuery {
  const sort = params.get("sort");
  const branch = params.get("collect");
  return {
    filters: {
      search: (params.get("q") ?? "").slice(0, 80),
      metals: pick(list(params, "metal"), METALS),
      types: pick(list(params, "type"), PRODUCT_TYPES),
      branch: isBranchCode(branch) ? branch : null,
      mints: list(params, "mint"),
      availability: pick(list(params, "availability"), AVAILABILITIES),
      weight: parseRange(params.get("weight")),
      price: parseRange(params.get("price")),
    },
    sort: SORTS.find((s) => s === sort) ?? "recommended",
    view: params.get("view") === "table" ? "table" : "grid",
  };
}

/** Defaults are left out of the URL so a clean store page has a clean address. */
export function toSearchParams(query: StoreQuery): URLSearchParams {
  const params = new URLSearchParams();
  const { filters } = query;
  if (filters.search.trim()) params.set("q", filters.search.trim());
  for (const [key, values] of [["metal", filters.metals], ["type", filters.types], ["mint", filters.mints], ["availability", filters.availability]] as const) {
    if (values.length) params.set(key, values.join(","));
  }
  if (filters.branch) params.set("collect", filters.branch);
  if (filters.weight) params.set("weight", filters.weight.join("-"));
  if (filters.price) params.set("price", filters.price.join("-"));
  if (query.sort !== "recommended") params.set("sort", query.sort);
  if (query.view !== "grid") params.set("view", query.view);
  return params;
}

export function activeFilterCount(filters: StoreFilterState): number {
  return (
    (filters.search.trim() ? 1 : 0) +
    filters.metals.length +
    filters.types.length +
    (filters.branch ? 1 : 0) +
    filters.mints.length +
    filters.availability.length +
    (filters.weight ? 1 : 0) +
    (filters.price ? 1 : 0)
  );
}

const within = (value: number, range: Range) => value >= range[0] && value <= range[1];

export const GRAMS_PER_OUNCE = 31.1035;
const UNIT_GRAMS: Record<string, number> = { oz: GRAMS_PER_OUNCE, ounce: GRAMS_PER_OUNCE, ounces: GRAMS_PER_OUNCE, g: 1, gram: 1, grams: 1, kg: 1000, kilo: 1000 };
const WEIGHT_PATTERN = /(\d+(?:[.,]\d+)?|\d+\/\d+)\s*(oz|ounces?|g|grams?|kg|kilo)\b/g;

/** A weight written in the search box, in grams: "1 oz", "100g", "1/2 oz", "1.5 kg". */
function parseAmount(text: string): number {
  if (text.includes("/")) {
    const [a, b] = text.split("/").map(Number);
    return (a ?? 0) / (b || 1);
  }
  return Number(text.replace(",", "."));
}

/** Matches when every weight in the query fits the product and every other word appears in its name, mint, metal or type. */
export function matchesSearch(product: StoreProduct, query: string): boolean {
  const text = query.trim().toLowerCase();
  if (!text) return true;
  const weights: number[] = [];
  const words = text
    .replace(WEIGHT_PATTERN, (_, amount: string, unit: string) => {
      weights.push(parseAmount(amount) * (UNIT_GRAMS[unit] ?? 1));
      return " ";
    })
    .split(/\s+/)
    .filter(Boolean);
  // Weights in the catalogue are rounded (31.1 for an ounce), so a small tolerance applies.
  if (!weights.every((grams) => Math.abs(product.weightGrams - grams) <= Math.max(0.15, grams * 0.002))) return false;
  const haystack = [product.name, product.mint ?? "", product.metal, product.type, product.type === "coin" ? "coins" : "bars"].join(" ").toLowerCase();
  return words.every((word) => haystack.includes(word.replace(/s$/, "")));
}

export function applyFilters(products: StoreProduct[], f: StoreFilterState): StoreProduct[] {
  return products.filter(
    (p) =>
      matchesSearch(p, f.search) &&
      (!f.metals.length || f.metals.includes(p.metal)) &&
      (!f.types.length || f.types.includes(p.type)) &&
      (!f.branch || p.branches.includes(f.branch)) &&
      (!f.mints.length || (p.mint !== null && f.mints.includes(p.mint))) &&
      (!f.availability.length || f.availability.includes(p.availability)) &&
      (!f.weight || within(p.weightGrams, f.weight)) &&
      // A price filter hides products with no price: they cannot be compared against it.
      (!f.price || (p.sellPrice !== null && within(p.sellPrice, f.price))),
  );
}

const METAL_ORDER: Record<Metal, number> = { gold: 0, silver: 1, platinum: 2, palladium: 3 };
const nullsLast = (a: number | null, b: number | null) => (a === null ? (b === null ? 0 : 1) : b === null ? -1 : a - b);

/** The best sellers lead the Recommended sort, in this order. */
const FEATURED_GROUPS: { type: ProductType; grams: number }[] = [
  { type: "bar", grams: GRAMS_PER_OUNCE },
  { type: "coin", grams: GRAMS_PER_OUNCE },
  { type: "bar", grams: 50 },
  { type: "bar", grams: 100 },
  { type: "bar", grams: 1000 },
];
const WEIGHT_TOLERANCE = 0.1;

/** The product's place among the featured groups, or the number of groups when it is in none. */
export function featuredGroup(product: Pick<StoreProduct, "type" | "weightGrams">): number {
  const index = FEATURED_GROUPS.findIndex((g) => g.type === product.type && Math.abs(product.weightGrams - g.grams) <= WEIGHT_TOLERANCE);
  return index === -1 ? FEATURED_GROUPS.length : index;
}

/**
 * Recommended: 1 oz bars, 1 oz coins, 50 g bars, 100 g bars and 1 kg bars first, in that order, with gold before silver,
 * platinum and palladium inside each group; then everything else by price per gram, low to high. Ties fall back to
 * price per gram, then name, so the order is stable whatever order the catalogue arrives in.
 */
export function compareRecommended(a: StoreProduct, b: StoreProduct): number {
  const ga = featuredGroup(a);
  const gb = featuredGroup(b);
  if (ga !== gb) return ga - gb;
  if (ga < FEATURED_GROUPS.length && a.metal !== b.metal) return METAL_ORDER[a.metal] - METAL_ORDER[b.metal];
  return nullsLast(a.pricePerGram, b.pricePerGram) || a.name.localeCompare(b.name);
}

/** Sorting never mutates the input. */
export function sortProducts(products: StoreProduct[], sort: SortKey): StoreProduct[] {
  const out = [...products];
  switch (sort) {
    case "price-asc":
      return out.sort((a, b) => nullsLast(a.sellPrice, b.sellPrice));
    case "price-desc":
      return out.sort((a, b) => (a.sellPrice === null ? (b.sellPrice === null ? 0 : 1) : b.sellPrice === null ? -1 : b.sellPrice - a.sellPrice));
    case "per-gram":
      return out.sort((a, b) => nullsLast(a.pricePerGram, b.pricePerGram));
    case "weight":
      return out.sort((a, b) => a.weightGrams - b.weightGrams);
    default:
      return out.sort(compareRecommended);
  }
}
