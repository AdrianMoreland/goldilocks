import { z } from 'zod';

export const DocumentKindSchema = z.enum(['INVOICE', 'SALES_ORDER', 'QUOTE', 'PURCHASE_ORDER', 'PURCHASE_INVOICE']);
export type DocumentKind = z.infer<typeof DocumentKindSchema>;

/**
 * The number series tells the documents apart. INV is the earlier system (to September 2026), PPI and PSIN are
 * posted sales invoices. SOR is a sales order: paid and not yet collected, so it is not posted.
 */
const PREFIXES: Record<string, DocumentKind> = {
  INV: 'INVOICE',
  PPI: 'INVOICE',
  PSIN: 'INVOICE',
  SOR: 'SALES_ORDER',
  SQT: 'QUOTE',
  POR: 'PURCHASE_ORDER',
  PPIN: 'PURCHASE_INVOICE',
};

export function documentKindOf(documentNo: string): DocumentKind | null {
  const prefix = /^([A-Za-z]+)-/.exec(documentNo.trim())?.[1];
  return (prefix && PREFIXES[prefix.toUpperCase()]) || null;
}

export const DOCUMENT_KIND_LABEL: Record<DocumentKind, string> = {
  INVOICE: 'an invoice',
  SALES_ORDER: 'a sales order',
  QUOTE: 'a quote',
  PURCHASE_ORDER: 'a purchase order',
  PURCHASE_INVOICE: 'a purchase invoice',
};
