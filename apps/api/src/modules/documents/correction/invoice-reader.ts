import type { InvoiceModel } from '@goldilocks/shared-types';
import type { Span } from './content';
import type { LineSpans, ReadInvoice } from './reader-types';

export type { InvoiceLayout, LineSpans, ReadInvoice } from './reader-types';
import { CorrectionRefused, spansOf, type OpenPdf } from './pdf-doc';
import { isPurchaseOrder, readPurchaseOrder } from './purchase-order-reader';

const SAME_ROW = 0.6;
const SAME_COLUMN = 2;
/** Text at or below this size is a description or a serial; the product name is larger. */
const NOTE_MAX_SIZE = 9;
/** Quantity and unit price sit in the right-hand part of the row under the product name. */
const QUANTITY_MIN_LEFT = 440;

/** A later page may carry description text that runs over, but no product table, totals or amounts. */
const TABLE_ON_LATER_PAGE =
    /^(?:ITEM & DESCRIPTION|AMOUNT|Sub Total|Total Without VAT|Total|Balance Due)$|^[^\d\s]?\s?[\d,]+\.\d{2}$/;

const unrecognised = (what: string): CorrectionRefused =>
    new CorrectionRefused(
        `This invoice layout is not recognised (${what}), so it cannot be corrected here.`,
    );

// page coordinates: some writers place every block with its own transform, so the text matrix alone says nothing
const INLINE_SERIALS = /^Serial numbers?:\s*(?=\S)/i;
/** A serial span's text without the heading an added one carries. */
export const serialText = (text: string): string =>
    text.trim().replace(INLINE_SERIALS, '');

const rightEdge = (s: Span): number => s.x + s.width;
const baseline = (s: Span): number => s.y;
const left = (s: Span): number => s.x;
const sameRow = (a: Span, b: Span): boolean =>
    Math.abs(baseline(a) - baseline(b)) <= SAME_ROW;
const blank = (s: Span): boolean => s.text.trim() === '';

/**
 * Reads an invoice into the fields a correction cares about, and where each lives on the page.
 * It understands one layout, the accounting system's invoice (a numbered row per product, one amount
 * column, "1.00 x unit price" under the name, and a serial block). Anything else is refused rather
 * than guessed at.
 */
export function readInvoice(doc: OpenPdf): ReadInvoice {
    if (isPurchaseOrder(doc)) return readPurchaseOrder(doc);
    if (
        doc.laterSpans.some((page) =>
            page.some((s) => TABLE_ON_LATER_PAGE.test(s.text.trim())),
        )
    ) {
        throw new CorrectionRefused(
            'The product table runs onto a second page, so it cannot be corrected here.',
        );
    }
    const all = spansOf(doc);
    const spans = all.filter((s) => !blank(s));
    const exact = (label: string): Span | undefined =>
        spans.find((s) => s.text.trim() === label);
    const valueOf = (label: Span): Span | undefined =>
        spans
            .filter(
                (s) =>
                    s !== label &&
                    sameRow(s, label) &&
                    left(s) >= rightEdge(label) - 1,
            )
            .sort((a, b) => rightEdge(b) - rightEdge(a))[0];
    const amountOn = (label: Span, what: string): string => {
        const value = valueOf(label);
        if (!value) throw unrecognised(`${what} has no amount`);
        return value.text.trim();
    };

    const hNumber = exact('#');
    const hItem = exact('ITEM & DESCRIPTION');
    const hAmount = exact('AMOUNT');
    if (!hNumber || !hItem || !hAmount) {
        throw unrecognised('no "ITEM & DESCRIPTION" column heading');
    }
    const headerY = baseline(hItem);
    if (!sameRow(hNumber, hItem) || !sameRow(hAmount, hItem)) {
        throw unrecognised('column headings are not on one row');
    }
    const itemX = left(hItem);

    // a sales order labels its number and date "Order#" and "Date"
    const invoiceNo = exact('Invoice#') ?? exact('Order#');
    const invoiceDate = exact('Invoice Date') ?? exact('Date');
    const dueDate = exact('Due Date');
    const subtotal = exact('Sub Total') ?? exact('Total Without VAT');
    const total = spans.find((s) => s.text.trim() === 'Total' && left(s) > 250);
    if (!invoiceNo || !invoiceDate || !subtotal || !total) {
        throw unrecognised('invoice number, date or totals are missing');
    }
    const itemsInTotal = spans.find((s) => /^Items in Total/.test(s.text));
    const bodyBottom = Math.max(
        baseline(subtotal),
        itemsInTotal ? baseline(itemsInTotal) : -Infinity,
    );

    const numbers = spans
        .filter(
            (s) =>
                /^\d+$/.test(s.text.trim()) &&
                Math.abs(left(s) - left(hNumber)) <= 4 &&
                baseline(s) < headerY - SAME_ROW &&
                baseline(s) > bodyBottom + SAME_ROW,
        )
        .sort((a, b) => baseline(b) - baseline(a));
    if (numbers.length === 0) throw unrecognised('no product rows');

    const lines: LineSpans[] = numbers.map((number, i) => {
        const y = baseline(number);
        const nextY = numbers[i + 1] ? baseline(numbers[i + 1]) : bodyBottom;
        const row = spans.filter((s) => Math.abs(baseline(s) - y) <= SAME_ROW);
        const item = row.find((s) => Math.abs(left(s) - itemX) <= SAME_COLUMN);
        const amount = row.find(
            (s) => Math.abs(rightEdge(s) - rightEdge(hAmount)) <= 6,
        );
        if (!item) throw unrecognised('a product row has no name');
        if (!amount) throw unrecognised('a product row has no amount');
        const under = spans
            .filter(
                (s) =>
                    baseline(s) < y - SAME_ROW &&
                    baseline(s) > nextY + SAME_ROW,
            )
            .sort((a, b) => baseline(b) - baseline(a) || left(a) - left(b));
        const column = under.filter(
            (s) => Math.abs(left(s) - itemX) <= SAME_COLUMN,
        );
        if (column.some((s) => s.size > NOTE_MAX_SIZE)) {
            throw unrecognised('a product name runs over several lines');
        }
        const serialLabel = column.findIndex((s) =>
            /^Serial numbers?:?$/i.test(s.text.trim()),
        );
        const divider = column.findIndex((s) => /^_+$/.test(s.text.trim()));
        // serials added by a correction sit after their heading, on one line
        const inline = column.findIndex((s) =>
            INLINE_SERIALS.test(s.text.trim()),
        );
        const noteEnd = [serialLabel, divider, inline]
            .filter((n) => n >= 0)
            .reduce((a, b) => Math.min(a, b), column.length);
        const quantity = under
            .filter((s) => left(s) >= QUANTITY_MIN_LEFT)
            .filter(
                (s, _k, arr) =>
                    Math.abs(baseline(s) - baseline(arr[0])) <= SAME_ROW,
            )
            .sort((a, b) => left(a) - left(b));
        return {
            number,
            item,
            amount,
            notes: column.slice(0, noteEnd),
            serials:
                serialLabel >= 0
                    ? column.slice(serialLabel + 1)
                    : inline >= 0
                      ? [column[inline]]
                      : [],
            quantity,
            y,
        };
    });

    const quantityOf = (line: LineSpans): { count: string; unit: string } => {
        const text = line.quantity.map((s) => s.text.trim()).join(' ');
        const m = text.match(
            /^([\d.,]+)\s*(?:[A-Za-z]+\s+)?x\s*[^\d\s]?\s*([\d.,]+)$/,
        );
        if (!m) throw unrecognised('a product row has no quantity and price');
        return { count: m[1] ?? '', unit: m[2] ?? '' };
    };

    const customerSpans = spans
        .filter(
            (s) =>
                left(s) < 200 &&
                baseline(s) > headerY + SAME_ROW &&
                s !== invoiceNo,
        )
        .sort((a, b) => baseline(b) - baseline(a));
    if (customerSpans.length === 0) throw unrecognised('no customer block');
    const customer = customerSpans.map((s) => s.text.trim()).join('\n');

    const vatLabel = spans.find(
        (s) =>
            /^(VAT|Tax)\b/i.test(s.text.trim()) &&
            left(s) > 250 &&
            baseline(s) < headerY - SAME_ROW,
    );
    const paid = spans.find((s) => s.text.trim() === 'Payment Made');
    const balance = spans.find(
        (s) => s.text.trim() === 'Balance Due' && baseline(s) < headerY,
    );

    const model: InvoiceModel = {
        invoiceNo: amountOn(invoiceNo, 'the invoice number'),
        invoiceDate: amountOn(invoiceDate, 'the invoice date'),
        dueDate: dueDate ? amountOn(dueDate, 'the due date') : '',
        customerBlock: customer,
        currency: customer.match(/\(([A-Z]{3})\)/)?.[1] ?? '',
        lines: lines.map((l) => {
            const q = quantityOf(l);
            return {
                productName: l.item.text.trim(),
                serial: l.serials.map((s) => serialText(s.text)).join('\n'),
                comment: l.notes.map((s) => s.text.trim()).join('\n'),
                quantity: q.count,
                unitPrice: q.unit,
                lineTotal: l.amount.text.trim(),
                vatRate: '',
            };
        }),
        net: amountOn(subtotal, 'the sub total'),
        vat: vatLabel ? amountOn(vatLabel, 'the VAT line') : '',
        gross: amountOn(total, 'the total'),
        paid: paid ? amountOn(paid, 'the payment made') : '',
        balanceDue: balance ? amountOn(balance, 'the balance due') : '',
    };
    return { model, layout: { lines, all, pageHeight: doc.pageHeight } };
}
