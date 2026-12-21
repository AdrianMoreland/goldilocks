import { PDFDocument, StandardFonts } from 'pdf-lib';

/**
 * Synthetic documents in the two layouts the accounting system produces: an invoice and a sales order.
 * Every name and number is invented.
 */
export interface ImportFixtureLine {
    name: string;
    description?: string;
    quantity: string;
    unit: string;
    amount: string;
    serials?: string[];
}

export interface ImportFixtureOptions {
    kind?: 'INVOICE' | 'SALES_ORDER' | 'QUOTE';
    customer?: string;
    documentNo?: string;
    lines?: ImportFixtureLine[];
    /** Text of the ITEM & DESCRIPTION heading, to build an unrecognised layout. */
    itemHeading?: string;
    /** A VAT row between the sub total and the total, with the printed figures. */
    vat?: { label?: string; amount: string; total: string };
}

export const IMPORT_LINES: ImportFixtureLine[] = [
    {
        name: 'Imaginary Refinery 1oz bar',
        description: '0.999/.9999 Purity - 24 Carat - Gold',
        quantity: '30.00 PCS',
        unit: '3,660.00',
        amount: '109,800.00',
    },
];

export async function buildImportFixture(
    options: ImportFixtureOptions = {},
): Promise<Buffer> {
    const kind = options.kind ?? 'SALES_ORDER';
    const lines = options.lines ?? IMPORT_LINES;
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const page = pdf.addPage([595.35, 841.95]);
    const text = (
        s: string,
        x: number,
        y: number,
        size = 10,
        right = false,
    ): void => {
        page.drawText(s, {
            x: right ? x - font.widthOfTextAtSize(s, size) : x,
            y,
            size,
            font,
        });
    };
    text(kind === 'SALES_ORDER' ? 'SALES' : kind, 37, 790, 28);
    if (kind === 'SALES_ORDER') text('ORDER', 37, 760, 28);
    text('Example Metals Limited', 566, 800, 10, true);
    const [label, sample] = {
        INVOICE: ['Invoice#', 'INV-000123'],
        SALES_ORDER: ['Order#', 'SOR-000456'],
        QUOTE: ['Quote#', 'SQT-000789'],
    }[kind] as [string, string];
    text(label, 427, 700, 10);
    text(options.documentNo ?? sample, 566, 700, 10, true);
    text('Date', 440, 685, 10);
    text('December 9, 2026', 566, 685, 10, true);
    text(
        options.customer ?? 'Imaginary Customer',
        40,
        kind === 'INVOICE' ? 672 : 700,
        12,
    );
    if (kind === 'INVOICE') text('(EUR)', 160, 672, 12);
    text('#', 66, 547, 10);
    text(options.itemHeading ?? 'ITEM & DESCRIPTION', 100, 547, 10);
    text('AMOUNT', 548, 547, 10, true);
    let y = 515;
    lines.forEach((line, i) => {
        text(String(i + 1), 67, y, 10);
        text(line.name, 100, y, 10);
        text(line.amount, 548, y, 10, true);
        y -= 13;
        if (line.description) text(line.description, 100, y, 8);
        text(`${line.quantity} x ${line.unit}`, 548, y, 8, true);
        y -= 13;
        if (line.serials?.length) {
            text('_______________________', 100, y, 8);
            y -= 13;
            text('Serial numbers:', 100, y, 8);
            for (const s of line.serials) {
                y -= 13;
                text(s, 100, y, 8);
            }
        }
        y -= 26;
    });
    text('Sub Total', 362, y, 9);
    text('0.00', 548, y, 9, true);
    let totalY = y - 20;
    if (options.vat) {
        text(options.vat.label ?? 'VAT (23%)', 362, totalY, 9);
        text(options.vat.amount, 548, totalY, 9, true);
        totalY -= 20;
    }
    text('Total', 379, totalY, 9);
    text(options.vat?.total ?? '0.00', 548, totalY, 9, true);
    text('Terms & Conditions', 40, 185, 10);
    return Buffer.from(await pdf.save({ useObjectStreams: false }));
}

/**
 * The older invoice layout: "Invoice# X" in one piece, the customer under "Bill To", and Qty, Rate and Amount
 * columns. A long rate wraps onto the next line. Every name and number is invented.
 */
export async function buildOlderInvoiceFixture(
    serials = 'XY 100001, 100002, 100003',
): Promise<Buffer> {
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const page = pdf.addPage([595.35, 841.95]);
    const text = (s: string, x: number, y: number, size = 9): void =>
        page.drawText(s, { x, y, size, font });
    text('INVOICE', 452, 755, 28);
    text('Invoice# INV-000777', 459, 737);
    text('Example Metals Limited', 46, 591);
    text('Company ID : 000000', 46, 579);
    text('Bill To', 46, 401);
    text('Imaginary Customer (EUR)', 46, 389);
    text('#', 57, 355);
    text('Item & Description', 86, 355);
    text('Qty', 405, 355);
    text('Rate', 457, 355);
    text('Amount', 519, 355);
    text('1', 58, 330);
    text('Silver - 100 oz bar', 86, 330);
    text('3.00', 401, 330);
    text('1,000.123', 435, 330);
    text('4', 471, 318);
    text('3,000.37', 513, 330);
    text('Bonded Storage - Example Vault (storage fee to', 86, 318, 8);
    text(`apply) - ${serials}`, 86, 306, 8);
    text('Sub Total', 413, 278);
    text('3,000.37', 513, 278);
    text('Total', 429, 251);
    text('3,000.37', 507, 251);
    return Buffer.from(await pdf.save({ useObjectStreams: false }));
}
