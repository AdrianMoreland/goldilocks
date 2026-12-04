import type { BranchCode } from "../config/company";

// The shapes the store components take as props. They are mapped from the public catalogue contract in lib/catalog.ts.

export const METALS = ["gold", "silver", "platinum", "palladium"] as const;
export type Metal = (typeof METALS)[number];

export const PRODUCT_TYPES = ["coin", "bar"] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number];

export type Availability = "in-stock" | "supplier-order" | "unavailable";
export const AVAILABILITIES: readonly Availability[] = ["in-stock", "supplier-order", "unavailable"];

export interface StoreProduct {
  id: string;
  slug: string;
  sku: string;
  name: string;
  metal: Metal;
  type: ProductType;
  weightGrams: number;
  /** Fineness as printed on the product, for example "999.9". Not in the catalogue contract yet. */
  purity?: string;
  mint: string | null;
  /** Sell price in whole euro, or null while the price is unavailable (stale spot). */
  sellPrice: number | null;
  /** Euro per gram, cent precision, or null with the price. */
  pricePerGram: number | null;
  /** What we pay to buy it back, whole euro; null when the catalogue has none. */
  buybackPrice?: number | null;
  availability: Availability;
  /** Branches holding the product in stock, never a count. Empty for supplier orders and unavailable products. */
  branches: BranchCode[];
  /** The branches holding it are down to their last few (a flag, never a count). */
  lowStock?: boolean;
  imageUrl?: string;
}

export type PriceState = "live" | "stale";

export interface TickerPrice {
  metal: Metal;
  label: string;
  /** Euro per troy ounce. */
  price: number;
  /** Day change in percent, signed. */
  changePercent: number;
  /** What we pay per gram of this metal, euro; null when the catalogue has none. */
  buybackPerGram?: number | null;
  /** Euro per troy ounce over the last 24 hours, oldest first, for the ticker sparkline. Empty when not sent. */
  history?: number[];
}
