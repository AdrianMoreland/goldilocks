import { z } from 'zod';
import { MetalTypeEnum } from './spot-price.schema';
import { TRADE_CART_MAX_ITEMS, TradeCartItemRequestSchema, TradeTransactionTypeEnum } from './trade.schema';

/**
 * The Notebook: a person's own notes from calls and their own to-dos. Only the author can read, change or delete a
 * note and what hangs off it. Contact details appear only in request and response bodies, never in a URL: routes
 * carry numeric ids, and every search is a POST.
 */

export const NOTEBOOK_TEXT_MAX = 20000;
export const NOTEBOOK_TASKS_MAX = 200;
export const NOTEBOOK_PAGE_MAX = 100;
/** Notes are deleted this long after their last change. */
export const NOTEBOOK_RETENTION_MONTHS = 12;
/** A sent quote with no answer after this many days shows in Today. */
export const NOTEBOOK_FOLLOW_UP_DAYS = 2;

const id = z.number().int().positive().max(2147483647);
const at = z.string().max(40).datetime({ offset: true });

export const NotebookNoteTypeEnum = z.enum(['quote', 'buyback', 'collect', 'task', 'call', 'note']);
export type NotebookNoteType = z.infer<typeof NotebookNoteTypeEnum>;

export const NotebookStatusEnum = z.enum([
  'missing',
  'ready',
  'sent',
  'won',
  'lost',
  'check_safe',
  'confirmed',
  'booked',
  'collected',
  'open',
  'done',
]);
export type NotebookStatus = z.infer<typeof NotebookStatusEnum>;

const QUOTE_STATUSES: readonly NotebookStatus[] = ['missing', 'ready', 'sent', 'won', 'lost'];
const TODO_STATUSES: readonly NotebookStatus[] = ['open', 'done'];

/** The statuses a note of each type may have. The first is the one a new note starts with. */
export const NOTEBOOK_STATUSES: Record<NotebookNoteType, readonly NotebookStatus[]> = {
  quote: QUOTE_STATUSES,
  buyback: QUOTE_STATUSES,
  collect: ['check_safe', 'confirmed', 'booked', 'collected'],
  task: TODO_STATUSES,
  call: TODO_STATUSES,
  note: TODO_STATUSES,
};

/**
 * What a person corrected on the card, kept so that later typing never overwrites it. Keys and values are the
 * window's own (for example "type" or "line:0:product"); the server only stores them.
 */
export const NotebookCorrectionsSchema = z
  .record(z.string().max(64), z.string().max(500).nullable())
  .refine((r) => Object.keys(r).length <= 200, 'Too many corrections');
export type NotebookCorrections = z.infer<typeof NotebookCorrectionsSchema>;

/**
 * A field left out is not touched; null clears it. A different name is a different person: the phone, email and
 * customer link left out of that save are dropped.
 */
export const NotebookContactInputSchema = z.object({
  name: z.string().trim().max(200).nullable().optional(),
  email: z.string().trim().max(254).nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  /** Only set when the person confirmed the link. */
  customerId: id.nullable().optional(),
});
export type NotebookContactInput = z.infer<typeof NotebookContactInputSchema>;

export const NotebookTaskInputSchema = z.object({
  /** Given for a to-do the note already has; left out for a new one. */
  id: id.optional(),
  text: z.string().max(500),
  dueAt: at.nullable().optional(),
  done: z.boolean().optional(),
});
export type NotebookTaskInput = z.infer<typeof NotebookTaskInputSchema>;

const noteFields = {
  type: NotebookNoteTypeEnum,
  status: NotebookStatusEnum,
  /** Exactly as typed. */
  text: z.string().max(NOTEBOOK_TEXT_MAX),
  corrections: NotebookCorrectionsSchema.nullable(),
  /** Links one of the person's own contacts (found by phone or email). */
  contactId: id,
  /** null takes the contact off the note. */
  contact: NotebookContactInputSchema.nullable(),
  /** The full list: a to-do of the note that is not in it is deleted. Left out, the to-dos are not touched. */
  tasks: z.array(NotebookTaskInputSchema).max(NOTEBOOK_TASKS_MAX),
};

export const NotebookNoteCreateSchema = z.object(noteFields).partial();
export type NotebookNoteCreate = z.infer<typeof NotebookNoteCreateSchema>;

export const NotebookNoteUpdateSchema = z.object(noteFields).partial();
export type NotebookNoteUpdate = z.infer<typeof NotebookNoteUpdateSchema>;

export const NotebookTaskUpdateSchema = z.object({
  text: z.string().max(500).optional(),
  dueAt: at.nullable().optional(),
  done: z.boolean().optional(),
});
export type NotebookTaskUpdate = z.infer<typeof NotebookTaskUpdateSchema>;

export const NotebookSearchRequestSchema = z.object({
  q: z.string().trim().max(200).optional(),
  type: NotebookNoteTypeEnum.optional(),
  status: NotebookStatusEnum.optional(),
  contactId: id.optional(),
  customerId: id.optional(),
  limit: z.number().int().min(1).max(NOTEBOOK_PAGE_MAX).default(50),
  offset: z.number().int().min(0).default(0),
});
export type NotebookSearchRequest = z.infer<typeof NotebookSearchRequestSchema>;

// Bounds keep an absurd figure a clear 400 instead of a value the columns cannot hold.
const spot = z.number().positive().max(1_000_000);
const quoteItem = TradeCartItemRequestSchema.extend({
  quantity: z.coerce.number().int().min(1).max(10_000).default(1),
  percent: z.coerce.number().min(0).max(1000),
});

/** One metal's products and the spot they were quoted from. Without a spot the live one is used. */
export const NotebookQuoteCartSchema = z.object({
  metalType: MetalTypeEnum,
  customSpot: spot.optional(),
  items: z.array(quoteItem).min(1).max(TRADE_CART_MAX_ITEMS),
});

export const NotebookQuoteCreateSchema = z.object({
  side: TradeTransactionTypeEnum,
  carts: z
    .array(NotebookQuoteCartSchema)
    .min(1)
    .max(4)
    .refine((c) => new Set(c.map((x) => x.metalType)).size === c.length, 'One cart per metal'),
  /** True when the price is being copied or sent now. */
  sent: z.boolean().optional(),
});
export type NotebookQuoteCreate = z.infer<typeof NotebookQuoteCreateSchema>;

const spotShape = { GOLD: spot, SILVER: spot, PLATINUM: spot, PALLADIUM: spot };

/** A new version of a saved quote, same products and premiums. A metal without a spot takes the live one. */
export const NotebookRepriceRequestSchema = z.object({
  spots: z.object(spotShape).partial().optional(),
});
export type NotebookRepriceRequest = z.infer<typeof NotebookRepriceRequestSchema>;

export const NotebookContactLookupSchema = z
  .object({ phone: z.string().trim().max(40).optional(), email: z.string().trim().max(254).optional() })
  .refine((v) => !!v.phone || !!v.email, 'A phone number or an email is needed');
export type NotebookContactLookup = z.infer<typeof NotebookContactLookupSchema>;

export const NotebookCustomerLookupSchema = z.object({ q: z.string().trim().min(2).max(80) });
export type NotebookCustomerLookup = z.infer<typeof NotebookCustomerLookupSchema>;

// --- responses ---------------------------------------------------------------------------------------

/** All the Notebook may show of a customer. */
export interface NotebookCustomer {
  id: number;
  name: string;
  lastOrder: string | null;
  openOrders: number;
}

export interface NotebookContact {
  id: number;
  name: string | null;
  email: string | null;
  phone: string | null;
  customerId: number | null;
}

export interface NotebookTask {
  id: number;
  text: string;
  dueAt: string | null;
  done: boolean;
}

export interface NotebookQuoteLine {
  productId: number;
  product: string;
  metalType: z.infer<typeof MetalTypeEnum>;
  weight: number;
  quantity: number;
  percent: number;
  spot: number;
  unitPrice: number;
  lineTotal: number;
}

export interface NotebookQuote {
  id: number;
  noteId: number;
  version: number;
  side: z.infer<typeof TradeTransactionTypeEnum>;
  total: number;
  createdAt: string;
  sentAt: string | null;
  lines: NotebookQuoteLine[];
}

export interface NotebookNoteSummary {
  id: number;
  type: NotebookNoteType;
  status: NotebookStatus;
  text: string;
  contact: NotebookContact | null;
  openTasks: number;
  latestQuote: Omit<NotebookQuote, 'lines'> | null;
  createdAt: string;
  updatedAt: string;
}

export interface NotebookNote {
  id: number;
  type: NotebookNoteType;
  status: NotebookStatus;
  text: string;
  corrections: NotebookCorrections | null;
  contact: NotebookContact | null;
  customer: NotebookCustomer | null;
  tasks: NotebookTask[];
  /** Newest version first. */
  quotes: NotebookQuote[];
  createdAt: string;
  updatedAt: string;
}

export interface NotebookSearchResponse {
  total: number;
  rows: NotebookNoteSummary[];
}

export interface NotebookTodayTask extends NotebookTask {
  noteId: number;
  noteType: NotebookNoteType;
  contactName: string | null;
}

/** A quote still waiting, with what is needed to show its total as the note shows it. */
export interface NotebookWaitingQuote extends NotebookNoteSummary {
  latestQuote: NotebookQuote | null;
  corrections: NotebookCorrections | null;
}

export interface NotebookTodayResponse {
  /** Every to-do not done, earliest time first, undated last. */
  tasks: NotebookTodayTask[];
  /** Collections not collected yet. */
  collections: NotebookNoteSummary[];
  /** Sent quotes with no answer after NOTEBOOK_FOLLOW_UP_DAYS. */
  waitingQuotes: NotebookWaitingQuote[];
}
