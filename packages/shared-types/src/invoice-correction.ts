import { z } from 'zod';

/**
 * Invoice corrections (F-57 S2). A correction may change wording only: the product name and a
 * serial and a comment under a line. Anything financial, the dates, the invoice number and the customer stay as
 * issued; the fix for those is a credit note and a new invoice in Business Central.
 *
 * Amounts are kept as the strings printed on the invoice and compared as decimals, never as floats.
 */

export const InvoiceLineSchema = z.object({
  productName: z.string(),
  /** The serial number column. Empty when the invoice has none. */
  serial: z.string(),
  /** Free text under the line, where serial numbers go. */
  comment: z.string(),
  quantity: z.string(),
  unitPrice: z.string(),
  lineTotal: z.string(),
  vatRate: z.string(),
});

export const InvoiceModelSchema = z.object({
  invoiceNo: z.string(),
  invoiceDate: z.string(),
  dueDate: z.string(),
  /** The customer block exactly as printed. It is only compared, never stored or logged. */
  customerBlock: z.string(),
  currency: z.string(),
  lines: z.array(InvoiceLineSchema),
  net: z.string(),
  vat: z.string(),
  gross: z.string(),
  /** Payment made and balance due, when the invoice prints them. */
  paid: z.string().optional(),
  balanceDue: z.string().optional(),
});

export type InvoiceLine = z.infer<typeof InvoiceLineSchema>;
export type InvoiceModel = z.infer<typeof InvoiceModelSchema>;

export type CorrectionClassification =
  | { allowed: true }
  | { allowed: false; field: string; reason: string };

const NEXT_STEP = 'Issue a credit note and a new invoice in Business Central instead.';

/** "5,600.00" and "5600.0" are the same amount. Strips thousands commas, a currency sign and trailing zeros. */
function normaliseAmount(value: string): string {
  const cleaned = value.replace(/[,\s€$£]/g, '').replace(/^\(-\)/, '-');
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return cleaned;
  const [whole = '0', fraction = ''] = cleaned.split('.');
  const trimmed = fraction.replace(/0+$/, '');
  const sign = whole.startsWith('-') ? '-' : '';
  const digits = whole.replace('-', '').replace(/^0+(?=\d)/, '');
  return `${sign}${digits}${trimmed ? `.${trimmed}` : ''}`;
}

const blocked = (field: string): CorrectionClassification => ({
  allowed: false,
  field,
  reason: `The ${field} cannot be changed on an issued invoice. ${NEXT_STEP}`,
});

function sameAmount(a: string, b: string): boolean {
  return normaliseAmount(a) === normaliseAmount(b);
}

/** Allowed only when the product names, serials and line comments are the sole differences. Pure and deterministic. */
export function classifyCorrection(before: InvoiceModel, after: InvoiceModel): CorrectionClassification {
  if (before.invoiceNo !== after.invoiceNo) return blocked('invoice number');
  if (before.invoiceDate !== after.invoiceDate) return blocked('invoice date');
  if (before.dueDate !== after.dueDate) return blocked('due date');
  if (before.customerBlock !== after.customerBlock) return blocked('customer');
  if (before.currency !== after.currency) return blocked('currency');
  if (before.lines.length !== after.lines.length) return blocked('number of lines');

  for (let i = 0; i < before.lines.length; i += 1) {
    const b = before.lines[i]!;
    const a = after.lines[i]!;
    const n = i + 1;
    if (!sameAmount(b.quantity, a.quantity)) return blocked(`line ${n} quantity`);
    if (!sameAmount(b.unitPrice, a.unitPrice)) return blocked(`line ${n} unit price`);
    if (!sameAmount(b.lineTotal, a.lineTotal)) return blocked(`line ${n} line total`);
    if (!sameAmount(b.vatRate, a.vatRate)) return blocked(`line ${n} VAT rate`);
  }
  if (!sameAmount(before.net, after.net)) return blocked('net total');
  if (!sameAmount(before.vat, after.vat)) return blocked('VAT total');
  if (!sameAmount(before.gross, after.gross)) return blocked('gross total');
  if (!sameAmount(before.paid ?? '', after.paid ?? '')) return blocked('payment made');
  if (!sameAmount(before.balanceDue ?? '', after.balanceDue ?? '')) return blocked('balance due');

  for (let i = 0; i < after.lines.length; i += 1) {
    if (after.lines[i]!.productName.trim() === '') {
      return { allowed: false, field: `line ${i + 1} product name`, reason: 'A product name cannot be left empty.' };
    }
  }
  return { allowed: true };
}

/** The only kinds of edit a person can ask for. There is deliberately no amount edit. */
export const CorrectionEditSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('REPLACE_TEXT'),
    role: z.enum(['PRODUCT_NAME', 'SERIAL', 'LINE_COMMENT']),
    lineIndex: z.number().int().min(0).max(200),
    oldText: z.string().min(1).max(300),
    newText: z.string().trim().min(1).max(300),
  }),
  z.object({
    kind: z.literal('ADD_SERIAL'),
    lineIndex: z.number().int().min(0).max(200),
    text: z.string().trim().min(1).max(300),
  }),
  z.object({
    kind: z.literal('ADD_LINE_COMMENT'),
    lineIndex: z.number().int().min(0).max(200),
    text: z.string().trim().min(1).max(300),
  }),
]);

export type CorrectionEdit = z.infer<typeof CorrectionEditSchema>;

export const CorrectionRequestSchema = z.object({
  /** The version the person was looking at; the server answers 409 if a newer one exists. */
  baseVersion: z.number().int().min(0),
  /** Why the correction is made. Kept on the correction record, never in the audit detail or logs. */
  reason: z.string().trim().min(5).max(500),
  edits: z.array(CorrectionEditSchema).min(1).max(20),
});

export type CorrectionRequest = z.infer<typeof CorrectionRequestSchema>;

/** What the correction screen shows for one invoice: its current wording and its versions. */
export const InvoiceCorrectionStateSchema = z.object({
  invoiceNo: z.string(),
  /** The latest stored version. 0 is the invoice as uploaded. */
  version: z.number().int().min(0),
  /** False when the file just uploaded differs from the stored original; the stored version is still the one used. */
  sameAsOriginal: z.boolean(),
  lines: z.array(
    z.object({
      productName: z.string(),
      serial: z.string(),
      comment: z.string(),
    }),
  ),
  versions: z.array(
    z.object({
      version: z.number().int().min(0),
      createdAt: z.string(),
      createdBy: z.string(),
      reason: z.string(),
    }),
  ),
});

export type InvoiceCorrectionState = z.infer<typeof InvoiceCorrectionStateSchema>;

export const BC_FOLLOW_UP_STATES = ['BC_PENDING', 'BC_DONE'] as const;

export const BcFollowUpItemSchema = z.object({
  id: z.number().int(),
  invoiceNo: z.string(),
  version: z.number().int(),
  state: z.enum(BC_FOLLOW_UP_STATES),
  createdAt: z.string(),
  createdBy: z.string(),
  doneBy: z.string().nullable(),
  doneAt: z.string().nullable(),
});

export type BcFollowUpItem = z.infer<typeof BcFollowUpItemSchema>;

export const BcFollowUpListResponseSchema = z.object({
  items: z.array(BcFollowUpItemSchema),
});

export type BcFollowUpListResponse = z.infer<typeof BcFollowUpListResponseSchema>;
