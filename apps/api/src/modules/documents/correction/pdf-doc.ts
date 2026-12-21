import fontkit from '@pdf-lib/fontkit';
import {
    decodePDFRawStream,
    PDFArray,
    PDFDict,
    PDFDocument,
    PDFName,
    PDFNumber,
    PDFPage,
    PDFRawStream,
    PDFRef,
} from 'pdf-lib';
import {
    parseSpans,
    type FontInfo,
    type FontProgram,
    type Span,
} from './content';

/** An invoice PDF cannot be read or edited. The message is safe to show to staff. */
export class CorrectionRefused extends Error {}

export interface OpenPdf {
    pdf: PDFDocument;
    page: PDFPage;
    fonts: Record<string, FontInfo>;
    content: string;
    pageHeight: number;
    /** Pages in the file. Only the first is read and edited; a layout decides whether the others are acceptable. */
    pageCount: number;
    /** Text spans of every page after the first, in page order. */
    laterSpans: Span[][];
}

export const MAX_PDF_BYTES = 5 * 1024 * 1024;

const parseProgram = (bytes: Uint8Array): FontProgram =>
    fontkit.create(Buffer.from(bytes)) as unknown as FontProgram;

/** Only a single-page, unencrypted PDF with a simple embedded font is opened. Anything else is refused. */
export async function openPdf(bytes: Uint8Array): Promise<OpenPdf> {
    if (bytes.length > MAX_PDF_BYTES) {
        throw new CorrectionRefused('The file is larger than 5 MB.');
    }
    if (Buffer.from(bytes.subarray(0, 5)).toString('latin1') !== '%PDF-') {
        throw new CorrectionRefused('The file is not a PDF.');
    }
    let pdf: PDFDocument;
    try {
        pdf = await PDFDocument.load(bytes);
    } catch {
        throw new CorrectionRefused(
            'The PDF could not be read. It may be damaged or password protected.',
        );
    }
    pdf.registerFontkit(fontkit);
    const page = pdf.getPage(0);
    const fonts = readFonts(pdf, page);
    const content = readContent(pdf, page);
    const laterSpans = pdf
        .getPages()
        .slice(1)
        .map((later) =>
            later.node.Contents()
                ? parseSpans(readContent(pdf, later), readFonts(pdf, later))
                : [],
        );
    return {
        pdf,
        page,
        fonts,
        content,
        pageHeight: page.getHeight(),
        pageCount: pdf.getPageCount(),
        laterSpans,
    };
}

function readFonts(pdf: PDFDocument, page: PDFPage): Record<string, FontInfo> {
    const fonts: Record<string, FontInfo> = {};
    const fontDict = page.node
        .Resources()
        ?.lookupMaybe(PDFName.of('Font'), PDFDict);
    if (!fontDict) throw new CorrectionRefused('The document has no fonts.');
    for (const [key, ref] of fontDict.entries()) {
        const font = pdf.context.lookup(ref, PDFDict);
        fonts[key.decodeText()] = readFont(pdf, font);
    }
    return fonts;
}

function readContent(pdf: PDFDocument, page: PDFPage): string {
    const contents = page.node.Contents();
    if (!contents) throw new CorrectionRefused('The invoice page is empty.');
    const streams =
        contents instanceof PDFArray
            ? contents.asArray().map((r) => pdf.context.lookup(r))
            : [contents];
    return streams
        .map((s) => {
            if (!(s instanceof PDFRawStream)) {
                throw new CorrectionRefused(
                    'The invoice page is not readable.',
                );
            }
            return Buffer.from(decodePDFRawStream(s).decode()).toString(
                'latin1',
            );
        })
        .join('\n');
}

export const spansOf = (doc: OpenPdf): Span[] =>
    parseSpans(doc.content, doc.fonts);

export async function savePdf(doc: OpenPdf): Promise<Buffer> {
    const { context } = doc.pdf;
    const stream = context.flateStream(Buffer.from(doc.content, 'latin1'));
    doc.page.node.set(PDFName.of('Contents'), context.register(stream));
    return Buffer.from(await doc.pdf.save({ useObjectStreams: false }));
}

function readFont(pdf: PDFDocument, font: PDFDict): FontInfo {
    const name = font.get(PDFName.of('BaseFont'))?.toString().slice(1) ?? '';
    const subtype = font.get(PDFName.of('Subtype'))?.toString();
    const toUnicode = readToUnicode(pdf, font);
    if (subtype === '/Type0') {
        return readCompositeFont(pdf, font, name, toUnicode);
    }
    const first =
        font.lookupMaybe(PDFName.of('FirstChar'), PDFNumber)?.asNumber() ?? 0;
    const widthsArr = font.lookupMaybe(PDFName.of('Widths'), PDFArray);
    const widths = widthsArr
        ? widthsArr.asArray().map((x) => (x as PDFNumber).asNumber())
        : [];
    return {
        name,
        program: readProgram(
            pdf,
            font.lookupMaybe(PDFName.of('FontDescriptor'), PDFDict),
        ),
        toUnicode,
        width: (code) => widths[code - first] ?? 0,
    };
}

function readProgram(
    pdf: PDFDocument,
    descriptor: PDFDict | undefined,
): FontProgram | null {
    const fileRef = descriptor?.get(PDFName.of('FontFile2'));
    if (!(fileRef instanceof PDFRef)) return null;
    const stream = pdf.context.lookup(fileRef);
    if (!(stream instanceof PDFRawStream)) {
        throw new CorrectionRefused('The invoice font is not readable.');
    }
    return parseProgram(decodePDFRawStream(stream).decode());
}

/** A Type0 font with Identity-H: strings are two-byte glyph codes, widths come from /W and /DW. */
function readCompositeFont(
    pdf: PDFDocument,
    font: PDFDict,
    name: string,
    toUnicode: Map<number, string> | undefined,
): FontInfo {
    const encoding = font.get(PDFName.of('Encoding'))?.toString();
    const descendants = font.lookupMaybe(
        PDFName.of('DescendantFonts'),
        PDFArray,
    );
    const cid = descendants?.lookupMaybe(0, PDFDict);
    if (encoding !== '/Identity-H' || !cid || !toUnicode) {
        throw new CorrectionRefused(
            'The invoice font encoding is not supported.',
        );
    }
    const defaultWidth =
        cid.lookupMaybe(PDFName.of('DW'), PDFNumber)?.asNumber() ?? 1000;
    const widths = new Map<number, number>();
    const w = cid.lookupMaybe(PDFName.of('W'), PDFArray)?.asArray() ?? [];
    for (let i = 0; i < w.length; ) {
        const start = pdf.context.lookup(w[i]);
        const next = pdf.context.lookup(w[i + 1]);
        if (!(start instanceof PDFNumber)) break;
        if (next instanceof PDFArray) {
            next.asArray().forEach((x, k) => {
                const v = pdf.context.lookup(x);
                if (v instanceof PDFNumber) {
                    widths.set(start.asNumber() + k, v.asNumber());
                }
            });
            i += 2;
        } else if (next instanceof PDFNumber) {
            const v = pdf.context.lookup(w[i + 2]);
            if (v instanceof PDFNumber) {
                for (let c = start.asNumber(); c <= next.asNumber(); c += 1) {
                    widths.set(c, v.asNumber());
                }
            }
            i += 3;
        } else break;
    }
    // Only glyphs that have a width listed are in the file: the writer lists the ones it kept.
    const codeOf = new Map<string, number>();
    for (const [code, text] of [...toUnicode].sort((a, b) => a[0] - b[0])) {
        if (widths.has(code) && !codeOf.has(text)) codeOf.set(text, code);
    }
    return {
        name,
        program: null,
        composite: true,
        toUnicode,
        codeOf,
        width: (code) => widths.get(code) ?? defaultWidth,
    };
}

/** Reads glyph code to text pairs from a composite font's ToUnicode map (bfchar and bfrange). */
function readToUnicode(
    pdf: PDFDocument,
    font: PDFDict,
): Map<number, string> | undefined {
    const ref = font.get(PDFName.of('ToUnicode'));
    if (!ref) return undefined;
    const stream = pdf.context.lookup(ref);
    if (!(stream instanceof PDFRawStream)) return undefined;
    const cmap = Buffer.from(decodePDFRawStream(stream).decode()).toString(
        'latin1',
    );
    const text = (hex: string): string => {
        let out = '';
        for (let i = 0; i + 3 < hex.length; i += 4) {
            out += String.fromCharCode(parseInt(hex.slice(i, i + 4), 16));
        }
        return out;
    };
    const map = new Map<number, string>();
    for (const block of cmap.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
        for (const m of (block[1] ?? '').matchAll(
            /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g,
        )) {
            map.set(parseInt(m[1], 16), text(m[2]));
        }
    }
    for (const block of cmap.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
        for (const m of (block[1] ?? '').matchAll(
            /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g,
        )) {
            const lo = parseInt(m[1], 16);
            const hi = parseInt(m[2], 16);
            const dst = parseInt(m[3], 16);
            for (let code = lo; code <= hi; code += 1) {
                map.set(code, String.fromCharCode(dst + (code - lo)));
            }
        }
    }
    return map;
}
