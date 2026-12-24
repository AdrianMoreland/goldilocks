import { QUOTE_LINK_DAYS } from './analytics.schema';
import { ORDER_LIFECYCLE_LABELS, type NextAction, type OrderLifecycle } from './orders';
import { toCsv } from './stocktake';

/** One tradesheet row, as far as pairing quotes with payments needs it. */
export interface QuoteCheckRow {
  id: number;
  reference: string;
  client: string;
  customerId: number | null;
  productId: number | null;
  productText: string;
  /** yyyy-mm-dd, null when the row has no date. */
  date: string | null;
  quoteOnly: boolean;
  receipt: number | null;
  collected: boolean;
}

/** Why a quote row looks paid: the paid row that followed it, or null when the quote row itself is marked collected. */
export type PaidQuote = { reference: string; date: string } | null;

/**
 * Quote rows that look paid but still say "Quote Only". A later payment adds paid rows and leaves the quote row, so a
 * paid row (not a quote, money received) for the same customer and product, on the quote day or up to
 * QUOTE_LINK_DAYS after it, answers the quote. One paid row answers one quote: the latest one before it. A quote row
 * marked collected counts too.
 */
export function paidQuotes(rows: readonly QuoteCheckRow[]): Map<number, PaidQuote> {
  const DAY = 86_400_000;
  const word = (s: string) => s.trim().toLowerCase();
  const sameCustomer = (q: QuoteCheckRow, p: QuoteCheckRow) =>
    (q.customerId !== null && q.customerId === p.customerId) || ((q.customerId === null || p.customerId === null) && !!word(q.client) && word(q.client) === word(p.client));
  const sameProduct = (q: QuoteCheckRow, p: QuoteCheckRow) => (q.productId !== null && p.productId !== null ? q.productId === p.productId : word(q.productText) === word(p.productText));

  const found = new Map<number, PaidQuote>();
  for (const q of rows) if (q.quoteOnly && q.collected) found.set(q.id, null);

  const dated = rows.filter((r): r is QuoteCheckRow & { date: string } => r.date !== null).sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
  const quotes = dated.filter((r) => r.quoteOnly);
  for (const p of dated) {
    if (p.quoteOnly || !p.receipt || p.receipt <= 0) continue;
    const from = new Date(Date.parse(p.date) - QUOTE_LINK_DAYS * DAY).toISOString().slice(0, 10);
    const q = quotes.filter((x) => !found.has(x.id) && x.date >= from && x.date <= p.date && sameCustomer(x, p) && sameProduct(x, p)).pop();
    if (q) found.set(q.id, { reference: p.reference, date: p.date });
  }
  return found;
}

/** The next action shown for a quote that looks paid. It asks for a check: no step is recorded from here. */
export const paidQuoteAction = (paid: PaidQuote): NextAction => ({
  code: 'CHECK_QUOTE',
  label: paid ? `Check: paid on ${paid.reference} (${paid.date}), this row still says Quote Only` : 'Check: marked collected, but this row still says Quote Only',
  who: null,
  step: null,
});

/** What the orders export holds: the columns the Orders page shows, one line per order. */
export function ordersCsv(
  rows: readonly {
    date: string | null;
    reference: string;
    client: string;
    branchCode: string | null;
    metal: string;
    qty: number | null;
    product: string;
    amount: number | null;
    cpty: string | null;
    supplierInvoice: string | null;
    lifecycle: OrderLifecycle;
    nextAction: { label: string };
    openTasks: number;
  }[],
): string {
  return toCsv(
    ['Date', 'Reference', 'Customer', 'Branch', 'Metal', 'Quantity', 'Product', 'Amount (EUR)', 'CPTY', 'Supplier invoice', 'Stage', 'Next action', 'Open sheet tasks'],
    rows.map((r) => [
      r.date ?? '',
      r.reference,
      r.client,
      r.branchCode ?? '',
      r.metal,
      r.qty ?? '',
      r.product,
      r.amount ?? '',
      r.cpty ?? '',
      r.supplierInvoice ?? '',
      ORDER_LIFECYCLE_LABELS[r.lifecycle],
      r.nextAction.label,
      r.openTasks,
    ]),
  );
}
