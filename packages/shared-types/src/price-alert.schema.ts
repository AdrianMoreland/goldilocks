import { z } from 'zod';

/** Price alerts (roadmap F-11): a person's own threshold on a metal's spot price, in euro per troy ounce. */
export const PRICE_ALERT_MAX_PER_PERSON = 10;
export const PRICE_ALERT_DIRECTIONS = ['above', 'below'] as const;
export const PriceAlertDirectionSchema = z.enum(PRICE_ALERT_DIRECTIONS);
export type PriceAlertDirection = z.infer<typeof PriceAlertDirectionSchema>;

const PriceAlertMetalSchema = z.enum(['GOLD', 'SILVER', 'PLATINUM', 'PALLADIUM']);

export const CreatePriceAlertSchema = z.object({
  metalType: PriceAlertMetalSchema,
  direction: PriceAlertDirectionSchema,
  priceEur: z.number().positive().max(1_000_000),
});
export type CreatePriceAlert = z.infer<typeof CreatePriceAlertSchema>;

export const PriceAlertSchema = z.object({
  id: z.number().int(),
  metalType: PriceAlertMetalSchema,
  direction: PriceAlertDirectionSchema,
  priceEur: z.number(),
  createdAt: z.string(),
  lastNotifiedAt: z.string().nullable(),
});
export type PriceAlert = z.infer<typeof PriceAlertSchema>;

export const PriceAlertListSchema = z.array(PriceAlertSchema);
