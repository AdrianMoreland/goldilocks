/**
 * Holdings recap maths (F-57 S3). Pure, exact: amounts are read from decimal strings into
 * BigInt (no floating point), so cents never drift. The recap PDF's own script prints the
 * same figures in the reader; the parity test compares the two.
 */

import { z } from 'zod';
import { DocumentKindSchema } from './document-kind';
import { GRAMS_PER_TROY_OUNCE } from './pricing-math';
import { namedFineOz, unitSpec } from './documents';

/** Decimal places kept while multiplying (ounces and spot are read to 6 places). */
const DP = 6;
const ONE = 10n ** BigInt(DP);
const SCALE2 = ONE * ONE;

export interface HoldingLot {
  /** Fine troy ounces, as a decimal string (Prisma Decimal.toString()). */
  oz: string;
  /** What the customer paid for the lot, as a decimal string. */
  cost: string;
}

export interface HoldingLotResult {
  value: string;
  gain: string;
}

export interface HoldingsResult {
  lots: HoldingLotResult[];
  totalValue: string;
  totalGain: string;
  totalGainPct: string;
  averageNote: string;
}

/**
 * Reads what a person types in the spot field: "39,47", "39.47", "EUR45.10", "1,234.50".
 * With a comma and a dot, the last one is the decimal mark ("3.462,33" is 3462.33). A comma alone is
 * the decimal mark unless exactly three digits follow it, then it separates thousands ("3,462" is 3462).
 * Empty, zero, negative or unreadable input gives null. The recap PDF's script does the same.
 */
export function parseSpotInput(raw: string): string | null {
  let v = raw.replace(/[^0-9.,-]/g, '');
  if (v.includes('-')) return null;
  const dot = v.lastIndexOf('.');
  const comma = v.lastIndexOf(',');
  if (dot >= 0 && comma >= 0) v = dot > comma ? v.replace(/,/g, '') : v.replace(/\./g, '').replace(',', '.');
  else if (/^[1-9]\d{0,2}((,\d{3})+|(\.\d{3}){2,})$/.test(v)) v = v.replace(/[.,]/g, '');
  else v = v.replace(',', '.');
  if (!/^\d*\.?\d+$|^\d+\.$/.test(v)) return null;
  if (/^0*\.?0*$/.test(v)) return null;
  return v.endsWith('.') ? v.slice(0, -1) : v;
}

/** Decimal string to BigInt scaled by 10^DP (extra places are dropped). */
function toScaled(s: string): bigint {
  const [whole = '0', frac = ''] = s.trim().split('.');
  return BigInt(whole || '0') * ONE + BigInt(frac.padEnd(DP, '0').slice(0, DP));
}

/** Integer division rounding half away from zero. */
function divRound(n: bigint, d: bigint): bigint {
  const neg = n < 0n !== d < 0n;
  const a = n < 0n ? -n : n;
  const b = d < 0n ? -d : d;
  const q = (2n * a + b) / (2n * b);
  return neg ? -q : q;
}

function group(whole: string): string {
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** A value scaled by DP*2 as money with two decimals ("13,530.00"), optionally signed ("+1,079.50"). */
function money(scaled2: bigint, signed: boolean): string {
  const cents = divRound(scaled2, SCALE2 / 100n);
  const neg = cents < 0n;
  const a = neg ? -cents : cents;
  const text = `${group((a / 100n).toString())}.${(a % 100n).toString().padStart(2, '0')}`;
  return (neg ? '-' : signed ? '+' : '') + text;
}

/** Tenths of a percent as "+8.7%". */
function pct(tenths: bigint): string {
  const neg = tenths < 0n;
  const a = neg ? -tenths : tenths;
  return `${neg ? '-' : '+'}${a / 10n}.${a % 10n}%`;
}

/** Rounded to whole cents, still scaled by DP*2, so printed rows add up to the printed total. */
const wholeCents = (scaled2: bigint): bigint => divRound(scaled2, SCALE2 / 100n) * (SCALE2 / 100n);

/**
 * Values the lots at a spot price typed by a person. Returns null when the spot is not
 * usable or there are no lots, so the caller shows the fallback instead of a number.
 */
export function computeHoldings(lots: HoldingLot[], spotRaw: string): HoldingsResult | null {
  const spotText = parseSpotInput(spotRaw);
  if (spotText === null || lots.length === 0) return null;
  const spot = toScaled(spotText);

  let totalValue = 0n;
  let totalCost = 0n;
  const out: HoldingLotResult[] = [];
  for (const lot of lots) {
    const value = wholeCents(toScaled(lot.oz) * spot);
    const cost = wholeCents(toScaled(lot.cost) * ONE);
    totalValue += value;
    totalCost += cost;
    out.push({ value: money(value, false), gain: money(value - cost, true) });
  }

  const gain = totalValue - totalCost;
  // Zero cost (gifted lots): a percentage is meaningless, show a dash.
  const totalGainPct = totalCost === 0n ? '–' : pct(divRound(gain * 1000n, totalCost));
  // Against the average cost per ounce. Not called a break-even price: a buyback price can be below spot.
  const averageNote =
    totalValue >= totalCost
      ? 'Spot is at or above your average cost'
      : totalValue === 0n
      ? '–'
      : `Spot needs to rise ${(divRound((totalCost - totalValue) * 1000n, totalValue) / 10n).toString()}.${(divRound((totalCost - totalValue) * 1000n, totalValue) % 10n).toString()}% to reach your average cost`;

  return {
    lots: out,
    totalValue: money(totalValue, false),
    totalGain: money(gain, true),
    totalGainPct,
    averageNote,
  };
}

/** One purchase line as found in Goldilocks data (Zoho-era invoice line or Business Central sale rows). */
export interface RecapSourceLine {
  /** Stable id of the line within the lookup, for approve/exclude. */
  key: string;
  invoiceRef: string;
  itemName: string;
  qty: number;
  /** 'GOLD' or 'SILVER'; anything else is not holdings. */
  metal: string | null;
  weightLabel: string | null;
  purityPermille: number | null;
  /** What was paid for the line. Null when the data has no amount. */
  cost: number | null;
  /** Serial numbers of the bars on the line, when the document lists them. */
  serials?: string[];
  /** The bars' refiner or mint, when the product or the printed text names it. */
  refinery?: string | null;
}

/** A purchase line offered for the recap; staff approve or exclude it. */
export const RecapLotCandidateSchema = z.object({
  key: z.string(),
  invoiceRef: z.string(),
  name: z.string(),
  metal: z.enum(['GOLD', 'SILVER']),
  qty: z.number(),
  /** Fine troy ounces as a decimal string, null when weight or purity is not known (staff fill it in). */
  fineOz: z.string().nullable(),
  /** Cost as a decimal string, null when unknown. */
  cost: z.string().nullable(),
  /** On by default only when both fineOz and cost are known. */
  included: z.boolean(),
  /** Serial numbers of the bars on the line; empty when the document lists none. */
  serials: z.array(z.string()),
  /** Refiner or mint of the bars; empty when not known. */
  refinery: z.string(),
});
export type RecapLotCandidate = z.infer<typeof RecapLotCandidateSchema>;

/** Trims a number to at most 6 decimals without a trailing zero tail ("1.9998"). */
function plain(n: number): string {
  return n.toFixed(DP).replace(/\.?0+$/, '');
}

const SERIAL_REFINER = /^([A-Z]{2,5})\s*:\s*(\S.*)$/;

/** Takes a refiner written in front of the serials ("RCM: 1234") out of them, when they all name the same one. */
export function splitRefiner(serials: string[]): { refiner: string; serials: string[] } {
  const found = serials.map((s) => SERIAL_REFINER.exec(s.trim()));
  const names = new Set(found.map((m) => m?.[1]));
  const [refiner] = names;
  if (names.size !== 1 || !refiner) return { refiner: '', serials };
  return { refiner, serials: found.map((m) => m![2]!) };
}

/**
 * Pure: purchase lines to recap lots. Fine ounces come from unitSpec's weight and purity; a line it
 * cannot work out is left out until staff fill it in.
 */
export function buildRecapLots(lines: RecapSourceLine[]): RecapLotCandidate[] {
  const lots: RecapLotCandidate[] = [];
  for (const line of lines) {
    const metal = line.metal?.toUpperCase();
    if (metal !== 'GOLD' && metal !== 'SILVER') continue;
    const { weight, purityPermille } = unitSpec({ ...line, metal });
    let fineOz: string | null = null;
    const coinOz = namedFineOz({ ...line, metal });
    if (coinOz !== null) fineOz = plain(line.qty * coinOz);
    else if (weight && purityPermille) {
      const oz = weight.unit === 'oz' ? weight.value : weight.value / GRAMS_PER_TROY_OUNCE;
      fineOz = plain(line.qty * oz * (purityPermille / 1000));
    }
    const cost = line.cost === null ? null : plain(line.cost);
    const printed = splitRefiner(line.serials ?? []);
    lots.push({
      key: line.key,
      invoiceRef: line.invoiceRef,
      name: line.itemName,
      metal,
      qty: line.qty,
      fineOz,
      cost,
      included: fineOz !== null && cost !== null,
      serials: printed.serials,
      refinery: printed.refiner || (line.refinery ?? ''),
    });
  }
  return lots;
}

/** The most rows one recap PDF holds: one per bar or item. */
export const MAX_RECAP_ROWS = 200;

/** Bars are listed one by one; coins and other items share one row per purchase line. */
export function isBarLine(line: { name?: string }): boolean {
  return /\bbars?\b/i.test(line.name ?? '');
}

/** How many rows a purchase line takes: one per bar, else one. A part quantity (weight sold loose) is one row. */
export function recapRowCount(line: { name?: string; qty?: number; serials?: string[] }): number {
  if (!isBarLine(line)) return 1;
  const whole = line.qty !== undefined && Number.isInteger(line.qty) ? line.qty : 1;
  return Math.max(whole, line.serials?.length ?? 0, 1);
}

/** Splits a total into n parts that add up to it again, in steps of 1/scale. */
function shares(total: string, n: number, scale: number): string[] {
  const units = Math.round(Number(total) * scale);
  const base = Math.floor(units / n);
  return Array.from({ length: n }, (_, i) => plain((base + (i < units - base * n ? 1 : 0)) / scale));
}

/** Pure: one row per bar, with the line's fine ounces and cost shared equally between its bars. */
export function recapRows<L extends { fineOz: string; cost: string; name?: string; qty?: number; serials?: string[] }>(lines: L[]) {
  return lines.flatMap((line) => {
    const n = recapRowCount(line);
    const oz = shares(line.fineOz, n, 10 ** DP);
    const cost = shares(line.cost, n, 100);
    return oz.map((fineOz, i) => ({ ...line, fineOz, cost: cost[i]!, serial: isBarLine(line) ? (line.serials?.[i] ?? '') : (line.serials ?? []).join(', ') }));
  });
}

export const RecapLookupRequestSchema = z.object({
  /** Invoice numbers (Zoho-era or Business Central document numbers) of one customer. */
  invoiceRefs: z.array(z.string().trim().min(1).max(60)).min(1).max(20),
});
export type RecapLookupRequest = z.infer<typeof RecapLookupRequestSchema>;

export const RecapLookupResponseSchema = z.object({
  customerId: z.number().int().positive(),
  /** For the review screen only; never stored in a record or logged. */
  customerName: z.string(),
  /** Always EUR: recaps are shown in euro. */
  currency: z.string(),
  lots: z.array(RecapLotCandidateSchema),
  /** What staff should know about the costs, such as VAT being included. */
  notes: z.array(z.string()).optional(),
});
export type RecapLookupResponse = z.infer<typeof RecapLookupResponseSchema>;

/** A recap read from an uploaded invoice or sales order: the same lots, plus what the file said. */
export const RecapImportResponseSchema = RecapLookupResponseSchema.extend({
  /** Null when the printed customer name did not match exactly one customer. */
  customerId: z.number().int().positive().nullable(),
  source: z.literal('IMPORT'),
  documentKind: DocumentKindSchema,
  documentNo: z.string(),
  customerLinked: z.boolean(),
  /** What staff should look at: lines left out, products not recognised, values to check. */
  notes: z.array(z.string()),
});
export type RecapImportResponse = z.infer<typeof RecapImportResponseSchema>;

const Decimal = z.string().regex(/^\d+(\.\d{1,6})?$/, 'Use a plain number');

/** What the recap PDF is made from: the lots staff approved and the spot price typed at generation. */
export const RecapReadySchema = z
  .object({
    kind: z.literal('RECAP'),
    /** Null for an imported document whose customer is not in Goldilocks; the typed name is then in customerName. */
    customerId: z.number().int().positive().nullable(),
    customerName: z.string().trim().min(1).max(200).optional(),
    invoiceRefs: z.array(z.string().trim().min(1).max(60)).min(1).max(20),
    /** ISO currency code taken from the customer's invoices. */
    currency: z.string().regex(/^[A-Z]{3}$/),
    /** Spot price per troy ounce as typed; read with parseSpotInput. */
    spot: z.string().trim().min(1).max(20),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    lots: z
      .array(
        z.object({
          invoiceRef: z.string().trim().min(1).max(60),
          name: z.string().trim().min(1).max(200),
          metal: z.enum(['GOLD', 'SILVER']),
          fineOz: Decimal,
          cost: Decimal,
          /** Bars or items on the line; absent on recaps stored before rows were per bar. */
          qty: z.number().positive().max(10_000).optional(),
          /** One per bar, in order; empty where a bar has none. */
          serials: z.array(z.string().trim().max(60)).max(200).default([]),
          refinery: z.string().trim().max(60).default(''),
        }),
      )
      .min(1)
      .max(MAX_RECAP_ROWS),
  })
  .refine((d) => d.lots.reduce((a, l) => a + recapRowCount(l), 0) <= MAX_RECAP_ROWS, {
    message: `A recap holds up to ${MAX_RECAP_ROWS} rows.`,
    path: ['lots'],
  })
  .refine((d) => parseSpotInput(d.spot) !== null, { message: 'Enter the spot price.', path: ['spot'] })
  .refine((d) => d.customerId !== null || d.customerName !== undefined, {
    message: 'Enter the customer name.',
    path: ['customerName'],
  });
export type RecapReady = z.infer<typeof RecapReadySchema>;
