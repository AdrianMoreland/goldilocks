import fontkit from '@pdf-lib/fontkit';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
    concatTransformationMatrix,
    PDFDocument,
    popGraphicsState,
    pushGraphicsState,
    rgb,
} from 'pdf-lib';

/**
 * A synthetic invoice in the layout of the accounting system's PDF: a numbered row per product, one
 * amount column, "1.00 x unit price" on the row under the name, then a divider and a serial block.
 * Every name, number and serial is invented. The font is a composite (Type0, Identity-H) subset,
 * so only the letters used on the page exist in it, which is what makes the fallback font testable.
 */
export const PAGE = { w: 595.42, h: 841.69 };

export interface FixtureLine {
    name: string;
    /** Description lines under the name. */
    notes?: string[];
    serials?: string[];
    quantity?: string;
    unit?: string;
    amount?: string;
}

export interface FixtureOptions {
    lines?: FixtureLine[];
    /** The text of the "ITEM & DESCRIPTION" heading, to build an unrecognised layout. */
    itemHeading?: string;
    /** Extra text drawn on the page, to put a letter into the invoice font. */
    extra?: string;
    /** A VAT row between the sub total and the total. */
    vat?: string;
    /** A sales order: "Order#" and "Date" labels and a SOR number. */
    salesOrder?: boolean;
    /** The label of the net total; the newer layout prints "Total Without VAT". */
    netLabel?: string;
    /** Text lines of a second page, as when a description runs over. */
    overflow?: string[];
    /** Every piece of text sits under its own transform, as some of the system's generators write it. */
    placed?: boolean;
}

const LEFT = 39.6;
const ITEM_X = 100.5;
const NUMBER_X = 66.5;
const AMOUNT_RIGHT = 547.9;
const LABEL_RIGHT = 566;
const ROW = 13.2;

export const DEFAULT_LINES: FixtureLine[] = [
    {
        name: 'Silver Bar 100 oz',
        notes: ['Stored in the vault (annual fee applies)'],
        serials: ['AB-000101'],
        quantity: '1.00',
        unit: '7,500.00',
        amount: '€7,500.00',
    },
    {
        name: 'Gold Bar 50 g',
        notes: [],
        serials: ['AB-000102', 'AB-000103'],
        quantity: '2.00',
        unit: '1,490.00',
        amount: '€2,980.00',
    },
];

export async function buildInvoiceFixture(
    options: FixtureOptions = {},
): Promise<Buffer> {
    const lines = options.lines ?? DEFAULT_LINES;
    const pdf = await PDFDocument.create();
    pdf.registerFontkit(fontkit);
    const font = await pdf.embedFont(
        readFileSync(join(__dirname, '..', 'shell', 'assets', 'selawk.ttf')),
        { subset: true },
    );
    const page = pdf.addPage([PAGE.w, PAGE.h]);
    // one font resource for the whole page, as an invoice from the accounting system has
    page.setFont(font);
    /** Draws at a point, or (placed) at the origin of a transform that moves there. */
    function put(value: string, at: Parameters<typeof page.drawText>[1] & {}) {
        if (!options.placed) return page.drawText(value, at);
        const { x = 0, y = 0 } = at;
        page.pushOperators(
            pushGraphicsState(),
            concatTransformationMatrix(1, 0, 0, 1, x, y),
        );
        page.drawText(value, { ...at, x: 0, y: 0 });
        page.pushOperators(popGraphicsState());
    }
    const text = (
        value: string,
        x: number,
        y: number,
        size: number,
        align: 'left' | 'right' = 'left',
    ): void => {
        const at =
            align === 'left' ? x : x - font.widthOfTextAtSize(value, size);
        put(value, { x: at, y, size, color: rgb(0.1, 0.1, 0.1) });
    };

    text(options.salesOrder ? 'SALES ORDER' : 'INVOICE', 245.1, 773, 30);
    text('Example Metals Ltd', 566, 810.9, 9, 'right');
    text('BALANCE DUE', 447.8, 713.1, 12);
    text('€0.00', 530.6, 713.1, 12);
    text('Imaginary Customer Co (EUR)', 40.4, 672.6, 15);
    put(options.salesOrder ? 'Order#' : 'Invoice#', {
        x: 427.5,
        y: 675.9,
        size: 10,
    });
    text(
        options.salesOrder ? 'SOR-000456' : 'INV-000123',
        LABEL_RIGHT,
        675.9,
        10,
        'right',
    );
    put(options.salesOrder ? 'Date' : 'Invoice Date', {
        x: 409.4,
        y: 658.1,
        size: 10,
    });
    text('10 Dec 2026', LABEL_RIGHT, 658.1, 10, 'right');
    put('Terms', { x: 437.6, y: 622.6, size: 10 });
    text('Paid via EFT', LABEL_RIGHT, 622.6, 10, 'right');
    put('Due Date', { x: 423.2, y: 604.9, size: 10 });
    text('10 Dec 2026', LABEL_RIGHT, 604.9, 10, 'right');

    put('#', { x: NUMBER_X, y: 547.4, size: 11 });
    put(options.itemHeading ?? 'ITEM & DESCRIPTION', {
        x: ITEM_X,
        y: 547.4,
        size: 11,
    });
    text('AMOUNT', AMOUNT_RIGHT, 547.4, 11, 'right');

    let y = 514.4;
    let total = 0;
    lines.forEach((line, i) => {
        text(String(i + 1), 67.2, y, 10);
        text(line.name, ITEM_X, y, 10);
        text(line.amount ?? '€0.00', AMOUNT_RIGHT, y, 10, 'right');
        total += Number((line.amount ?? '').replace(/[^\d.]/g, '')) || 0;
        const sub = y - ROW;
        (line.notes ?? []).forEach((note, k) =>
            text(note, ITEM_X, sub - k * ROW, 8),
        );
        text(`${line.quantity ?? '1.00'} `, 483.4, sub, 8);
        text('  x  ', 501.3, sub, 8);
        text(line.unit ?? '0.00', 516.4, sub, 8);
        let row = sub - Math.max(1, (line.notes ?? []).length) * ROW;
        if ((line.serials ?? []).length > 0) {
            text('_______________________', ITEM_X, row, 8);
            row -= ROW;
            text('Serial numbers: ', ITEM_X, row, 8);
            for (const serial of line.serials ?? []) {
                row -= ROW;
                text(serial, ITEM_X, row, 8);
            }
        }
        y = row - 26;
    });
    const money = total.toLocaleString('en-IE', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
    text('Items in Total', 58.4, y, 9);
    text(options.netLabel ?? 'Sub Total', 362.4, y, 9);
    text(money, 547.8, y, 9, 'right');
    let rowY = y - 19.6;
    if (options.vat) {
        text('VAT (23%)', 362.4, rowY, 9);
        text(options.vat, 547.8, rowY, 9, 'right');
        rowY -= 19.6;
    }
    text('Total', 378.8, rowY, 9);
    text(`€${money}`, 547.8, rowY, 9, 'right');
    text('Payment Made', 338.5, rowY - 19.6, 9);
    text(`(-) ${money}`, 547.8, rowY - 19.6, 9, 'right');
    text('Balance Due', 331.7, rowY - 45.5, 12);
    text('€0.00', 547.8, rowY - 45.5, 12, 'right');
    text('Thank you for your payment.', LEFT, 322.2, 10);
    text('Terms & Conditions', LEFT, 184.5, 10);
    if (options.extra) text(options.extra, LEFT, 100, 9);
    if (options.overflow) {
        const next = pdf.addPage([PAGE.w, PAGE.h]);
        next.setFont(font);
        options.overflow.forEach((line, k) =>
            next.drawText(line, { x: ITEM_X, y: 780 - k * ROW, size: 8 }),
        );
    }
    pdf.setTitle('Synthetic invoice fixture');
    return Buffer.from(await pdf.save({ useObjectStreams: false }));
}
