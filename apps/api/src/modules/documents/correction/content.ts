/**
 * A small reader for the text operators of a PDF page content stream: Tf, Tm, TJ and Tj.
 * Positions are in the page's own coordinate space, before the page transform.
 */

/** A literal string, a spacing adjustment, or the two-byte glyph codes of a composite font. */
export type TextItem = string | number | { codes: number[] };

export interface FontInfo {
    name: string;
    /** Width of a character code, in thousandths of an em. */
    width(code: number): number;
    program: FontProgram | null;
    /** A composite (Type0, Identity-H) font: strings are two-byte glyph codes. */
    composite?: boolean;
    /** For a composite font: glyph code to text, from its ToUnicode map. */
    toUnicode?: Map<number, string>;
    /** For a composite font: text to the glyph code that draws it, for glyphs the font file carries. */
    codeOf?: Map<string, number>;
}

/** The part of a parsed font file that is used here. */
export interface FontProgram {
    unitsPerEm: number;
    hasGlyphForCodePoint(cp: number): boolean;
    glyphForCodePoint(cp: number): {
        id: number;
        advanceWidth: number;
        path: { commands: unknown[] };
    };
}

export interface Span {
    fontRes: string;
    size: number;
    tm: number[];
    /**
     * Where the span starts on the page, after the transforms set by `cm` around it. Equal to the text matrix
     * position when the page sets no transform (the invoice layout); differs for writers that nest and flip
     * the coordinate space per block (the purchase order layout).
     */
    x: number;
    y: number;
    text: string;
    items: TextItem[];
    /** Advance width of the whole span, in points. */
    width: number;
    /** The string is two-byte glyph codes of a composite font. */
    composite: boolean;
    /** Hex text in a simple font, which is not read. */
    unreadable: boolean;
    tjStart: number;
    tjEnd: number;
    tmStart: number;
    tmEnd: number;
}

const WIN: Record<number, number> = { 0x20ac: 0x80 };

export function toByte(ch: string): number | null {
    const cp = ch.codePointAt(0) as number;
    const mapped = WIN[cp];
    if (mapped !== undefined) return mapped;
    return cp <= 0xff ? cp : null;
}

const fromByte = (b: number): string =>
    b === 0x80 ? '\u20ac' : String.fromCharCode(b);

/** A PDF literal string for text drawn in a WinAnsi simple font. */
export function encodeLiteral(text: string): string {
    let s = '(';
    for (const ch of text) {
        const b = toByte(ch);
        if (b === null) {
            throw new Error(
                `cannot encode U+${(ch.codePointAt(0) as number).toString(16)} in WinAnsi`,
            );
        }
        const c = String.fromCharCode(b);
        s += c === '(' || c === ')' || c === '\\' ? `\\${c}` : c;
    }
    return `${s})`;
}

const ESCAPES: Record<string, number> = {
    n: 0x0a,
    r: 0x0d,
    t: 0x09,
    b: 0x08,
    f: 0x0c,
};

/** The bytes of a PDF literal string, with its escapes resolved. */
function literalBytes(src: string): number[] {
    const body = src.slice(1, -1);
    const out: number[] = [];
    for (let i = 0; i < body.length; i += 1) {
        const c = body.charAt(i);
        if (c !== '\\') {
            out.push(c.charCodeAt(0));
            continue;
        }
        i += 1;
        const n = body.charAt(i);
        if (/[0-7]/.test(n)) {
            let octal = n;
            while (octal.length < 3 && /[0-7]/.test(body.charAt(i + 1))) {
                i += 1;
                octal += body.charAt(i);
            }
            out.push(parseInt(octal, 8) & 0xff);
        } else if (n === '\n' || n === '\r') {
            // a backslash at the end of a line joins it to the next
            if (n === '\r' && body.charAt(i + 1) === '\n') i += 1;
        } else {
            out.push(ESCAPES[n] ?? n.charCodeAt(0));
        }
    }
    return out;
}

const decodeLiteral = (src: string): string =>
    literalBytes(src).map(fromByte).join('');

/** Two bytes to a glyph code, in order. A trailing odd byte is dropped. */
function pairCodes(bytes: number[]): number[] {
    const codes: number[] = [];
    for (let i = 0; i + 1 < bytes.length; i += 2) {
        codes.push(bytes[i] * 256 + bytes[i + 1]);
    }
    return codes;
}

function hexCodes(hex: string): number[] {
    const digits = hex.replace(/[<>\s]/g, '');
    const codes: number[] = [];
    for (let i = 0; i + 3 < digits.length; i += 4) {
        codes.push(parseInt(digits.slice(i, i + 4), 16));
    }
    return codes;
}

const TOKEN_SOURCE = String.raw`(\[(?:\((?:\\[\s\S]|[^\\)])*\)|<[0-9A-Fa-f\s]*>|[^\]()<>])*\])\s*TJ|(\((?:\\[\s\S]|[^\\)])*\)|<[0-9A-Fa-f\s]*>)\s*Tj|\/([^\s/\[\]()<>]+)\s+(-?[\d.]+)\s+Tf|((?:-?[\d.]+\s+){5}-?[\d.]+)\s+Tm|((?:-?[\d.]+\s+){5}-?[\d.]+)\s+cm|(?<=\s|^)(q|Q)(?=\s|$)`;

const PIECE_SOURCE = String.raw`\((?:\\[\s\S]|[^\\)])*\)|<[0-9A-Fa-f\s]*>|-?[\d.]+`;

/** The matrix product `a` then `b`, both as PDF six-number matrices. */
function multiply(a: number[], b: number[]): number[] {
    return [
        a[0] * b[0] + a[1] * b[2],
        a[0] * b[1] + a[1] * b[3],
        a[2] * b[0] + a[3] * b[2],
        a[2] * b[1] + a[3] * b[3],
        a[4] * b[0] + a[5] * b[2] + b[4],
        a[4] * b[1] + a[5] * b[3] + b[5],
    ];
}

/** Text spans in stream order. */
export function parseSpans(
    content: string,
    fonts: Record<string, FontInfo>,
): Span[] {
    const spans: Span[] = [];
    const token = new RegExp(TOKEN_SOURCE, 'g');
    let fontRes = '';
    let size = 0;
    let tm: number[] = [1, 0, 0, 1, 0, 0];
    let tmPos: [number, number] = [0, 0];
    let ctm: number[] = [1, 0, 0, 1, 0, 0];
    const saved: number[][] = [];
    let m: RegExpExecArray | null;
    while ((m = token.exec(content)) !== null) {
        if (m[6] !== undefined) {
            ctm = multiply(m[6].trim().split(/\s+/).map(Number), ctm);
            continue;
        }
        if (m[7] !== undefined) {
            if (m[7] === 'q') saved.push(ctm);
            else ctm = saved.pop() ?? ctm;
            continue;
        }
        if (m[3] !== undefined) {
            fontRes = m[3];
            size = parseFloat(m[4] ?? '0');
            continue;
        }
        if (m[5] !== undefined) {
            tm = m[5].trim().split(/\s+/).map(Number);
            tmPos = [m.index, m.index + m[0].length];
            continue;
        }
        const font = fonts[fontRes];
        const composite = font?.composite === true;
        const arr = m[1] !== undefined ? m[1] : `[${m[2] ?? ''}]`;
        const items: TextItem[] = [];
        const piece = new RegExp(PIECE_SOURCE, 'g');
        const inner = arr.slice(1, -1);
        let p: RegExpExecArray | null;
        while ((p = piece.exec(inner)) !== null) {
            if (p[0].startsWith('(')) {
                if (composite)
                    items.push({ codes: pairCodes(literalBytes(p[0])) });
                else items.push(decodeLiteral(p[0]));
            } else if (p[0].startsWith('<')) {
                // a hex string in a simple font is not read: it is counted as unreadable text
                items.push(
                    composite ? { codes: hexCodes(p[0]) } : { codes: [] },
                );
            } else items.push(Number(p[0]));
        }
        const text = items
            .map((i) =>
                typeof i === 'string'
                    ? i
                    : typeof i === 'object'
                      ? i.codes
                            .map((c) => font?.toUnicode?.get(c) ?? '')
                            .join('')
                      : '',
            )
            .join('');
        let width = 0;
        for (const it of items) {
            if (typeof it === 'string') {
                for (const ch of it) {
                    width += font
                        ? (font.width(toByte(ch) ?? 0) * size) / 1000
                        : 0;
                }
            } else if (typeof it === 'number') {
                width -= (it * size) / 1000;
            } else if (font) {
                for (const c of it.codes)
                    width += (font.width(c) * size) / 1000;
            }
        }
        spans.push({
            fontRes,
            size,
            tm: [...tm],
            x: ctm[0] * tm[4] + ctm[2] * tm[5] + ctm[4],
            y: ctm[1] * tm[4] + ctm[3] * tm[5] + ctm[5],
            text,
            items,
            width,
            composite,
            unreadable: !composite && items.some((i) => typeof i === 'object'),
            tjStart: m.index,
            tjEnd: m.index + m[0].length,
            tmStart: tmPos[0],
            tmEnd: tmPos[1],
        });
    }
    return spans;
}

export const fmt = (n: number): string => String(+n.toFixed(3));
