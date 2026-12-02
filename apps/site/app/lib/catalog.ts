import { useEffect, useState } from "react";
import { publicCatalogSchema } from "@goldilocks/shared-types";

import { BRANCH_CODES, isBranchCode, type BranchCode } from "../config/company";
import branchStockSample from "../data/branch-stock.sample.json";
import sample from "../data/catalog.sample.json";
import lowStockSample from "../data/low-stock.sample.json";
import spotHistorySample from "../data/spot-history.sample.json";
import { getProductImageUrl } from "./product-images";
import type { Availability, Metal, PriceState, ProductType, StoreProduct, TickerPrice } from "./store-types";

/** The public catalogue as the API will return it (GET /public/catalog). */
export interface PublicCatalog {
  asOf: string;
  stale: boolean;
  spot: { metal: "GOLD" | "SILVER" | "PLATINUM" | "PALLADIUM"; eurPerOz: number; changePct: number; /** Planned: last 24 h, oldest first. */ history24h?: number[] }[];
  products: {
    id: number;
    slug: string;
    sku: string;
    name: string;
    metal: "GOLD" | "SILVER" | "PLATINUM" | "PALLADIUM";
    category: "BAR" | "COIN";
    weightGrams: number;
    mint: string | null;
    availability: Availability;
    sellPrice: number | null;
    pricePerGram: number | null;
    /** Branches with the product in stock. Planned for GET /public/catalog; until then read from the sample. */
    branches?: BranchCode[];
    /** Fineness as printed on the product. Not in the contract yet; until then derived by sampleFineness. */
    purity?: string;
    /** Planned: the holding branches are down to their last few. Until then read from the sample. */
    lowStock?: boolean;
  }[];
}

/** What the pages use: the contract mapped to the store component shapes. */
export interface Catalog {
  asOf: string;
  state: PriceState;
  /** True until the first live response arrives; prices are hidden meanwhile. */
  loading?: boolean;
  spot: TickerPrice[];
  products: StoreProduct[];
}

// The recorded sample sends changePct as a fraction (0.0011 is +0.11%). Confirm against GET /public/catalog and set to 1 if it is already a percent.
export const CHANGE_TO_PERCENT = 100;

const METAL_LABELS: Record<Metal, string> = { gold: "Gold", silver: "Silver", platinum: "Platinum", palladium: "Palladium" };

// SAMPLE: per-branch stock until GET /public/catalog sends `branches` (no counts, branch codes only).
const BRANCH_STOCK: Record<string, string[]> = branchStockSample;
// SAMPLE: low-stock flags and 24 h spot history until GET /public/catalog sends them.
const LOW_STOCK = new Set<string>(lowStockSample);
const SPOT_HISTORY: Record<string, number[]> = spotHistorySample;

/** Branches holding a product, in the fixed branch order. Only in-stock products are held anywhere. */
function branchesOf(product: PublicCatalog["products"][number]): BranchCode[] {
  if (product.availability !== "in-stock") return [];
  const codes = product.branches ?? BRANCH_STOCK[product.slug] ?? [];
  return BRANCH_CODES.filter((code) => codes.some((c) => isBranchCode(c) && c === code));
}

// SAMPLE: the usual fineness of each product family, until the catalogue carries it.
export function sampleFineness(slug: string, metal: Metal): string {
  if (metal === "platinum" || metal === "palladium") return "999.5";
  if (metal === "gold") return /krugerrand|sovereign|useagle|-us-coin/.test(slug) ? "916.7" : "999.9";
  return /mapleleaf|kangaroo/.test(slug) ? "999.9" : "999";
}

export function toCatalog(raw: PublicCatalog): Catalog {
  const stale = raw.stale;
  return {
    asOf: raw.asOf,
    state: stale ? "stale" : "live",
    spot: raw.spot.map((s) => {
      const metal = s.metal.toLowerCase() as Metal;
      return { metal, label: METAL_LABELS[metal], price: s.eurPerOz, changePercent: s.changePct * CHANGE_TO_PERCENT, history: stale ? [] : (s.history24h ?? SPOT_HISTORY[s.metal] ?? []) };
    }),
    products: raw.products.map((p) => ({
      id: String(p.id),
      slug: p.slug,
      sku: p.sku,
      name: p.name,
      metal: p.metal.toLowerCase() as Metal,
      type: p.category.toLowerCase() as ProductType,
      weightGrams: p.weightGrams,
      mint: p.mint,
      availability: p.availability,
      branches: branchesOf(p),
      lowStock: p.availability === "in-stock" && (p.lowStock ?? LOW_STOCK.has(p.slug)),
      purity: p.purity ?? sampleFineness(p.slug, p.metal.toLowerCase() as Metal),
      // Stale prices are never shown: the contract sends null, and this guards a catalogue that does not.
      sellPrice: stale ? null : p.sellPrice,
      pricePerGram: stale ? null : p.pricePerGram,
      imageUrl: getProductImageUrl(p.slug),
    })),
  };
}

/** The API the store reads live prices from. Unset (local preview, the approval replica), the recorded sample is used. */
export const API_URL: string = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");
/** How often the store asks for fresh prices; the API caches for 30 s. */
export const POLL_MS = 60_000;
/** Live data older than this is treated as stale: prices hidden, adding paused. */
export const MAX_AGE_MS = 3 * 60_000;

const sampleCatalog = () => toCatalog(sample as PublicCatalog);

/** Until the first live response: the products (so the page has its shape) with every price hidden. */
export const loadingCatalog = (): Catalog => {
  const base = sampleCatalog();
  return { ...base, state: "stale", loading: true, spot: [], products: base.products.map((p) => ({ ...p, sellPrice: null, pricePerGram: null, branches: [], lowStock: false, availability: "supplier-order" })) };
};

/**
 * The one place the store reads catalogue data: GET /public/catalog, checked against the published contract. Without
 * an API URL it returns the recorded sample.
 */
export async function fetchCatalog(fetcher: typeof fetch = fetch, apiUrl: string = API_URL): Promise<Catalog> {
  if (!apiUrl) return sampleCatalog();
  const res = await fetcher(`${apiUrl}/public/catalog`, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`catalogue ${res.status}`);
  return toCatalog(publicCatalogSchema.parse(await res.json()) as PublicCatalog);
}

/** A live catalogue turned stale: kept for its products, prices hidden. */
export const asStale = (catalog: Catalog): Catalog => ({
  ...catalog,
  state: "stale",
  loading: false,
  spot: catalog.spot.map((s) => ({ ...s, history: [] })),
  products: catalog.products.map((p) => ({ ...p, sellPrice: null, pricePerGram: null })),
});

/**
 * The catalogue for every component: one shared copy, refreshed every minute while the page is visible. The first
 * render (and the prerendered HTML) shows no prices when live prices are configured; a failed refresh keeps the last
 * good data until it is three minutes old, then hides prices.
 */
const listeners = new Set<(c: Catalog) => void>();
let shared: Catalog | null = null;
let lastGood = 0;
let timer: ReturnType<typeof setInterval> | null = null;

async function refresh() {
  try {
    shared = await fetchCatalog();
    lastGood = Date.now();
  } catch {
    if (shared && !shared.loading && Date.now() - lastGood > MAX_AGE_MS) shared = asStale(shared);
    else if (!shared || shared.loading) shared = { ...loadingCatalog(), loading: false };
  }
  listeners.forEach((l) => l(shared!));
}

/**
 * Asks the API for live prices (POST /public/catalog/refresh) while its price job is paused. The API spends vendor
 * quota at most once per 10 minutes and only when prices are stale, so this is safe to press. Resolves true when the
 * prices it returns are live.
 */
export async function requestFreshPrices(fetcher: typeof fetch = fetch, apiUrl: string = API_URL): Promise<boolean> {
  if (!apiUrl) return false;
  try {
    const res = await fetcher(`${apiUrl}/public/catalog/refresh`, { method: "POST", headers: { Accept: "application/json" } });
    if (!res.ok) return false;
    shared = toCatalog(publicCatalogSchema.parse(await res.json()) as PublicCatalog);
    lastGood = Date.now();
    listeners.forEach((l) => l(shared!));
    return shared.state !== "stale";
  } catch {
    return false;
  }
}

function start() {
  if (timer || typeof window === "undefined") return;
  void refresh();
  timer = setInterval(() => {
    if (document.visibilityState === "visible") void refresh();
  }, POLL_MS);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && Date.now() - lastGood > POLL_MS) void refresh();
  });
}

export function useCatalog(): Catalog {
  const [catalog, setCatalog] = useState<Catalog>(() => shared ?? (API_URL ? loadingCatalog() : sampleCatalog()));
  useEffect(() => {
    listeners.add(setCatalog);
    if (shared) setCatalog(shared);
    start();
    return () => {
      listeners.delete(setCatalog);
    };
  }, []);
  return catalog;
}
