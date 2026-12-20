import fontkit from '@pdf-lib/fontkit';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PDFDocument, PDFName } from 'pdf-lib';
import { encodeLiteral, fmt, type FontProgram } from '../correction/content';

/**
 * A synthetic invoice. Every name, number and serial is invented. It has the structure that matters:
 * a simple TrueType font that is a subset (so some letters are missing), text in kerned TJ arrays,
 * a flipped coordinate system, and left and right aligned columns.
 */
export const PAGE = { w: 595.28, h: 841.89 };
const LEFT = 56.7;
const RIGHT = 538.6;
const FONT_NAME = 'QKXMPT+Selawik';
/** Letters the fixture font lacks, so a test can force the fallback font. */
export const MISSING_LETTERS = 'FJKLQXZjqwz';

type Align = 'left' | 'right';
type Row = [
    id: string,
    text: string,
    align: Align,
    anchor: number,
    y: number,
    size: number,
];

const ROWS: [number, string, string, string, string, string][] = [
    [235, 'Silver Bar 100g', 'AB000101', '1', '1,250.00', '1,250.00'],
    [265, 'Gold Bar 50g', 'AB000102', '1', '2,980.00', '2,980.00'],
    [295, 'Platinum Bar 20g', 'AB000103', '1', '960.00', '960.00'],
    // 13 pt under the row above: too tight for a comment under row 3
    [308, 'Palladium Bar 10g', 'AB000104', '1', '410.00', '410.00'],
];

function spans(): Row[] {
    const out: Row[] = [
        ['title', 'INVOICE COPY', 'left', 240, 62, 16],
        ['invoice-no', 'Invoice no. SPN-000123', 'left', LEFT, 118, 10],
        ['customer', 'Imaginary Customer Co', 'left', LEFT, 134, 10],
        ['date', 'Date: 10 Dec 2026', 'right', RIGHT, 118, 10],
        ['due', 'Due: 10 Mar 2027', 'right', RIGHT, 134, 10],
        ['currency', 'Currency: EUR', 'right', RIGHT, 150, 10],
        ['h-item', 'Item', 'left', LEFT, 200, 9],
        ['h-serial', 'Serial', 'left', 250, 200, 9],
        ['h-count', 'Count', 'right', 400, 200, 9],
        ['h-unit', 'Unit price', 'right', 470, 200, 9],
        ['h-total', 'Total', 'right', RIGHT, 200, 9],
    ];
    ROWS.forEach(([y, item, serial, count, unit, total], i) => {
        const n = i + 1;
        out.push(
            [`r${n}-item`, item, 'left', LEFT, y, 10],
            [`r${n}-serial`, serial, 'left', 250, y, 10],
            [`r${n}-count`, count, 'right', 400, y, 10],
            [`r${n}-unit`, unit, 'right', 470, y, 10],
            [`r${n}-total`, total, 'right', RIGHT, y, 10],
        );
    });
    out.push(
        ['l-net', 'Subtotal', 'right', 470, 345, 10],
        ['net', '5,600.00', 'right', RIGHT, 345, 10],
        ['l-vat', 'VAT 0%', 'right', 470, 360, 10],
        ['vat', '0.00', 'right', RIGHT, 360, 10],
        ['l-gross', 'Total due', 'right', 470, 375, 10],
        ['gross', '5,600.00', 'right', RIGHT, 375, 10],
    );
    return out;
}

/** A deterministic stand-in for pair kerning, which the open font does not carry. */
function kern(a: string, b: string | undefined): number {
    if (!b) return 0;
    if (/[A-Z]/.test(a) && /[a-z]/.test(b)) {
        return 8 + ((a.charCodeAt(0) + b.charCodeAt(0)) % 25);
    }
    if ('.,'.includes(a) && b === ' ') return 15;
    return 0;
}

export function buildInvoiceFixture(
    override: Record<string, string> = {},
): Promise<Buffer> {
    return build(override);
}

async function build(override: Record<string, string>): Promise<Buffer> {
    const subset = readFileSync(join(__dirname, 'invoice-fixture-subset.ttf'));
    const program = fontkit.create(subset) as unknown as FontProgram & {
        unitsPerEm: number;
        bbox: { minX: number; minY: number; maxX: number; maxY: number };
        ascent: number;
        descent: number;
    };
    const upm = program.unitsPerEm;
    const widths: number[] = [];
    for (let c = 32; c <= 255; c += 1) {
        widths.push(
            program.hasGlyphForCodePoint(c)
                ? Math.round(
                      (program.glyphForCodePoint(c).advanceWidth * 1000) / upm,
                  )
                : 0,
        );
    }
    const pdf = await PDFDocument.create();
    const ctx = pdf.context;
    const fontFile = ctx.flateStream(subset, { Length1: subset.length });
    const descriptor = ctx.obj({
        Type: 'FontDescriptor',
        FontName: FONT_NAME,
        Flags: 32,
        FontBBox: [-200, -250, 1200, 950],
        ItalicAngle: 0,
        Ascent: Math.round((program.ascent * 1000) / upm),
        Descent: Math.round((program.descent * 1000) / upm),
        CapHeight: 700,
        StemV: 80,
        FontFile2: ctx.register(fontFile),
    });
    const fontRef = ctx.register(
        ctx.obj({
            Type: 'Font',
            Subtype: 'TrueType',
            BaseFont: FONT_NAME,
            FirstChar: 32,
            LastChar: 255,
            Widths: widths,
            Encoding: 'WinAnsiEncoding',
            FontDescriptor: ctx.register(descriptor),
        }),
    );
    const page = pdf.addPage([PAGE.w, PAGE.h]);
    page.node.normalizedEntries().Font.set(PDFName.of('F1'), fontRef);

    let ops = `q 1 0 0 -1 0 ${PAGE.h} cm\n0.6 w 56.7 205 m 538.6 205 l S\n`;
    for (const [id, defaultText, align, anchor, y, size] of spans()) {
        const text = override[id] ?? defaultText;
        let arr = '[';
        let run = '';
        let width = 0;
        [...text].forEach((ch, i) => {
            const w = widths[ch.charCodeAt(0) - 32] ?? 0;
            const k = kern(ch, text[i + 1]);
            run += ch;
            width += (w * size) / 1000;
            if (k !== 0 && i < text.length - 1) {
                arr += encodeLiteral(run) + String(k);
                run = '';
                width -= (k * size) / 1000;
            }
        });
        arr += `${encodeLiteral(run)}]`;
        const x = align === 'left' ? anchor : anchor - width;
        ops += `BT /F1 ${size} Tf 1 0 0 -1 ${fmt(x)} ${y} Tm 0 g ${arr} TJ ET\n`;
    }
    ops += 'Q\n';
    page.node.set(
        PDFName.of('Contents'),
        ctx.register(ctx.flateStream(Buffer.from(ops, 'latin1'))),
    );
    pdf.setTitle('Synthetic invoice fixture');
    return Buffer.from(await pdf.save({ useObjectStreams: false }));
}
