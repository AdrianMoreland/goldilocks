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
import { readInvoice, serialText, type LineSpans } from './invoice-reader';
import {
    CorrectionRefused,
    openPdf,
    savePdf,
    spansOf,
    type OpenPdf,
} from './pdf-doc';

const SELAWIK = join(__dirname, '..', 'shell', 'assets', 'selawk.ttf');
const FALLBACK_KEY = 'FSel';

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
    /** Resource name of the font the text is drawn in. */
    fontRes: string;
    usesFallback: boolean;
}

const hexOf = (codes: number[]): string =>
    `<${codes.map((c) => c.toString(16).padStart(4, '0')).join('')}>`;

/** Draws in the invoice's own font when it has every glyph, else in the open fallback, else refuses. */
async function draw(
    doc: OpenPdf,
    cache: { value?: Fallback },
    fontRes: string,
    size: number,
    text: string,
): Promise<Drawn> {
    const original = doc.fonts[fontRes];
    if (original && !original.composite) {
        // a plain (single-byte) font: the new text must be drawable with glyphs the font file kept
        const fits = [...text].every((ch) => {
            const b = toByte(ch);
            return (
                b !== null &&
                original.program !== null &&
                supports(original.program, ch.codePointAt(0) as number) &&
                (ch === ' ' || original.width(b) > 0)
            );
        });
        if (fits) {
            return {
                width: [...text].reduce(
                    (w, ch) =>
                        w +
                        (original.width(toByte(ch) as number) * size) / 1000,
                    0,
                ),
                tj: `[${encodeLiteral(text)}] TJ`,
                fontRes,
                usesFallback: false,
            };
        }
        return drawInFallback(doc, cache, fontRes, size, text);
    }
    if (!original?.composite || !original.codeOf) {
        throw new CorrectionRefused(
            'This text cannot be edited in place because of how its font is stored.',
        );
    }
    const codes: number[] = [];
    for (const ch of text) {
        const code = original.codeOf.get(ch);
        if (code === undefined) break;
        codes.push(code);
    }
    if (codes.length === [...text].length) {
        return {
            width: codes.reduce(
                (w, c) => w + (original.width(c) * size) / 1000,
                0,
            ),
            tj: `[${hexOf(codes)}] TJ`,
            fontRes,
            usesFallback: false,
        };
    }
    return drawInFallback(doc, cache, fontRes, size, text);
}

/** Draws text in the open fallback font, for text the document's own font cannot draw. */
async function drawInFallback(
    doc: OpenPdf,
    cache: { value?: Fallback },
    fontRes: string,
    size: number,
    text: string,
): Promise<Drawn> {
    if (fontRes === FALLBACK_KEY) {
        throw new CorrectionRefused(
            'Text that was already corrected with the fallback font cannot be changed again here.',
        );
    }
    const fb = await fallbackFor(doc, cache);
    const lacking = missing(fb.program, text);
    if (lacking.length > 0) {
        throw new CorrectionRefused(
            `The character ${lacking.join(' ')} cannot be drawn in this document's font or the fallback font.`,
        );
    }
    return {
        width: fb.font.widthOfTextAtSize(text, size),
        tj: `[${fb.font.encodeText(text).toString()}] TJ`,
        fontRes: FALLBACK_KEY,
        usesFallback: true,
    };
}

const GAP = 6;

/** The left edge of whatever sits to the right of this span on its row, or Infinity. */
function roomRightOf(span: Span, all: Span[]): number {
    const others = all.filter(
        (o) =>
            o !== span &&
            o.text.trim() !== '' &&
            Math.abs(o.y - span.y) <= 0.6 &&
            o.x > span.x + 1,
    );
    return others.length === 0
        ? Infinity
        : Math.min(...others.map((o) => o.x)) - GAP;
}

/** Replaces the text of one left-aligned span, keeping its position, size and colour. */
async function replaceText(
    doc: OpenPdf,
    cache: { value?: Fallback },
    all: Span[],
    span: Span,
    newText: string,
): Promise<void> {
    const drawn = await draw(doc, cache, span.fontRes, span.size, newText);
    if (span.x + drawn.width > roomRightOf(span, all)) {
        throw new CorrectionRefused(
            'The new text is too long for the space it has on the invoice.',
        );
    }
    const pre = drawn.usesFallback ? `/${FALLBACK_KEY} ${span.size} Tf ` : '';
    const post = drawn.usesFallback ? ` /${span.fontRes} ${span.size} Tf` : '';
    doc.content =
        doc.content.slice(0, span.tjStart) +
        pre +
        drawn.tj +
        post +
        doc.content.slice(span.tjEnd);
}

/** The text colour in force just before a position in the stream. */
function colourBefore(content: string, pos: number): string {
    const found = [
        ...content
            .slice(0, pos)
            .matchAll(/(?:[\d.]+\s+){3}rg|[\d.]+\s+g(?=\s)/g),
    ].pop();
    return found ? found[0] : '0 g';
}

/** The grey text under a product name: its last description line, else the quantity row. */
const descriptionSpan = (line: LineSpans): Span | undefined =>
    line.notes[line.notes.length - 1] ?? line.quantity[0];

/** A comment goes on the row under the product name, on its left, where the quantity row leaves room. */
async function addComment(
    doc: OpenPdf,
    cache: { value?: Fallback },
    line: LineSpans,
    text: string,
): Promise<void> {
    const anchor = line.quantity[0];
    if (!anchor) {
        throw new CorrectionRefused(
            'There is no room under this line for a comment.',
        );
    }
    const drawn = await draw(doc, cache, anchor.fontRes, anchor.size, text);
    const x = line.item.x;
    if (x + drawn.width > anchor.x - GAP) {
        throw new CorrectionRefused(
            'The comment is too long for the space under this line.',
        );
    }
    const fontOp = `/${drawn.fontRes} ${anchor.size} Tf`;
    doc.content += `q ${colourBefore(doc.content, anchor.tjStart)} BT ${fontOp} 1 0 0 1 ${fmt(x)} ${fmt(anchor.y)} Tm ${drawn.tj} ET Q\n`;
}

/** Serials go on their own row under everything the line already prints, if the page has room there. */
async function addSerials(
    doc: OpenPdf,
    cache: { value?: Fallback },
    all: Span[],
    line: LineSpans,
    text: string,
    colour: string,
): Promise<void> {
    const anchor = descriptionSpan(line);
    const noRoom = () =>
        new CorrectionRefused('There is no room under this line for serials.');
    if (!anchor) throw noRoom();
    const lowest = Math.min(anchor.y, ...line.quantity.map((s) => s.y));
    const y = lowest - anchor.size - 2;
    const next = all.filter((o) => o.text.trim() !== '' && o.y < lowest - 0.6);
    if (next.length > 0 && y - Math.max(...next.map((o) => o.y)) < 14) {
        throw noRoom();
    }
    const drawn = await draw(doc, cache, anchor.fontRes, anchor.size, text);
    if (line.item.x + drawn.width > line.amount.x - GAP) {
        throw new CorrectionRefused(
            'The serials are too long for one line under this product.',
        );
    }
    const fontOp = `/${drawn.fontRes} ${anchor.size} Tf`;
    doc.content += `q ${colour} BT ${fontOp} 1 0 0 1 ${fmt(line.item.x)} ${fmt(y)} Tm ${drawn.tj} ET Q\n`;
}

export interface CorrectionResult {
    bytes: Buffer;
    before: InvoiceModel;
    after: InvoiceModel;
}

const bag = (texts: string[]): Map<string, number> => {
    const m = new Map<string, number>();
    for (const t of texts) m.set(t, (m.get(t) ?? 0) + 1);
    return m;
};

/** Every piece of text on the page, as a multiset, so the whole page can be compared before and after. */
const pageTexts = (doc: OpenPdf): string[] =>
    spansOf(doc)
        .map((s) => s.text.trim())
        .filter((t) => t !== '');

const lines = (text: string): string[] => text.split('\n').map((l) => l.trim());

/**
 * Applies text edits to an issued invoice. Each edit is checked against what is on the page now, and
 * the finished file is read back and compared with the original twice: the fields are compared, and
 * every piece of text on the page must be the original except for the lines that were edited.
 * If either check fails, nothing is returned.
 */
export async function applyEdits(
    bytes: Uint8Array,
    edits: CorrectionEdit[],
): Promise<CorrectionResult> {
    const doc = await openPdf(bytes);
    const { model: before, layout } = readInvoice(doc);
    const textsBefore = pageTexts(doc);
    const cache: { value?: Fallback } = {};
    const removed: string[] = [];
    const added: string[] = [];
    const replacements: { span: Span; text: string }[] = [];
    const comments: { line: LineSpans; text: string }[] = [];
    const newSerials: {
        line: LineSpans;
        text: string;
        colour: string;
    }[] = [];
    const touched = new Set<Span>();
    // every edit is checked against the invoice as uploaded; nothing is read back mid-way
    for (const edit of edits) {
        const line = layout.lines[edit.lineIndex];
        if (!line) {
            throw new CorrectionRefused(
                `Line ${edit.lineIndex + 1} does not exist on this invoice.`,
            );
        }
        if (edit.kind === 'ADD_SERIAL') {
            if (
                line.serials.length > 0 ||
                newSerials.some((s) => s.line === line)
            ) {
                throw new CorrectionRefused(
                    `Line ${edit.lineIndex + 1} already has serials. Replace them instead.`,
                );
            }
            const list = edit.text
                .split(/[\n,]/)
                .map((t) => t.trim())
                .filter(Boolean);
            const printed = `Serial numbers: ${list.join(', ')}`;
            // the colour is read now, before any edit moves the stream; a writer may set it just before the draw
            const span = descriptionSpan(line);
            newSerials.push({
                line,
                text: printed,
                colour: span ? colourBefore(doc.content, span.tjStart) : '0 g',
            });
            added.push(printed);
            continue;
        }
        if (edit.kind === 'ADD_LINE_COMMENT') {
            if (
                line.notes.length > 0 ||
                comments.some((c) => c.line === line)
            ) {
                throw new CorrectionRefused(
                    `Line ${edit.lineIndex + 1} already has a comment. Replace it instead.`,
                );
            }
            if (edit.text.includes('\n')) {
                throw new CorrectionRefused(
                    'A new comment must be on one line.',
                );
            }
            comments.push({ line, text: edit.text.trim() });
            added.push(edit.text.trim());
            continue;
        }
        const targets =
            edit.role === 'PRODUCT_NAME'
                ? [line.item]
                : edit.role === 'SERIAL'
                  ? line.serials
                  : line.notes;
        if (targets.length === 0) {
            throw new CorrectionRefused(
                `Line ${edit.lineIndex + 1} has no such text to replace.`,
            );
        }
        const old = targets.map((t) => t.text.trim());
        const shown = edit.role === 'SERIAL' ? old.map(serialText) : old;
        if (shown.join('\n') !== edit.oldText.trim()) {
            throw new CorrectionRefused(
                `Line ${edit.lineIndex + 1} has changed since it was read. Reload the invoice and try again.`,
            );
        }
        if (targets.some((t) => touched.has(t))) {
            throw new CorrectionRefused(
                `Line ${edit.lineIndex + 1} is edited twice in one correction.`,
            );
        }
        const next = lines(edit.newText);
        if (next.length !== targets.length || next.some((l) => l === '')) {
            throw new CorrectionRefused(
                `Line ${edit.lineIndex + 1} must keep ${targets.length === 1 ? 'one line' : `its ${targets.length} lines`} of text.`,
            );
        }
        // an added serial line keeps its heading
        const written = next.map(
            (n, i) => old[i].slice(0, old[i].length - shown[i].length) + n,
        );
        targets.forEach((t, i) => {
            touched.add(t);
            replacements.push({ span: t, text: written[i] });
        });
        removed.push(...old);
        added.push(...written);
    }
    // later spans first, so the earlier positions in the stream stay valid
    replacements.sort((a, b) => b.span.tjStart - a.span.tjStart);
    for (const r of replacements) {
        await replaceText(doc, cache, layout.all, r.span, r.text);
    }
    // some writers flip the whole page with a transform that is never restored: close it off before adding text
    if (comments.length + newSerials.length > 0)
        doc.content = `q\n${doc.content}\nQ\n`;
    for (const c of comments) await addComment(doc, cache, c.line, c.text);
    for (const s of newSerials) {
        await addSerials(doc, cache, layout.all, s.line, s.text, s.colour);
    }
    const out = await savePdf(doc);
    const reopened = await openPdf(out);
    const { model: after } = readInvoice(reopened);
    const verdict = classifyCorrection(before, after);
    if (!verdict.allowed) throw new CorrectionRefused(verdict.reason);
    // nothing else on the page may differ: the original text, less what was replaced, plus what was written
    const expected = bag(textsBefore);
    for (const t of removed) expected.set(t, (expected.get(t) ?? 0) - 1);
    for (const t of added) expected.set(t, (expected.get(t) ?? 0) + 1);
    const actual = bag(pageTexts(reopened));
    for (const key of new Set([...expected.keys(), ...actual.keys()])) {
        if ((expected.get(key) ?? 0) !== (actual.get(key) ?? 0)) {
            throw new CorrectionRefused(
                'The corrected invoice differs from the original in more than the edited wording, so it was not saved.',
            );
        }
    }
    return { bytes: out, before, after };
}
