import { z } from 'zod';
import { MetalTypeEnum } from './spot-price.schema';

export const PublicPriceHistoryQuerySchema = z.object({ metal: MetalTypeEnum });

/**
 * GET /public/price-history - a metal's stored market closes, oldest first: daily for the last year, weekly before that,
 * at most five years. Market price per troy ounce only, never a product price.
 */
export const publicPriceHistorySchema = z.object({
  metal: MetalTypeEnum,
  points: z.array(z.object({ date: z.iso.date(), eurPerOz: z.number() })),
});

export type PublicPriceHistoryQuery = z.infer<typeof PublicPriceHistoryQuerySchema>;
export type PublicPriceHistory = z.infer<typeof publicPriceHistorySchema>;
