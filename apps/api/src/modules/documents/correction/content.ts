/**
 * A small reader for the text operators of a PDF page content stream: Tf, Tm, TJ and Tj.
 * Positions are in the page's own coordinate space, before the page transform.
 */

export type TextItem = string | number | { hex: string };

export interface FontInfo {
    name: string;
    /** Width of a character code, in thousandths of an em. */
    width(code: number): number;
    program: FontProgram | null;
    /** For a composite font: glyph code to text, from its ToUnicode map. */
    toUnicode?: Map<number, string>;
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
    text: string;
    items: TextItem[];
    /** Advance width of the whole span, in points. */
    width: number;
    hasHex: boolean;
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

const ESCAPES: Record<string, string> = {
    n: '\n',
    r: '\r',
    t: '\t',
    b: '\b',
    f: '\f',
};

function decodeLiteral(src: string): string {
    const body = src.slice(1, -1);
    let out = '';
    for (let i = 0; i < body.length; i += 1) {
        const c = body.charAt(i);
        if (c !== '\\') {
            out += fromByte(c.charCodeAt(0));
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
            out += fromByte(parseInt(octal, 8));
        } else {
            out += ESCAPES[n] ?? n;
        }
    }
    return out;
}

/** Two-byte glyph codes in <...> to text. Unknown codes read as nothing. */
function decodeHex(hex: string, map?: Map<number, string>): string {
    if (!map) return '';
    const digits = hex.replace(/[<>\s]/g, '');
    let out = '';
    for (let i = 0; i + 3 < digits.length; i += 4) {
        out += map.get(parseInt(digits.slice(i, i + 4), 16)) ?? '';
    }
    return out;
}

const TOKEN_SOURCE = String.raw`(\[(?:\((?:\\[\s\S]|[^\\)])*\)|<[0-9A-Fa-f\s]*>|[^\]()<>])*\])\s*TJ|(\((?:\\[\s\S]|[^\\)])*\))\s*Tj|\/([^\s/\[\]()<>]+)\s+(-?[\d.]+)\s+Tf|((?:-?[\d.]+\s+){5}-?[\d.]+)\s+Tm`;

const PIECE_SOURCE = String.raw`\((?:\\[\s\S]|[^\\)])*\)|<[0-9A-Fa-f\s]*>|-?[\d.]+`;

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
    let m: RegExpExecArray | null;
    while ((m = token.exec(content)) !== null) {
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
        const arr = m[1] !== undefined ? m[1] : `[${m[2] ?? ''}]`;
        const items: TextItem[] = [];
        const piece = new RegExp(PIECE_SOURCE, 'g');
        const inner = arr.slice(1, -1);
        let p: RegExpExecArray | null;
        while ((p = piece.exec(inner)) !== null) {
            if (p[0].startsWith('(')) items.push(decodeLiteral(p[0]));
            else if (p[0].startsWith('<')) items.push({ hex: p[0] });
            else items.push(Number(p[0]));
        }
        const font = fonts[fontRes];
        const text = items
            .map((i) =>
                typeof i === 'string'
                    ? i
                    : typeof i === 'object'
                      ? decodeHex(i.hex, font?.toUnicode)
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
            }
        }
        spans.push({
            fontRes,
            size,
            tm: [...tm],
            text,
            items,
            width,
            hasHex: items.some((i) => typeof i === 'object'),
            tjStart: m.index,
            tjEnd: m.index + m[0].length,
            tmStart: tmPos[0],
            tmEnd: tmPos[1],
        });
    }
    return spans;
}

export const fmt = (n: number): string => String(+n.toFixed(3));
