import { z } from 'zod';
import { MetalTypeEnum } from './spot-price.schema';

export const PublicAvailabilityEnum = z.enum(['in-stock', 'supplier-order', 'unavailable']);

/** The collection branches shown on the public site (Barcelona stays hidden until the Spanish site). */
export const PublicBranchEnum = z.enum(['DU', 'BL', 'CO']);

export const PublicSpotSchema = z.object({
  metal: MetalTypeEnum,
  eurPerOz: z.number(),
  /** Day change as a percent: 1.5 is +1.5%. */
  changePct: z.number(),
  /** What the company pays per gram of this metal (the pricing engine's Buyback); null when there is none. */
  buybackPerGram: z.number().nullable(),
  /** Euro per ounce over the last 24 hours, oldest first, at most 25 points; empty when there is too little data. */
  history24h: z.array(z.number()),
});

export const PublicProductSchema = z.object({
  id: z.number().int(),
  slug: z.string(),
  sku: z.string(),
  name: z.string(),
  metal: MetalTypeEnum,
  category: z.enum(['BAR', 'COIN']),
  weightGrams: z.number(),
  mint: z.string().nullable(),
  availability: PublicAvailabilityEnum,
  /** Branches holding it, by code only: never a count. Empty when not in stock or not matched to a stock line. */
  branches: z.array(PublicBranchEnum),
  /** The branches holding it are at or under their low-stock threshold. */
  lowStock: z.boolean(),
  sellPrice: z.number().nullable(),
  pricePerGram: z.number().nullable(),
  /** What the company pays to buy this product back, whole euros; null when there is none. */
  buybackPrice: z.number().nullable(),
});

/**
 * GET /public/catalog - what the public shop is allowed to know. While the spot feed is stale (`stale: true`) the
 * prices are the last known ones; a price is null only when the product has none.
 */
export const publicCatalogSchema = z.object({
  asOf: z.iso.datetime(),
  stale: z.boolean(),
  spot: z.array(PublicSpotSchema),
  products: z.array(PublicProductSchema),
});

export type PublicBranch = z.infer<typeof PublicBranchEnum>;
export type PublicSpot = z.infer<typeof PublicSpotSchema>;
export type PublicProduct = z.infer<typeof PublicProductSchema>;
export type PublicCatalog = z.infer<typeof publicCatalogSchema>;
