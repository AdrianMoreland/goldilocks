import fontkit from '@pdf-lib/fontkit';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PDFDocument, PDFName } from 'pdf-lib';

/**
 * A synthetic purchase order in the layout of the accounting system's PDF: every block is drawn inside its
 * own `q ... cm` group under a page-wide flip, in a plain (single-byte, WinAnsi) TrueType font. Every name and
 * number is invented. The font's /Widths list only the letters used on the page, which is what makes the
 * fallback font testable, as the subset font of a real file does.
 */
export interface PurchaseOrderOptions {
    description?: string;
    /** VAT percentage of the line, the VAT total and the total including VAT. */
    vat?: { rate: string; amount: string; gross: string };
    /** A second line under the description, to build an unrecognised layout. */
    overflow?: string;
    /** Extra text drawn on the page, to put a letter into the font. */
    extra?: string;
    rate?: string;
    amount?: string;
    /** `invoice` is the accounting system's purchase invoice: no currency in the totals, "VAT" over "Amount". */
    variant?: 'order' | 'invoice';
    /** A second page: signatures and terms (fine), or a repeat of the product table (refused). */
    secondPage?: 'signatures' | 'table';
}

const SELAWIK = join(__dirname, '..', 'shell', 'assets', 'selawk.ttf');
const PAGE_H = 841.95;

export async function buildPurchaseOrderFixture(
    o: PurchaseOrderOptions = {},
): Promise<Uint8Array> {
    const description = o.description ?? 'Gold Sovereign (Mixed Years)';
    const rate = o.rate ?? '766.00';
    const amount = o.amount ?? '766.00';
    const bytes = readFileSync(SELAWIK);
    const program = fontkit.create(bytes) as unknown as {
        unitsPerEm: number;
        glyphForCodePoint(cp: number): { advanceWidth: number };
    };
    const strings: string[] = [];
    const widthOf = (text: string, size: number): number =>
        [...text].reduce(
            (w, ch) =>
                w +
                (program.glyphForCodePoint(ch.codePointAt(0) as number)
                    .advanceWidth *
                    size) /
                    program.unitsPerEm,
            0,
        );

    let body = `1 0 0 -1 0 ${PAGE_H} cm\n`;
    const put = (text: string, x: number, top: number, size = 10): void => {
        strings.push(text);
        body += `q 1 0 0 1 0 ${top} cm BT /F1 ${size} Tf 1 0 0 -1 ${x} 10.47 Tm [(${text.replace(/[()\\]/g, '\\$&')})] TJ ET Q\n`;
    };
    const putRight = (text: string, right: number, top: number, size = 10) =>
        put(text, right - widthOf(text, size), top, size);

    const invoice = o.variant === 'invoice';
    put(invoice ? 'Purchase Invoice' : 'Purchase Order', 425.8, 20, 18);
    put(
        invoice
            ? 'Purchase Invoice# PPIN-000124'
            : 'Purchase Order# POR-000123',
        403.3,
        50,
        11,
    );
    put('Date: ', 395.5, 120, 11);
    put('December 10, 2026', 451.2, 120, 11);
    put('Vendor Address', 28.4, 200, 11);
    put('Imaginary Seller', 28.4, 214, 11);
    put('1 Example Street', 28.4, 228, 11);
    put('No.', 33.8, 320, 9);
    put('Description', 88.5, 320, 9);
    put('Qty', 292.9, 320, 9);
    putRight('Rate', 380.9, 320, 9);
    if (invoice) {
        putRight('VAT ', 441.1, 312, 9);
        putRight('Amount', 441.1, 322, 9);
    } else putRight('VAT %', 441.1, 320, 9);
    putRight('Line Amount', 531.7, 320, 9);
    put('2702', 33.8, 347);
    put(description, 88.5, 347);
    if (o.overflow) put(o.overflow, 88.5, 360);
    put('1', 267.6, 347);
    putRight(rate, 380.9, 347);
    putRight(o.vat?.rate ?? '0', 441.1, 347);
    putRight(amount, 531.7, 347);
    put(invoice ? 'Total Excl. VAT' : 'Total EUR Excl. VAT', 352.4, 395, 11);
    putRight(amount, 531.7, 395, 11);
    put('VAT ', 423.2, 420, 11);
    putRight(o.vat?.amount ?? '0.00', 531.7, 420, 11);
    put(invoice ? 'Total Incl. VAT' : 'Total EUR Incl. VAT', 354, 460, 11);
    putRight(o.vat?.gross ?? amount, 531.7, 460, 11);
    if (o.extra) put(o.extra, 28.4, 520, 9);
    const page1 = body;
    let page2 = '';
    if (o.secondPage) {
        body = `1 0 0 -1 0 ${PAGE_H} cm\n`;
        put('Purchase Invoice# PPIN-000124', 403.3, 50, 11);
        if (o.secondPage === 'table') put('Description', 88.5, 320, 9);
        else put('Staff Signature:', 28.4, 120, 9);
        page2 = body;
        body = page1;
    }

    const used = new Set([...strings.join('')].map((c) => c.charCodeAt(0)));
    used.add(32);
    const widths: number[] = [];
    for (let code = 32; code <= 255; code += 1) {
        widths.push(
            used.has(code)
                ? Math.round(
                      (program.glyphForCodePoint(code).advanceWidth * 1000) /
                          program.unitsPerEm,
                  )
                : 0,
        );
    }

    const pdf = await PDFDocument.create();
    const page = pdf.addPage([595.28, PAGE_H]);
    const { context } = pdf;
    const file = context.register(
        context.flateStream(bytes, { Length1: bytes.length }),
    );
    const descriptor = context.register(
        context.obj({
            Type: 'FontDescriptor',
            FontName: 'ABCDEF+Selawik',
            Flags: 32,
            FontBBox: [0, -200, 1000, 900],
            ItalicAngle: 0,
            Ascent: 900,
            Descent: -200,
            CapHeight: 700,
            StemV: 80,
            FontFile2: file,
        }),
    );
    const font = context.register(
        context.obj({
            Type: 'Font',
            Subtype: 'TrueType',
            BaseFont: 'ABCDEF+Selawik',
            Encoding: 'WinAnsiEncoding',
            FirstChar: 32,
            LastChar: 255,
            Widths: widths,
            FontDescriptor: descriptor,
        }),
    );
    page.node.normalizedEntries().Font.set(PDFName.of('F1'), font);
    page.node.set(
        PDFName.of('Contents'),
        context.register(context.flateStream(Buffer.from(body, 'latin1'))),
    );
    if (o.secondPage) {
        const second = pdf.addPage([595.28, PAGE_H]);
        second.node.normalizedEntries().Font.set(PDFName.of('F1'), font);
        second.node.set(
            PDFName.of('Contents'),
            context.register(context.flateStream(Buffer.from(page2, 'latin1'))),
        );
    }
    return pdf.save({ useObjectStreams: false });
}
