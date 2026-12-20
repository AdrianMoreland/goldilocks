import {
    classifyCorrection,
    type CorrectionEdit,
    type InvoiceModel,
} from '@goldilocks/shared-types';
import fontkit from '@pdf-lib/fontkit';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PDFName, type PDFFont } from 'pdf-lib';
import {
    encodeLiteral,
    fmt,
    toByte,
    type FontProgram,
    type Span,
} from './content';
import { readInvoice } from './invoice-reader';
import { CorrectionRefused, openPdf, savePdf, type OpenPdf } from './pdf-doc';

const SELAWIK = join(__dirname, '..', 'shell', 'assets', 'selawk.ttf');
const FALLBACK_KEY = 'FSel';
const COMMENT = { size: 8, grey: 0.45, pad: 1.5 };

interface Fallback {
    font: PDFFont;
    program: FontProgram;
}

/** Does the font draw this character? A subset font keeps empty glyphs, so the outline is checked too. */
function supports(font: FontProgram, cp: number): boolean {
    if (!font.hasGlyphForCodePoint(cp)) return false;
    if (cp === 0x20 || cp === 0xa0) return true;
    const g = font.glyphForCodePoint(cp);
    return g.id !== 0 && g.advanceWidth > 0 && g.path.commands.length > 0;
}

const missing = (font: FontProgram, text: string): string[] => [
    ...new Set(
        [...text].filter((c) => !supports(font, c.codePointAt(0) as number)),
    ),
];

async function fallbackFor(
    doc: OpenPdf,
    cache: { value?: Fallback },
): Promise<Fallback> {
    if (cache.value) return cache.value;
    const bytes = readFileSync(SELAWIK);
    const font = await doc.pdf.embedFont(bytes, { subset: true });
    doc.page.node
        .normalizedEntries()
        .Font.set(PDFName.of(FALLBACK_KEY), font.ref);
    cache.value = {
        font,
        program: fontkit.create(bytes) as unknown as FontProgram,
    };
    return cache.value;
}

interface Drawn {
    width: number;
    tj: string;
    pre: string;
    post: string;
    usesFallback: boolean;
}

/** Draws in the invoice's own font when it has every glyph, else in the open fallback, else refuses. */
async function draw(
    doc: OpenPdf,
    cache: { value?: Fallback },
    span: Span,
    size: number,
    text: string,
): Promise<Drawn> {
    const original = doc.fonts[span.fontRes];
    if (!original?.program || span.hasHex) {
        throw new CorrectionRefused(
            'This text cannot be edited in place because of how its font is stored.',
        );
    }
    if (missing(original.program, text).length === 0) {
        let width = 0;
        for (const ch of text) {
            width += (original.width(toByte(ch) ?? 0) * size) / 1000;
        }
        return {
            width,
            tj: `[${encodeLiteral(text)}] TJ`,
            pre: '',
            post: '',
            usesFallback: false,
        };
    }
    const fb = await fallbackFor(doc, cache);
    const lacking = missing(fb.program, text);
    if (lacking.length > 0) {
        throw new CorrectionRefused(
            `The character ${lacking.join(' ')} cannot be drawn in this invoice's font or the fallback font.`,
        );
    }
    return {
        width: fb.font.widthOfTextAtSize(text, size),
        tj: `[${fb.font.encodeText(text).toString()}] TJ`,
        pre: `/${FALLBACK_KEY} ${size} Tf `,
        post: ` /${span.fontRes} ${span.size} Tf`,
        usesFallback: true,
    };
}

/** Replaces the text of one left-aligned span, keeping its position, size and colour. */
async function replaceText(
    doc: OpenPdf,
    cache: { value?: Fallback },
    span: Span,
    newText: string,
): Promise<void> {
    const drawn = await draw(doc, cache, span, span.size, newText);
    const content =
        doc.content.slice(0, span.tjStart) +
        drawn.pre +
        drawn.tj +
        drawn.post +
        doc.content.slice(span.tjEnd);
    doc.content = content;
}

async function addComment(
    doc: OpenPdf,
    cache: { value?: Fallback },
    row: { item: Span; y: number },
    all: Span[],
    text: string,
): Promise<void> {
    const y = row.y;
    const below = all
        .filter((s) => s.tm[5] > y + 0.5)
        .sort((a, b) => a.tm[5] - b.tm[5])[0];
    const top = y + row.item.size * 0.25;
    const bottom = below ? below.tm[5] - below.size * 0.8 : Infinity;
    const need = COMMENT.size + COMMENT.pad * 2;
    if (bottom - top < need) {
        throw new CorrectionRefused(
            'There is no room under this line for a comment.',
        );
    }
    const drawn = await draw(doc, cache, row.item, COMMENT.size, text);
    const fontOp = drawn.usesFallback
        ? `/${FALLBACK_KEY} ${COMMENT.size} Tf`
        : `/${row.item.fontRes} ${COMMENT.size} Tf`;
    const base = top + COMMENT.pad + COMMENT.size * 0.8;
    doc.content += `q 1 0 0 -1 0 ${fmt(doc.pageHeight)} cm\nBT ${fontOp} 1 0 0 -1 ${fmt(row.item.tm[4])} ${fmt(base)} Tm ${COMMENT.grey} g ${drawn.tj} ET Q\n`;
}

export interface CorrectionResult {
    bytes: Buffer;
    before: InvoiceModel;
    after: InvoiceModel;
}

/**
 * Applies text edits to an issued invoice. Each edit is checked against what is on the page now, and
 * the finished file is read back and compared with the original: if anything but wording changed,
 * nothing is returned.
 */
export async function applyEdits(
    bytes: Uint8Array,
    edits: CorrectionEdit[],
): Promise<CorrectionResult> {
    const doc = await openPdf(bytes);
    const { model: before } = readInvoice(doc);
    const cache: { value?: Fallback } = {};
    for (const edit of edits) {
        const { layout } = readInvoice(doc);
        const line = layout.lines[edit.lineIndex];
        if (!line) {
            throw new CorrectionRefused(
                `Line ${edit.lineIndex + 1} does not exist on this invoice.`,
            );
        }
        if (edit.kind === 'ADD_LINE_COMMENT') {
            if (line.comment) {
                throw new CorrectionRefused(
                    `Line ${edit.lineIndex + 1} already has a comment. Replace it instead.`,
                );
            }
            await addComment(doc, cache, line, layout.all, edit.text);
            continue;
        }
        const target =
            edit.role === 'PRODUCT_NAME'
                ? line.item
                : edit.role === 'SERIAL'
                  ? line.serial
                  : line.comment;
        if (!target) {
            throw new CorrectionRefused(
                `Line ${edit.lineIndex + 1} has no such text to replace.`,
            );
        }
        if (target.text !== edit.oldText) {
            throw new CorrectionRefused(
                `Line ${edit.lineIndex + 1} has changed since it was read. Reload the invoice and try again.`,
            );
        }
        await replaceText(doc, cache, target, edit.newText);
    }
    const out = await savePdf(doc);
    const { model: after } = readInvoice(await openPdf(out));
    const verdict = classifyCorrection(before, after);
    if (!verdict.allowed) throw new CorrectionRefused(verdict.reason);
    return { bytes: out, before, after };
}
