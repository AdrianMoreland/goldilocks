import { z } from 'zod';

/**
 * Looking up the daily price record (ProductPriceSnapshot): each active product's Price and Buyback as they stood
 * when the day's record was taken. It is the price list, not what one customer paid. Read-only.
 */
export const PriceOnDateQuerySchema = z.object({
  /** YYYY-MM-DD. Left out: the latest recorded day. */
  date: z.iso.date().optional(),
});
export type PriceOnDateQuery = z.infer<typeof PriceOnDateQuerySchema>;

export interface RecordedPrice {
  priceEur: number;
  buybackEur: number;
  /** The metal's spot, EUR per troy ounce, used for that day's figures. */
  spotEur: number;
}

export interface PriceOnDate {
  /** The date asked for; null when none was given. */
  requested: string | null;
  /** The day the rows are from: the requested date, or the closest earlier day with a record. Null when there is none. */
  day: string | null;
  firstDay: string | null;
  lastDay: string | null;
  products: (RecordedPrice & { productId: number; name: string; metalType: string })[];
}

export interface ProductPriceHistory {
  productId: number;
  name: string;
  /** Oldest first. Days without a record are absent. */
  points: (RecordedPrice & { day: string })[];
}
