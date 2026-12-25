import { z } from 'zod';
import { TRADE_STATES } from './tradesheet-import';

/** Browsing what the monthly trade sheets imported: sales, purchase lots and the link between them. Read only. */

const BrowseQueryShape = {
  /** Reference, client or product. Sent in a POST body so a client's name never reaches the address bar. */
  q: z.string().trim().max(100).optional(),
  metal: z.enum(['GOLD', 'SILVER', 'PGM']).optional(),
  offset: z.number().int().min(0).default(0),
  limit: z.number().int().min(1).max(200).default(50),
};

export const TradesheetSalesQuerySchema = z.object(BrowseQueryShape);
export type TradesheetSalesQuery = z.input<typeof TradesheetSalesQuerySchema>;

export const TRADESHEET_LOT_VIEWS = ['ALL', 'IN_STOCK', 'REVIEW'] as const;
export type TradesheetLotView = (typeof TRADESHEET_LOT_VIEWS)[number];

export const TradesheetLotsQuerySchema = z.object({
  ...BrowseQueryShape,
  view: z.enum(TRADESHEET_LOT_VIEWS).default('ALL'),
});
export type TradesheetLotsQuery = z.input<typeof TradesheetLotsQuerySchema>;

export const TradesheetSaleSchema = z.object({
  id: z.number(),
  reference: z.string(),
  metal: z.enum(['GOLD', 'SILVER', 'PGM']),
  branchCode: z.string().nullable(),
  client: z.string(),
  date: z.string().nullable(),
  qty: z.number().nullable(),
  product: z.string(),
  state: z.enum(TRADE_STATES),
  /** The CPTY cell as written. */
  cpty: z.string().nullable(),
  /** The purchase line CPTY names, in compared form. Null when CPTY names none. */
  lotKey: z.string().nullable(),
  /** The imported lot, null when CPTY names none or names one that is not imported. */
  lot: z.object({ id: z.number(), reference: z.string(), qty: z.number().nullable(), left: z.number().nullable() }).nullable(),
  missingFromImport: z.boolean(),
  /** The sale was deferred to another row, which is where its lot gets named. */
  carriedOver: z.boolean().optional(),
});
export type TradesheetSale = z.infer<typeof TradesheetSaleSchema>;

export const TradesheetLotSchema = z.object({
  id: z.number(),
  reference: z.string(),
  metal: z.enum(['GOLD', 'SILVER', 'PGM']),
  branchCode: z.string().nullable(),
  /** Who the goods were bought from. */
  client: z.string(),
  received: z.string().nullable(),
  qty: z.number().nullable(),
  product: z.string(),
  /** Items the imported sales took. */
  sold: z.number(),
  /** Null when the quantity is unknown, or the row repeats a reference and its sales are counted on the first row. */
  left: z.number().nullable(),
  overBy: z.number(),
  comment: z.string().nullable(),
  /** The "N sold" figure read from the comment, null when it says none. */
  commentSold: z.number().nullable(),
  /** The comment and the sales disagree about how much was sold. */
  disagrees: z.boolean(),
  repeat: z.boolean(),
  missingFromImport: z.boolean(),
});
export type TradesheetLot = z.infer<typeof TradesheetLotSchema>;

export const TradesheetSalesListSchema = z.object({ total: z.number(), rows: z.array(TradesheetSaleSchema) });
export type TradesheetSalesList = z.infer<typeof TradesheetSalesListSchema>;

export const TradesheetLotsListSchema = z.object({
  total: z.number(),
  /** Lots needing review under the same search and metal, whichever view is open. */
  reviewTotal: z.number(),
  rows: z.array(TradesheetLotSchema),
});
export type TradesheetLotsList = z.infer<typeof TradesheetLotsListSchema>;

export const TradesheetLotDetailSchema = z.object({ lot: TradesheetLotSchema, sales: z.array(TradesheetSaleSchema) });
export type TradesheetLotDetail = z.infer<typeof TradesheetLotDetailSchema>;

/**
 * Whether "Find P-line" applies to a sale: it has no lot, is a real sale that was not carried to another row, and
 * was not filled by a supplier order (invoiced with no P-line in CPTY means a supplier invoice is the link).
 */
export const canFindPLine = (s: Pick<TradesheetSale, 'lot' | 'state' | 'lotKey' | 'carriedOver'>): boolean =>
  !s.lot && !s.carriedOver && s.state !== 'QUOTE' && !(s.state === 'INVOICED' && !s.lotKey);

export const TradesheetPLineSchema = z.object({
  lot: TradesheetLotSchema,
  /** The product cell reads the same as the sale's. False: a different wording matched to the same product. */
  sameName: z.boolean(),
  sameBranch: z.boolean(),
  /** The lot has enough left for the whole sale. Null when the sale gives no quantity. */
  covers: z.boolean().nullable(),
  /** The lot was received after the sale's date. */
  receivedAfterSale: z.boolean(),
  /** The lot's Comments cell says more than a plain "N sold", for example that an item is damaged. */
  checkComment: z.boolean(),
  /** What the lot's Comments cell would read with this sale, only when that loses nothing written there. Null when a person has to work it out. */
  soldComment: z.string().nullable(),
});
export type TradesheetPLine = z.infer<typeof TradesheetPLineSchema>;

export const TradesheetPLinesSchema = z.object({
  sale: TradesheetSaleSchema,
  /** False when the sale's product text was never read, so nothing can be matched to it. */
  productKnown: z.boolean(),
  /** Lots that fit, of which `rows` holds the best. */
  total: z.number(),
  rows: z.array(TradesheetPLineSchema),
});
export type TradesheetPLines = z.infer<typeof TradesheetPLinesSchema>;
