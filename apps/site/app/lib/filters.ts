import { AVAILABILITIES, METALS, PRODUCT_TYPES, type Availability, type Metal, type ProductType, type StoreProduct } from "./store-types";

export const SORTS = ["featured", "price-asc", "price-desc", "per-gram", "weight"] as const;
export type SortKey = (typeof SORTS)[number];
export type ViewMode = "grid" | "list";

export type Range = [number, number];

export interface StoreFilterState {
  metals: Metal[];
  types: ProductType[];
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

export const emptyFilters = (): StoreFilterState => ({ metals: [], types: [], mints: [], availability: [], weight: null, price: null });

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
  return {
    filters: {
      metals: pick(list(params, "metal"), METALS),
      types: pick(list(params, "type"), PRODUCT_TYPES),
      mints: list(params, "mint"),
      availability: pick(list(params, "availability"), AVAILABILITIES),
      weight: parseRange(params.get("weight")),
      price: parseRange(params.get("price")),
    },
    sort: SORTS.find((s) => s === sort) ?? "featured",
    view: params.get("view") === "list" ? "list" : "grid",
  };
}

/** Defaults are left out of the URL so a clean store page has a clean address. */
export function toSearchParams(query: StoreQuery): URLSearchParams {
  const params = new URLSearchParams();
  const { filters } = query;
  for (const [key, values] of [["metal", filters.metals], ["type", filters.types], ["mint", filters.mints], ["availability", filters.availability]] as const) {
    if (values.length) params.set(key, values.join(","));
  }
  if (filters.weight) params.set("weight", filters.weight.join("-"));
  if (filters.price) params.set("price", filters.price.join("-"));
  if (query.sort !== "featured") params.set("sort", query.sort);
  if (query.view !== "grid") params.set("view", query.view);
  return params;
}

export function activeFilterCount(filters: StoreFilterState): number {
  return filters.metals.length + filters.types.length + filters.mints.length + filters.availability.length + (filters.weight ? 1 : 0) + (filters.price ? 1 : 0);
}

const within = (value: number, range: Range) => value >= range[0] && value <= range[1];

export function applyFilters(products: StoreProduct[], f: StoreFilterState): StoreProduct[] {
  return products.filter(
    (p) =>
      (!f.metals.length || f.metals.includes(p.metal)) &&
      (!f.types.length || f.types.includes(p.type)) &&
      (!f.mints.length || (p.mint !== null && f.mints.includes(p.mint))) &&
      (!f.availability.length || f.availability.includes(p.availability)) &&
      (!f.weight || within(p.weightGrams, f.weight)) &&
      // A price filter hides products with no price: they cannot be compared against it.
      (!f.price || (p.sellPrice !== null && within(p.sellPrice, f.price))),
  );
}

const METAL_ORDER: Record<Metal, number> = { gold: 0, silver: 1, platinum: 2, palladium: 3 };
const nullsLast = (a: number | null, b: number | null) => (a === null ? (b === null ? 0 : 1) : b === null ? -1 : a - b);

/** Sorting never mutates the input. Featured keeps the catalogue order, grouped by metal (gold first). */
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
      return out.sort((a, b) => METAL_ORDER[a.metal] - METAL_ORDER[b.metal]);
  }
}
