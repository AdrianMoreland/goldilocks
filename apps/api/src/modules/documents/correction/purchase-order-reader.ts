import type { InvoiceModel } from '@goldilocks/shared-types';
import type { Span } from './content';
import type { LineSpans, ReadInvoice } from './reader-types';
import { CorrectionRefused, spansOf, type OpenPdf } from './pdf-doc';

const SAME_ROW = 0.6;
/** Columns are matched on the heading's edge; the writer right-aligns numbers and left-aligns text. */
const COLUMN_TOLERANCE = 6;

const unrecognised = (what: string): CorrectionRefused =>
    new CorrectionRefused(
        `This purchase order layout is not recognised (${what}), so it cannot be corrected here.`,
    );

const rightEdge = (s: Span): number => s.x + s.width;
const sameRow = (a: Span, b: Span): boolean => Math.abs(a.y - b.y) <= SAME_ROW;
const blank = (s: Span): boolean => s.text.trim() === '';

/** The header the accounting system prints on a purchase order or purchase invoice: "Purchase Order# POR-100272". */
const HEADER = /^Purchase (?:Order|Invoice)#\s*/;
export const isPurchaseOrder = (doc: OpenPdf): boolean =>
    spansOf(doc).some((s) =>
        new RegExp(`${HEADER.source}\\S+`).test(s.text.trim()),
    );

/** A later page may repeat the header and carry signatures and terms, but not a product table. */
const TABLE_ON_LATER_PAGE =
    /^(?:Description|Total (?:[A-Z]{3} )?(?:Excl|Incl)\. VAT)$/;

/**
 * Reads a purchase order (the accounting system's layout: No., Description, Qty, Rate, VAT %, Line Amount)
 * into the same model an invoice uses. Only the product description is editable: there are no serial or
 * comment lines, so those edits find nothing to replace.
 */
export function readPurchaseOrder(
    doc: OpenPdf,
    /** Takes a line's further description lines. Without it they are refused, because the editor cannot place them. */
    onOverflow?: (line: number, rows: string[]) => void,
): ReadInvoice {
    const all = spansOf(doc);
    const spans = all.filter((s) => !blank(s));
    const exact = (label: string): Span | undefined =>
        spans.find((s) => s.text.trim() === label);
    const valueOf = (label: Span, what: string): string => {
        const value = spans
            .filter(
                (s) =>
                    s !== label &&
                    sameRow(s, label) &&
                    s.x >= rightEdge(label) - 1,
            )
            .sort((a, b) => rightEdge(b) - rightEdge(a))[0];
        if (!value) throw unrecognised(`${what} has no value`);
        return value.text.trim();
    };

    const hNo = exact('No.');
    const hDescription = exact('Description');
    const hQty = exact('Qty');
    const hRate = exact('Rate');
    // "VAT %" on a purchase order; "VAT" over "Amount" on a purchase invoice, where Amount is the one on the heading row
    const hVat =
        exact('VAT %') ??
        spans.find(
            (s) =>
                s.text.trim() === 'Amount' &&
                Math.abs(s.y - (hNo?.y ?? Infinity)) > SAME_ROW &&
                Math.abs(s.y - (hNo?.y ?? Infinity)) < 14 &&
                s.x > (hRate?.x ?? Infinity),
        );
    const hAmount = exact('Line Amount');
    if (!hNo || !hDescription || !hQty || !hRate || !hVat || !hAmount) {
        throw unrecognised('a column heading is missing');
    }
    if (![hDescription, hQty, hRate, hAmount].every((h) => sameRow(h, hNo))) {
        throw unrecognised('column headings are not on one row');
    }
    const headerY = hNo.y;
    if (
        doc.laterSpans.some((page) =>
            page.some((s) => TABLE_ON_LATER_PAGE.test(s.text.trim())),
        )
    ) {
        throw unrecognised('the product table continues on a later page');
    }

    const header = spans.find((s) =>
        new RegExp(`${HEADER.source}\\S+`).test(s.text.trim()),
    );
    const date = exact('Date:');
    const net = spans.find((s) =>
        /^Total (?:[A-Z]{3} )?Excl\. VAT$/.test(s.text.trim()),
    );
    const gross = spans.find((s) =>
        /^Total (?:[A-Z]{3} )?Incl\. VAT$/.test(s.text.trim()),
    );
    const vat = spans.find(
        (s) =>
            s.text.trim() === 'VAT' &&
            s.x > 250 &&
            !!net &&
            s.y < net.y - SAME_ROW,
    );
    const vendorLabel = exact('Vendor Address');
    if (!header || !date || !net || !gross || !vat || !vendorLabel) {
        throw unrecognised('the number, date, vendor or totals are missing');
    }

    const rows = spans
        .filter(
            (s) =>
                Math.abs(s.x - hNo.x) <= COLUMN_TOLERANCE &&
                s.y < headerY - SAME_ROW &&
                s.y > net.y + SAME_ROW,
        )
        .sort((a, b) => b.y - a.y);
    if (rows.length === 0) throw unrecognised('no product rows');

    const lines: LineSpans[] = rows.map((number, i) => {
        const nextY = rows[i + 1] ? rows[i + 1].y : net.y;
        const row = spans.filter((s) => Math.abs(s.y - number.y) <= SAME_ROW);
        const item = row.find(
            (s) => Math.abs(s.x - hDescription.x) <= COLUMN_TOLERANCE,
        );
        const rate = row.find(
            (s) =>
                Math.abs(rightEdge(s) - rightEdge(hRate)) <= COLUMN_TOLERANCE,
        );
        const vatRate = row.find(
            (s) => Math.abs(rightEdge(s) - rightEdge(hVat)) <= COLUMN_TOLERANCE,
        );
        const amount = row.find(
            (s) =>
                Math.abs(rightEdge(s) - rightEdge(hAmount)) <= COLUMN_TOLERANCE,
        );
        if (!item) throw unrecognised('a product row has no description');
        if (!rate || !vatRate || !amount) {
            throw unrecognised(
                'a product row is missing its rate, VAT or amount',
            );
        }
        const quantity = row.find(
            (s) => s.x > rightEdge(item) && rightEdge(s) < rate.x,
        );
        if (!quantity) throw unrecognised('a product row has no quantity');
        const overflow = spans
            .filter(
                (s) =>
                    s.y < number.y - SAME_ROW &&
                    s.y > nextY + SAME_ROW &&
                    Math.abs(s.x - hDescription.x) <= COLUMN_TOLERANCE,
            )
            .sort((a, b) => b.y - a.y);
        if (overflow.length > 0) {
            if (!onOverflow) {
                throw unrecognised(
                    'a product description runs over several lines',
                );
            }
            onOverflow(
                i,
                overflow.map((s) => s.text.trim()),
            );
        }
        return {
            number,
            item,
            amount,
            notes: [],
            serials: [],
            // read for the quantity, but never a place to write a comment: see the editor
            quantity: [],
            y: number.y,
            extras: { quantity, rate, vatRate },
        };
    });

    const vendor = spans
        .filter(
            (s) =>
                s.x < 200 &&
                s.y < vendorLabel.y - SAME_ROW &&
                s.y > headerY + SAME_ROW,
        )
        .sort((a, b) => b.y - a.y)
        .map((s) => s.text.trim())
        .join('\n');
    if (vendor === '') throw unrecognised('no vendor block');

    const model: InvoiceModel = {
        invoiceNo: header.text.trim().replace(HEADER, ''),
        invoiceDate: valueOf(date, 'the date'),
        dueDate: '',
        customerBlock: vendor,
        currency: net.text.trim().match(/^Total ([A-Z]{3})/)?.[1] ?? '',
        lines: lines.map((l) => ({
            productName: l.item.text.trim(),
            serial: '',
            comment: '',
            quantity: l.extras?.quantity.text.trim() ?? '',
            unitPrice: l.extras?.rate.text.trim() ?? '',
            lineTotal: l.amount.text.trim(),
            vatRate: l.extras?.vatRate.text.trim() ?? '',
        })),
        net: valueOf(net, 'the total excluding VAT'),
        vat: valueOf(vat, 'the VAT amount'),
        gross: valueOf(gross, 'the total including VAT'),
        paid: '',
        balanceDue: '',
    };
    return { model, layout: { lines, all, pageHeight: doc.pageHeight } };
}
