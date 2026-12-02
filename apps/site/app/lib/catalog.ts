import { useEffect, useState } from "react";

import sample from "../data/catalog.sample.json";
import { getProductImageUrl } from "./product-images";
import type { Availability, Metal, PriceState, ProductType, StoreProduct, TickerPrice } from "./store-types";

/** The public catalogue as the API will return it (GET /public/catalog). */
export interface PublicCatalog {
  asOf: string;
  stale: boolean;
  spot: { metal: "GOLD" | "SILVER" | "PLATINUM" | "PALLADIUM"; eurPerOz: number; changePct: number }[];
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

export function toCatalog(raw: PublicCatalog): Catalog {
  const stale = raw.stale;
  return {
    asOf: raw.asOf,
    state: stale ? "stale" : "live",
    spot: raw.spot.map((s) => {
      const metal = s.metal.toLowerCase() as Metal;
      return { metal, label: METAL_LABELS[metal], price: s.eurPerOz, changePercent: s.changePct * CHANGE_TO_PERCENT };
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
