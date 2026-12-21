import type { InvoiceModel } from '@goldilocks/shared-types';
import type { Span } from './content';
import { CorrectionRefused, spansOf, type OpenPdf } from './pdf-doc';

export interface LineSpans {
    item: Span;
    serial: Span | null;
    comment: Span | null;
    /** Baseline of the product row. */
    y: number;
}

export interface InvoiceLayout {
    lines: LineSpans[];
    /** Every span on the page, for measuring free space. */
    all: Span[];
    pageHeight: number;
}

export interface ReadInvoice {
    model: InvoiceModel;
    layout: InvoiceLayout;
}

const SAME_ROW = 0.6;
const SAME_COLUMN = 2;
const COMMENT_MAX_SIZE = 8.5;

const unrecognised = (what: string): CorrectionRefused =>
    new CorrectionRefused(
        `This invoice layout is not recognised (${what}), so it cannot be corrected here.`,
    );

const rightEdge = (s: Span): number => s.tm[4] + s.width;
const baseline = (s: Span): number => s.tm[5];
const left = (s: Span): number => s.tm[4];

/**
 * Reads an invoice into the fields a correction cares about, and where each lives on the page.
 * It only understands the layout it was built for; anything else is refused rather than guessed at.
 */
export function readInvoice(doc: OpenPdf): ReadInvoice {
    const all = spansOf(doc);
    const text = (
        re: RegExp,
    ): { span: Span; match: RegExpMatchArray } | null => {
        for (const span of all) {
            const match = span.text.match(re);
            if (match) return { span, match };
        }
        return null;
    };
    const header = (label: string): Span => {
        const span = all.find((s) => s.text === label && s.size <= 9.5);
        if (!span) throw unrecognised(`no "${label}" column heading`);
        return span;
    };
    const hItem = header('Item');
    const hSerial = header('Serial');
    const hCount = header('Count');
    const hUnit = header('Unit price');
    const hTotal = header('Total');
    const headerY = baseline(hItem);
    for (const h of [hSerial, hCount, hUnit, hTotal]) {
        if (Math.abs(baseline(h) - headerY) > SAME_ROW) {
            throw unrecognised('column headings are not on one row');
        }
    }
    const itemX = left(hItem);
    const serialX = left(hSerial);

    const invoiceNo = text(/^Invoice no\. (.+)$/);
    const invoiceDate = text(/^Date: (.+)$/);
    const subtotal = all.find((s) => s.text === 'Subtotal');
    const vat = text(/^VAT ([\d.]+)%$/);
    const due = all.find((s) => s.text === 'Total due');
    if (!invoiceNo || !invoiceDate || !subtotal || !vat || !due) {
        throw unrecognised('invoice number, date or totals are missing');
    }
    const dueDate = text(/^Due: (.+)$/);
    const currency = text(/^Currency: ([A-Z]{3})$/);

    const amountOn = (label: Span): string => {
        const onRow = all
            .filter(
                (s) =>
                    s !== label &&
                    Math.abs(baseline(s) - baseline(label)) <= SAME_ROW &&
                    left(s) > rightEdge(label) - 1,
            )
            .sort((a, b) => rightEdge(b) - rightEdge(a));
        const amount = onRow[0];
        if (!amount) throw unrecognised('a total has no amount');
        return amount.text;
    };

    const totalsY = baseline(subtotal);
    const inBody = (s: Span): boolean =>
        baseline(s) > headerY + SAME_ROW && baseline(s) < totalsY - SAME_ROW;
    const items = all
        .filter(
            (s) =>
                inBody(s) &&
                Math.abs(left(s) - itemX) <= SAME_COLUMN &&
                s.size > COMMENT_MAX_SIZE,
        )
        .sort((a, b) => baseline(a) - baseline(b));
    if (items.length === 0) throw unrecognised('no product rows');

    const column = (row: number, header: Span): string => {
        const cell = all.find(
            (s) =>
                Math.abs(baseline(s) - row) <= SAME_ROW &&
                Math.abs(rightEdge(s) - rightEdge(header)) <= 6,
        );
        if (!cell) throw unrecognised('a product row is missing a column');
        return cell.text;
    };
    const vatRate = vat.match[1] ?? '';

    const lines: LineSpans[] = items.map((item, i) => {
        const y = baseline(item);
        const nextY = items[i + 1] ? baseline(items[i + 1]) : totalsY;
        const serial =
            all.find(
                (s) =>
                    Math.abs(baseline(s) - y) <= SAME_ROW &&
                    Math.abs(left(s) - serialX) <= SAME_COLUMN,
            ) ?? null;
        const comment =
            all.find(
                (s) =>
                    s.size <= COMMENT_MAX_SIZE &&
                    Math.abs(left(s) - itemX) <= SAME_COLUMN &&
                    baseline(s) > y + SAME_ROW &&
                    baseline(s) < nextY - SAME_ROW,
            ) ?? null;
        return { item, serial, comment, y };
    });

    const firstRowY = baseline(items[0]);
    const customer = all
        .filter(
            (s) =>
                Math.abs(left(s) - itemX) <= SAME_COLUMN &&
                baseline(s) > baseline(invoiceNo.span) + SAME_ROW &&
                baseline(s) < headerY - SAME_ROW &&
                baseline(s) < firstRowY,
        )
        .sort((a, b) => baseline(a) - baseline(b))
        .map((s) => s.text)
        .join('\n');
    if (customer === '') throw unrecognised('no customer block');

    const model: InvoiceModel = {
        invoiceNo: invoiceNo.match[1] ?? '',
        invoiceDate: invoiceDate.match[1] ?? '',
        dueDate: dueDate?.match[1] ?? '',
        customerBlock: customer,
        currency: currency?.match[1] ?? '',
        lines: lines.map((l) => ({
            productName: l.item.text,
            serial: l.serial?.text ?? '',
            comment: l.comment?.text ?? '',
            quantity: column(l.y, hCount),
            unitPrice: column(l.y, hUnit),
            lineTotal: column(l.y, hTotal),
            vatRate,
        })),
        net: amountOn(subtotal),
        vat: amountOn(vat.span),
        gross: amountOn(due),
    };
    return { model, layout: { lines, all, pageHeight: doc.pageHeight } };
}
