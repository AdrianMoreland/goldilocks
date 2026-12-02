import { useEffect, useState } from "react";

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

/**
 * The one place the store reads catalogue data. Today it returns the recorded sample; a later slice replaces the
 * body with a request to GET /public/catalog (TanStack Query) without changing the callers.
 */
export async function fetchCatalog(): Promise<Catalog> {
  return toCatalog(sample as PublicCatalog);
}

/** The catalogue is available immediately (so the page prerenders with products) and refreshed on mount. */
export function useCatalog(): Catalog {
  const [catalog, setCatalog] = useState<Catalog>(() => toCatalog(sample as PublicCatalog));
  useEffect(() => {
    let active = true;
    void fetchCatalog().then((next) => active && setCatalog(next));
    return () => {
      active = false;
    };
  }, []);
  return catalog;
}
