import { z } from 'zod';
import type { StockLevelState } from './product-stock';
import type { MetalTypeEnum } from './spot-price.schema';

/**
 * What the Notebook shows from the rest of the app: stock beside a line, a linked customer's open and last orders,
 * quotes the trade sheet shows as paid, handing a note over, and target prices.
 */

const id = z.number().int().positive().max(2147483647);

export const NotebookStockRequestSchema = z.object({ productIds: z.array(id).min(1).max(100) });
export type NotebookStockRequest = z.infer<typeof NotebookStockRequestSchema>;

export const NotebookHandOverSchema = z.object({ toUserId: z.string().min(1).max(64) });
export type NotebookHandOver = z.infer<typeof NotebookHandOverSchema>;

export interface NotebookStockResponse {
  /** The stock location of the person's branch (Dublin when they have none); null when it is not set up. */
  branch: { code: string; name: string } | null;
  /** Products with no stock figure are left out. `total` and `state` count every location. */
  levels: { productId: number; here: number; total: number; state: StockLevelState }[];
}

export interface NotebookOpenOrder {
  reference: string;
  date: string | null;
  product: string;
  quantity: number | null;
  /** Already set aside for this customer; a guide to the safe check, not a replacement for it. */
  allocated: boolean;
}

export interface NotebookLastOrder {
  date: string;
  lines: {
    productId: number | null;
    product: string;
    metalType: 'GOLD' | 'SILVER' | 'PLATINUM' | 'PALLADIUM' | null;
    quantity: number;
  }[];
}

export interface NotebookNoteLinks {
  openOrders: NotebookOpenOrder[];
  lastOrder: NotebookLastOrder | null;
}

export interface NotebookClosedQuotes {
  /** Notes just marked won. */
  noteIds: number[];
}

/** A product someone asked about that no stock location has now. */
export interface NotebookRequestedItem {
  productId: number;
  product: string;
  /** Own notes that ask for it. */
  notes: number;
  quantity: number;
  /** The newest of those notes. */
  noteId: number;
  lastAsked: string;
}

export interface NotebookColleague {
  id: string;
  name: string;
}

export interface NotebookTargetPrice {
  metalType: z.infer<typeof MetalTypeEnum>;
  direction: 'below' | 'above';
  price: number;
}

export interface NotebookTarget extends NotebookTargetPrice {
  noteId: number;
  contactName: string | null;
  /** Null when there is no spot price; `spotAt` says how old it is. */
  spot: number | null;
  spotAt: string | null;
  reached: boolean;
}

const TARGET_RE =
  /\b(?:if|when|once)\s+(?:the\s+)?(?:(it|gold|silver|platinum|palladium)\s+)?(?:(?:spot|price)\s+)?(?:(drops?|falls?|dips?|rises?|climbs?|goes|gets|is)\s+)?(?:(below|under|above|over|to)\s+)?(?:(?:€|eur)\s*)?(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)(k(?![a-z\d]))?(?!\d|k|%|[.,]\d)/i;

/**
 * "wants 5 krugerrands if gold drops below 3,400". Only read when the direction is written; gold when no metal is.
 * "it" is the one metal the text names; a price falling under 100 with none named can only be silver.
 */
export function readTargetPrice(text: string): NotebookTargetPrice | null {
  const match = TARGET_RE.exec(text);
  if (!match) return null;
  const [, metal, verb, preposition, figure, thousands] = match;
  const word = (preposition && preposition.toLowerCase() !== 'to' ? preposition : verb)?.toLowerCase() ?? '';
  const direction = /^(below|under|drop|fall|dip)/.test(word)
    ? 'below'
    : /^(above|over|rise|climb)/.test(word)
      ? 'above'
      : null;
  const price = Math.round(Number(figure!.replace(/,/g, '')) * (thousands ? 1000 : 1) * 100) / 100;
  let named = metal?.toLowerCase();
  if (named === 'it') {
    const others = new Set(text.toLowerCase().match(/\b(?:gold|silver|platinum|palladium)\b/g));
    const moves = /^(drop|fall|dip|rise|climb)/i.test(verb ?? '');
    named = others.size === 1 ? [...others][0] : others.size === 0 && moves && price < 100 ? 'silver' : undefined;
  }
  const metalType = (named?.toUpperCase() ?? 'GOLD') as NotebookTargetPrice['metalType'];
  // Gold is never under 100 an ounce, so "once over 18" is an age or a count, not a price.
  if (!direction || !(price > 0) || (metalType === 'GOLD' && price < 100)) return null;
  return { metalType, direction, price };
}
