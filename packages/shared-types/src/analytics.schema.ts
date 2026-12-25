import { z } from 'zod';

/**
 * Analytics: one route per tab, each behind its own permission. Every route takes the same period and returns
 * the period it used plus the previous period of the same length, so KPI tiles can show the change.
 */
export const ANALYTICS_PRESETS = ['30d', '90d', '12m', 'ytd', 'month'] as const;
export const AnalyticsPresetSchema = z.enum(ANALYTICS_PRESETS);
export type AnalyticsPreset = z.infer<typeof AnalyticsPresetSchema>;

export const AnalyticsQuerySchema = z.object({
  preset: AnalyticsPresetSchema.default('90d'),
});
export type AnalyticsQuery = z.infer<typeof AnalyticsQuerySchema>;

export interface AnalyticsRange {
  from: string;
  to: string;
}

export interface AnalyticsPeriod {
  preset: AnalyticsPreset;
  current: AnalyticsRange;
  previous: AnalyticsRange;
}

/** Days are counted in Dublin time; `today` is passed in so the rule is testable. Ranges are inclusive. */
export function resolveAnalyticsPeriod(preset: AnalyticsPreset, today: string): AnalyticsPeriod {
  const end = new Date(`${today}T00:00:00Z`);
  const start = new Date(end);
  if (preset === '30d') start.setUTCDate(start.getUTCDate() - 29);
  else if (preset === '90d') start.setUTCDate(start.getUTCDate() - 89);
  else if (preset === '12m') {
    // Day after the same date a year earlier; on 29 February that date is 28 February, so the start is 1 March.
    const yearAgo = new Date(Date.UTC(end.getUTCFullYear() - 1, end.getUTCMonth(), 1));
    const lastDay = new Date(Date.UTC(yearAgo.getUTCFullYear(), yearAgo.getUTCMonth() + 1, 0)).getUTCDate();
    yearAgo.setUTCDate(Math.min(end.getUTCDate(), lastDay) + 1);
    start.setTime(yearAgo.getTime());
  } else if (preset === 'month') start.setUTCDate(1);
  else start.setUTCMonth(0, 1);
  const days = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
  const prevEnd = new Date(start);
  prevEnd.setUTCDate(prevEnd.getUTCDate() - 1);
  const prevStart = new Date(prevEnd);
  prevStart.setUTCDate(prevStart.getUTCDate() - (days - 1));
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  return {
    preset,
    current: { from: iso(start), to: iso(end) },
    previous: { from: iso(prevStart), to: iso(prevEnd) },
  };
}

export type KpiUnit = 'eur' | 'pct' | 'count' | 'seconds' | 'ms' | 'hours';

export interface AnalyticsKpi {
  key: string;
  label: string;
  unit: KpiUnit;
  /** Null when there is no data for the period. */
  value: number | null;
  /** Same figure for the previous period; null when it cannot be compared (no data, or not a period figure). */
  previous: number | null;
  hint?: string;
}

/** A visible warning about the data behind a chart, shown under it. */
export interface AnalyticsNote {
  chart: string;
  text: string;
}

export interface LabelValue {
  label: string;
  value: number;
}

export interface HeatCell {
  /** 0 = Monday ... 6 = Sunday. */
  weekday: number;
  hour: number;
  value: number;
}

export interface DayValue {
  day: string;
  value: number;
}

export interface FlowLink {
  from: string;
  to: string;
  value: number;
}

interface AnalyticsBase {
  period: AnalyticsPeriod;
  kpis: AnalyticsKpi[];
  notes: AnalyticsNote[];
}

export type AnalyticsMetal = 'GOLD' | 'SILVER' | 'PLATINUM' | 'PALLADIUM';

export interface PricingAnalytics extends AnalyticsBase {
  /** Daily close per metal, EUR/oz. */
  spot: { day: string; GOLD: number | null; SILVER: number | null; PLATINUM: number | null; PALLADIUM: number | null }[];
  /** First and last close of the period per metal, for the slope chart. */
  change: { metal: AnalyticsMetal; start: number; end: number }[];
  /** Each active product's Price premium (spreadSell) by metal and category. */
  premiums: { productId: number; name: string; metal: AnalyticsMetal; category: string | null; premium: number; buyback: number }[];
  /** Average Price premium per metal per day from the daily snapshot; empty until the snapshot has run. */
  premiumHistory: { day: string; metal: AnalyticsMetal; premium: number }[];
  snapshotSince: string | null;
  marketMode: { weekend: boolean; volatile: boolean; shortage: boolean; updatedBy: string | null; updatedAt: string | null };
}

/** Every stored daily close per metal, EUR/oz, unthinned: the "Max" range on the Market tab. */
export interface SpotHistoryAnalytics {
  spot: PricingAnalytics['spot'];
}

export interface SalesAnalytics extends AnalyticsBase {
  /** Gross profit and margin per month (invoiced trades), split by metal. */
  byMonth: { month: string; goldProfit: number; silverProfit: number; margin: number | null; trades: number }[];
  byBranch: LabelValue[];
  /** Profit per day for the calendar heatmap. */
  byDay: DayValue[];
  topProducts: { product: string; trades: number; qty: number; revenue: number; margin: number | null }[];
  /** When trades are written, Monday to Sunday by hour. */
  tradeHours: HeatCell[];
}

export interface OrdersAnalytics extends AnalyticsBase {
  tradeStates: LabelValue[];
  orderItemStatus: LabelValue[];
  /** Average hours spent going from one recorded step to the next. */
  stepHours: { from: string; to: string; hours: number; orders: number }[];
  /** Orders moving between steps, for the flow chart. */
  flow: FlowLink[];
  /** Open orders by the latest step they reached, with how many days they have been waiting there. */
  waiting: { step: string; orders: { reference: string; days: number }[] }[];
}

export interface InventoryAnalytics extends AnalyticsBase {
  byBranch: { branch: string; gold: number; silver: number }[];
  /** Metal, then product family, by pieces: for the treemap. */
  tree: { metal: string; family: string; qty: number }[];
  low: { branch: string; product: string; qty: number; threshold: number }[];
  movementsByDay: { day: string; in: number; out: number }[];
  movementsSince: string | null;
}

export interface CustomersAnalytics extends AnalyticsBase {
  byMonth: { month: string; total: number; invoices: number }[];
  status: LabelValue[];
  topCustomers: LabelValue[];
  byDay: DayValue[];
  invoicesUntil: string | null;
}

export interface ChatbotAnalytics extends AnalyticsBase {
  byDay: DayValue[];
  outcome: LabelValue[];
  byMode: LabelValue[];
  latencyByMode: LabelValue[];
  hours: HeatCell[];
  feedback: { helpful: number; notHelpful: number; since: string | null };
  /** Procedure questions show their text; reply requests show only their length, since they hold customer messages. */
  recent: { at: string; text: string; status: string; seconds: number }[];
}

export interface OpsAnalytics extends AnalyticsBase {
  /** Failed price-feed fetches, Monday to Sunday by hour (Dublin time). */
  feedFailures: HeatCell[];
  feedByDay: { day: string; ok: number; failed: number }[];
  imports: { at: string; kind: string; file: string; by: string; status: string }[];
  importsByKind: LabelValue[];
}

export const AiFeedbackRequestSchema = z.object({ helpful: z.boolean() });
export type AiFeedbackRequest = z.infer<typeof AiFeedbackRequestSchema>;

/** One tradesheet figure set; every money chart is built from rows of these. */
export interface MoneyFigures {
  /** Sum of profit on every trade that has one. */
  profit: number;
  /** Receipts on trades marked invoiced. */
  invoiced: number;
  /** The tradesheet receipt column, every trade. */
  receipts: number;
  costs: number;
  vat: number;
  hedging: number;
  /** Receipts on paid trades with no cost yet (hedged, waiting for a P-line). */
  notCosted: number;
  /** Margin = marginProfit ÷ marginReceipts (trades with both). */
  marginProfit: number;
  marginReceipts: number;
}

export interface MoneyAnalytics extends AnalyticsBase {
  /** Per month × branch × metal over the period; the client sums what the filters keep. */
  months: ({ month: string; branch: string; metal: AnalyticsMetal } & MoneyFigures)[];
  /** The current month by day × branch × metal, whatever the period (Money by month's By day view). */
  days: ({ day: string; branch: string; metal: AnalyticsMetal } & MoneyFigures)[];
  /** Per day over the period, for the Profit ↔ Invoiced calendar. */
  calendar: { day: string; profit: number; invoiced: number }[];
  /** weight is fine grams from the catalogue (null when the sheet row isn't matched to a product); category BAR or COIN. */
  products: {
    product: string;
    metal: AnalyticsMetal;
    weight: number | null;
    category: string | null;
    trades: number;
    qty: number;
    receipts: number;
    profit: number;
    marginProfit: number;
    marginReceipts: number;
  }[];
  /** Quote episodes by the month they started (see QUOTE_LINK_DAYS). */
  quotes: { month: string; quotes: number; converted: number; open: number }[];
  /** Invoiced sheet rows against the books (every Zoho invoice and BC sale), by month. */
  books: {
    month: string;
    matched: number;
    sheetOnly: number;
    booksOnly: number;
    matchedRows: number;
    sheetOnlyRows: number;
    booksOnlyDocs: number;
  }[];
  topCustomers: LabelValue[];
  invoiceStatus: LabelValue[];
  invoicesUntil: string | null;
  branches: string[];
}

/** Days that link a quote to a later payment, and merge re-quotes for the same customer. */
export const QUOTE_LINK_DAYS = 7;

export interface StockExtraAnalytics extends AnalyticsBase {
  /** Paid, not-collected trades per trade date (all dates); the client applies the cut-off and buckets. */
  held: { day: string; trades: number; receipts: number }[];
  /** Live stock by line description, for valuing the stock at today's spot (the weight is in the variant: 1oz, 1/10oz, 100g, 1kg). */
  lines: { metal: string; kind: string; family: string; variant: string; qty: number }[];
  /** Premium actually charged on invoiced gold sales, weekly median: (receipt − VAT) ÷ (qty × spot × fine oz) − 1. */
  premiumCharged: { week: string; metal: AnalyticsMetal; median: number; trades: number }[];
  /** Trade states per month over the period, for the 100% bar view. */
  statesByMonth: { month: string; state: string; trades: number }[];
  today: string;
}

export interface TokenAnalytics extends AnalyticsBase {
  /** input is every input token, cachedInput the part of it served from the prompt cache (never add the two). */
  byDay: { day: string; input: number; cachedInput: number; output: number; costUsd: number }[];
  costUsd: number;
  questions: number;
}

/** The first day whose held stock the analytics pages count; set by an admin as a company setting. */
export const HELD_CUTOFF_SETTING_KEY = 'analytics.heldCutoff';
export const DEFAULT_HELD_CUTOFF = '2026-07-01';

const isRealIsoDate = (v: string) => {
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};

export const HeldCutoffSchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the form YYYY-MM-DD')
    .refine(isRealIsoDate, 'That is not a real date'),
});
export type HeldCutoff = z.infer<typeof HeldCutoffSchema>;
