import { z } from 'zod';
import { MetalTypeEnum } from './spot-price.schema';

export const PublicAvailabilityEnum = z.enum(['in-stock', 'supplier-order', 'unavailable']);

export const PublicSpotSchema = z.object({
  metal: MetalTypeEnum,
  eurPerOz: z.number(),
  changePct: z.number(),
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
  sellPrice: z.number().nullable(),
  pricePerGram: z.number().nullable(),
});

/** GET /public/catalog - what the public shop is allowed to know. Prices are null while the spot feed is stale. */
export const publicCatalogSchema = z.object({
  asOf: z.iso.datetime(),
  stale: z.boolean(),
  spot: z.array(PublicSpotSchema),
  products: z.array(PublicProductSchema),
});

export type PublicSpot = z.infer<typeof PublicSpotSchema>;
export type PublicProduct = z.infer<typeof PublicProductSchema>;
export type PublicCatalog = z.infer<typeof publicCatalogSchema>;
