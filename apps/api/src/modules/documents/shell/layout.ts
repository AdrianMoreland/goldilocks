import { rgb, type PDFFont, type PDFPage } from 'pdf-lib';

/** '#RRGGBB' to a pdf-lib colour. */
export function hex(color: string) {
    const n = parseInt(color.slice(1), 16);
    return rgb(
        ((n >> 16) & 255) / 255,
        ((n >> 8) & 255) / 255,
        (n & 255) / 255,
    );
}

/** Greedy word wrap to a width in points. A word wider than the line is placed on its own line, never cut. */
export function wrapText(
    text: string,
    font: PDFFont,
    size: number,
    width: number,
): string[] {
    const lines: string[] = [];
    for (const paragraph of text.split('\n')) {
        let line = '';
        for (const word of paragraph.split(/\s+/).filter(Boolean)) {
            const next = line ? `${line} ${word}` : word;
            if (line && font.widthOfTextAtSize(next, size) > width) {
                lines.push(line);
                line = word;
            } else {
                line = next;
            }
        }
        lines.push(line);
    }
    return lines;
}

export interface TextOptions {
    size: number;
    font: PDFFont;
    color: string;
    /** Left edge, or the right edge when align is 'right'. */
    x: number;
    y: number;
    align?: 'left' | 'right';
}

export function drawText(page: PDFPage, text: string, o: TextOptions): void {
    const w = o.font.widthOfTextAtSize(text, o.size);
    page.drawText(text, {
        x: o.align === 'right' ? o.x - w : o.x,
        y: o.y,
        size: o.size,
        font: o.font,
        color: hex(o.color),
    });
}
