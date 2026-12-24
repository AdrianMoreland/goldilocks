import { z } from 'zod';
import { DocumentKindSchema } from './document-kind';
import { GRAMS_PER_TROY_OUNCE } from './pricing-math';

/** Customer documents (F-57). A document draft holds only what the PDF needs; the customer's name is read at render time. */


export const PRODUCT_FAMILIES = ['GOLD_COIN', 'GOLD_BAR', 'SILVER_COIN', 'SILVER_BAR'] as const;
export type ProductFamily = (typeof PRODUCT_FAMILIES)[number];

const DateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date as YYYY-MM-DD');

const productFields = {
  name: z.string().trim().min(1).max(200),
  family: z.enum(PRODUCT_FAMILIES),
  quantity: z.number().int().min(1).max(100000),
  /** The unit the product is sold in: troy ounces or grams. */
  unit: z.enum(['oz', 'g']),
  /** Weight of one piece in `unit`. */
  unitWeight: z.number().positive().max(1_000_000).nullable(),
  /** Fineness in parts per thousand, for example 999.9. */
  purityPermille: z.number().positive().max(1000).nullable(),
  /** The mint or refiner named in the statement. */
  mint: z.string().trim().max(120),
};

export const CertificateProductDraftSchema = z.object(productFields);

const certificateFields = {
  kind: z.literal('CERTIFICATE'),
  /** The Goldilocks customer. Null for an imported document whose customer is not here: then customerName is typed. */
  customerId: z.number().int().positive().nullable(),
  /** Only for a customer that is not in Goldilocks. A linked customer's name is read at render time, never stored here. */
  customerName: z.string().trim().max(120).optional(),
  invoiceRefs: z.array(z.string().trim().min(1).max(60)).min(1).max(20),
  verificationDate: DateOnly,
  /** Typed name of the person signing for the company. */
  representative: z.string().trim().max(80),
};

/** What the review form holds: weight, purity, mint or representative may still be empty. */
export const CertificateDraftSchema = z.object({
  ...certificateFields,
  products: z.array(CertificateProductDraftSchema).min(1).max(50),
});
export type CertificateDraft = z.infer<typeof CertificateDraftSchema>;

/** What the PDF is made from: every field the page prints is filled in. */
export const CertificateReadySchema = z
  .object({
    ...certificateFields,
    representative: z.string().trim().min(1).max(80),
    products: z
      .array(
        z.object({
          ...productFields,
          unitWeight: z.number().positive().max(1_000_000),
          purityPermille: z.number().positive().max(1000),
          mint: z.string().trim().min(1).max(120),
        }),
      )
      .min(1)
      .max(50),
  })
  .refine((d) => d.customerId !== null || (d.customerName ?? '').trim() !== '', {
    message: 'Enter the customer name.',
    path: ['customerName'],
  });
export type CertificateReady = z.infer<typeof CertificateReadySchema>;

/** The invoice behind a draft, as found in Goldilocks data. */
export interface CertificateSourceLine {
  itemName: string;
  qty: number;
  /** 'GOLD' or 'SILVER'; anything else (fees, platinum) is not a product on the statement. */
  metal: string | null;
  refinery?: string | null;
  /** Text to read the unit weight from when the item name has none. */
  weightLabel?: string | null;
  /** Fineness stored on the product, in parts per thousand (999.9). Null or missing: staff fill it in. */
  purityPermille?: number | null;
}

export interface CertificateSource {
  customerId: number | null;
  /** The printed name, kept in the draft only when there is no Goldilocks customer. */
  customerName?: string;
  invoiceRefs: string[];
  verificationDate: string;
  lines: CertificateSourceLine[];
}

const COIN_WORDS = /coin|philharmoni|krugerrand|maple|britannia|eagle|sovereign|libertad|kangaroo|nugget|panda|buffalo/i;

/** Reads "1oz", "1/10 oz", "100g", "1kg" and "10 troy ounce" from product text. */
export function parseUnitWeight(text: string): { unit: 'oz' | 'g'; value: number } | null {
  const frac = /(\d+)\s*\/\s*(\d+)\s*(?:troy\s*)?(?:oz|ounces?)\b/i.exec(text);
  if (frac) return { unit: 'oz', value: Math.round((Number(frac[1]) / Number(frac[2])) * 1e6) / 1e6 };
  const m = /(\d+(?:[.,]\d+)?)\s*(kg|kilos?|kilograms?|grams?|g|(?:troy\s*)?oz|(?:troy\s*)?ounces?)\b/i.exec(text);
  if (!m) return null;
  const n = Number((m[1] ?? '').replace(',', '.'));
  const u = (m[2] ?? '').toLowerCase();
  if (u.startsWith('k')) return { unit: 'g', value: n * 1000 };
  if (u.startsWith('g')) return { unit: 'g', value: n };
  return { unit: 'oz', value: n };
}

type Weight = { unit: 'oz' | 'g'; value: number };
type CoinSpec = {
  name: RegExp;
  gold?: number;
  silver?: number;
  /** Used when the name carries no weight. */
  weight?: Weight;
  /** The named ounces are the fine content, so the struck coin weighs more. */
  namedIsFine?: boolean;
  /** Set only where one mint strikes the coin. */
  mint?: string;
};

const ONE_OZ: Weight = { unit: 'oz', value: 1 };
const COINS: CoinSpec[] = [
  { name: /half[\s-]*sovereign/i, gold: 916.7, weight: { unit: 'g', value: 3.994 } },
  { name: /sovereign/i, gold: 916.7, weight: { unit: 'g', value: 7.988 } },
  { name: /krugerrand/i, mint: 'South African Mint', gold: 916.7, silver: 999, weight: ONE_OZ, namedIsFine: true },
  { name: /american (?:gold )?eagle|gold eagle/i, mint: 'United States Mint', gold: 916.7, weight: ONE_OZ, namedIsFine: true },
  { name: /silver eagle/i, mint: 'United States Mint', silver: 999, weight: ONE_OZ },
  { name: /britannia/i, mint: 'Royal Mint', gold: 999.9, silver: 999, weight: ONE_OZ },
  { name: /maple/i, mint: 'Royal Canadian Mint', gold: 999.9, silver: 999.9, weight: ONE_OZ },
  { name: /philharmoni/i, mint: 'Austrian Mint', gold: 999.9, silver: 999, weight: ONE_OZ },
  { name: /buffalo/i, mint: 'United States Mint', gold: 999.9, silver: 999, weight: ONE_OZ },
  { name: /kangaroo|nugget/i, mint: 'Perth Mint', gold: 999.9, weight: ONE_OZ },
];
const BAR_PURITY = { GOLD: 999.9, SILVER: 999 };

/**
 * Weight and purity of a product line. What the product table or the printed text already says wins; a
 * well-known coin or a bar fills the rest from its usual specification, and `assumed` names what was filled in.
 */
export function unitSpec(line: {
  itemName: string;
  metal: 'GOLD' | 'SILVER';
  weightLabel?: string | null;
  purityPermille?: number | null;
}): { weight: Weight | null; purityPermille: number | null; assumed: ('weight' | 'purity')[] } {
  const assumed: ('weight' | 'purity')[] = [];
  const coin = COINS.find((c) => c.name.test(line.itemName));
  const usual = coin ? coin[line.metal === 'GOLD' ? 'gold' : 'silver'] : /\bbars?\b/i.test(line.itemName) ? BAR_PURITY[line.metal] : undefined;
  let weight = parseUnitWeight(line.itemName) ?? (line.weightLabel ? parseUnitWeight(line.weightLabel) : null);
  // a "0.1867oz melt" label is the coin's fine gold already, so the struck coin weighs more
  if (weight && line.purityPermille && !parseUnitWeight(line.itemName) && /\bmelt\b/i.test(line.weightLabel ?? '')) {
    const grams = weight.unit === 'oz' ? weight.value * GRAMS_PER_TROY_OUNCE : weight.value;
    weight = { unit: 'g', value: Math.round((grams / (line.purityPermille / 1000)) * 1e4) / 1e4 };
  }
  if (!weight && coin?.weight && usual) {
    weight = coin.weight;
    assumed.push('weight');
  }
  let purityPermille = line.purityPermille ?? null;
  if (purityPermille === null && usual) {
    purityPermille = usual;
    assumed.push('purity');
  }
  if (weight?.unit === 'oz' && coin?.namedIsFine && line.metal === 'GOLD' && purityPermille) {
    weight = { unit: 'oz', value: Math.round((weight.value / (purityPermille / 1000)) * 1e6) / 1e6 };
  }
  return { weight, purityPermille, assumed };
}

/**
 * Fine ounces in one gold bullion coin sold by the ounce, or null. Its mint guarantees the named ounces as pure
 * gold (the struck coin weighs a little more), so a 1 oz coin counts as 1 fine oz whatever its fineness.
 */
export function namedFineOz(line: { itemName: string; metal: 'GOLD' | 'SILVER'; weightLabel?: string | null }): number | null {
  if (line.metal !== 'GOLD') return null;
  const coin = COINS.find((c) => c.name.test(line.itemName));
  if (!coin?.gold || coin.weight?.unit !== 'oz') return null;
  const named = parseUnitWeight(line.itemName) ?? (line.weightLabel ? parseUnitWeight(line.weightLabel) : null) ?? coin.weight;
  return named.unit === 'oz' ? named.value : null;
}

const round = (n: number, dp: number) => Math.round(n * 10 ** dp) / 10 ** dp;

/** Totals for one product row. Weights print to two decimals. */
export function certificateTotals(p: { quantity: number; unit: 'oz' | 'g'; unitWeight: number; purityPermille: number }) {
  const totalGramsRaw = p.unit === 'oz' ? p.quantity * p.unitWeight * GRAMS_PER_TROY_OUNCE : p.quantity * p.unitWeight;
  const fineGramsRaw = (totalGramsRaw * p.purityPermille) / 1000;
  return {
    totalOz: round(totalGramsRaw / GRAMS_PER_TROY_OUNCE, 2),
    totalGrams: round(totalGramsRaw, 2),
    fineOz: round(fineGramsRaw / GRAMS_PER_TROY_OUNCE, 2),
    fineGrams: round(fineGramsRaw, 2),
  };
}

/** Pure: turns an invoice's lines into the first draft. Weight and purity come from unitSpec; staff can change them. */
export function buildCertificateDraft(src: CertificateSource): CertificateDraft {
  const products: CertificateDraft['products'] = [];
  for (const line of src.lines) {
    const metal = line.metal?.toUpperCase();
    if (metal !== 'GOLD' && metal !== 'SILVER') continue;
    const coin = COIN_WORDS.test(line.itemName);
    const { weight, purityPermille } = unitSpec({ ...line, metal });
    products.push({
      name: line.itemName,
      family: `${metal}_${coin ? 'COIN' : 'BAR'}` as ProductFamily,
      quantity: Math.max(1, Math.round(line.qty)),
      unit: weight?.unit ?? 'oz',
      unitWeight: weight?.value ?? null,
      purityPermille,
      mint: line.refinery?.trim() || COINS.find((c) => c.name.test(line.itemName))?.mint || '',
    });
  }
  return {
    kind: 'CERTIFICATE',
    customerId: src.customerId,
    ...(src.customerId === null && src.customerName ? { customerName: src.customerName } : {}),
    invoiceRefs: src.invoiceRefs,
    verificationDate: src.verificationDate,
    representative: '',
    products,
  };
}

export const CertificateLookupRequestSchema = z.object({
  /** An invoice number: a Zoho-era invoice, or a Business Central document number. */
  invoiceRef: z.string().trim().min(1).max(60),
});
export type CertificateLookupRequest = z.infer<typeof CertificateLookupRequestSchema>;

export const CertificateLookupResponseSchema = z.object({
  draft: CertificateDraftSchema,
  /** Shown on the review form for checking; never stored in the draft. */
  customerName: z.string(),
  source: z.enum(['ZOHO', 'BC', 'IMPORT']),
});
export type CertificateLookupResponse = z.infer<typeof CertificateLookupResponseSchema>;

/** A statement drafted from an uploaded invoice or sales order. The file itself is read and dropped, never stored. */
export const CertificateImportResponseSchema = CertificateLookupResponseSchema.extend({
  source: z.literal('IMPORT'),
  documentKind: DocumentKindSchema,
  documentNo: z.string(),
  /** True when the printed customer name matched one customer in Goldilocks. */
  customerLinked: z.boolean(),
  /** What staff should look at: lines left out, products not recognised, values taken from the printed text. */
  notes: z.array(z.string()),
});
export type CertificateImportResponse = z.infer<typeof CertificateImportResponseSchema>;

/** What an uploaded PDF is, read before staff choose what to make with it. Nothing is stored. */
export const DocumentDetectResponseSchema = z.object({
  documentNo: z.string(),
  documentKind: DocumentKindSchema,
  customerName: z.string(),
  lineCount: z.number().int(),
  /** False when the wording tool would refuse this file. */
  correctable: z.boolean(),
});
export type DocumentDetectResponse = z.infer<typeof DocumentDetectResponseSchema>;

export const DocumentSummarySchema = z.object({
  id: z.number().int(),
  kind: z.enum(['CERTIFICATE', 'RECAP', 'INVOICE_CORRECTION']),
  invoiceRefs: z.array(z.string()),
  createdAt: z.string(),
  createdBy: z.string(),
});
export type DocumentSummary = z.infer<typeof DocumentSummarySchema>;

export const DocumentListResponseSchema = z.object({ documents: z.array(DocumentSummarySchema) });
export type DocumentListResponse = z.infer<typeof DocumentListResponseSchema>;
