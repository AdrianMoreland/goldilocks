import { z } from 'zod';

/**
 * The company-wide market condition. Standard is "no mode on"; Volatile is the
 * only one used much, Weekend and Shortage rarely. One shared value, set by an
 * Admin or Manager, that every user's dashboard follows.
 */
export const MarketModeStateSchema = z.object({
  weekend: z.boolean(),
  volatile: z.boolean(),
  shortage: z.boolean(),
  /** Who last changed it (display name); null if it has never been changed. */
  updatedBy: z.string().nullable(),
  updatedAt: z.iso.datetime().nullable(),
});

export const UpdateMarketModeRequestSchema = z.object({
  weekend: z.boolean(),
  volatile: z.boolean(),
  shortage: z.boolean(),
});

export type MarketModeState = z.infer<typeof MarketModeStateSchema>;
export type UpdateMarketModeRequest = z.infer<typeof UpdateMarketModeRequestSchema>;

/**
 * How far each mode moves a price, per metal group (PGM = platinum and palladium), as fractions
 * (0.025 = 2.5%). One company-wide set: everyone reads it, only an Admin changes it.
 */
export const ADJUSTMENT_GROUPS = ['GOLD', 'SILVER', 'PGM'] as const;
export type AdjustmentGroup = (typeof ADJUSTMENT_GROUPS)[number];

const fraction = z.number().min(0).max(1);

export const GroupAdjustmentSchema = z.strictObject({
  wkdBuy: fraction,
  wkdSell: fraction,
  volBuy: fraction,
  volSell: fraction,
  shortageBuyReduction: fraction,
  shortageSellIncrease: fraction,
});
export type GroupAdjustment = z.infer<typeof GroupAdjustmentSchema>;

/** What applies until an Admin saves something else, and what the app uses if it cannot ask. */
export const DEFAULT_ADJUSTMENTS: Record<AdjustmentGroup, GroupAdjustment> = {
  GOLD: { wkdBuy: 0.025, wkdSell: 0.025, volBuy: 0.005, volSell: 0.005, shortageBuyReduction: 0.0075, shortageSellIncrease: 0.01 },
  SILVER: { wkdBuy: 0.05, wkdSell: 0.05, volBuy: 0.0125, volSell: 0.0125, shortageBuyReduction: 0.01, shortageSellIncrease: 0.025 },
  PGM: { wkdBuy: 0.05, wkdSell: 0.05, volBuy: 0.025, volSell: 0.025, shortageBuyReduction: 0, shortageSellIncrease: 0 },
};

export const MarketAdjustmentsSchema = z.object({
  groups: z.object({ GOLD: GroupAdjustmentSchema, SILVER: GroupAdjustmentSchema, PGM: GroupAdjustmentSchema }),
  /** Who last changed any of them (display name); null if they are still the defaults. */
  updatedBy: z.string().nullable(),
  updatedAt: z.iso.datetime().nullable(),
});

/** Only the figures to change; everything left out stays as it is. */
export const UpdateMarketAdjustmentsRequestSchema = z.strictObject({
  GOLD: GroupAdjustmentSchema.partial().optional(),
  SILVER: GroupAdjustmentSchema.partial().optional(),
  PGM: GroupAdjustmentSchema.partial().optional(),
});

export type MarketAdjustments = z.infer<typeof MarketAdjustmentsSchema>;
export type UpdateMarketAdjustmentsRequest = z.infer<typeof UpdateMarketAdjustmentsRequestSchema>;
