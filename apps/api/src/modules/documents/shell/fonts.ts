import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import fontkit from '@pdf-lib/fontkit';
import type { PDFDocument, PDFFont } from 'pdf-lib';

const ASSETS = join(__dirname, 'assets');

export type Weight = 'regular' | 'semibold' | 'bold';

const INTER_FILES: Record<Weight, string> = {
    regular: 'inter-latin-400-normal.woff',
    semibold: 'inter-latin-600-normal.woff',
    bold: 'inter-latin-700-normal.woff',
};

/** Fonts embedded in a document. Inter is the house face; Selawik (open, metric-compatible) covers anything Inter lacks. */
export interface ShellFonts {
    /** The font for this text and weight: Inter, or Selawik when Inter has no glyph for some character. */
    pick(text: string, weight: Weight): PDFFont;
}

export async function embedFonts(pdf: PDFDocument): Promise<ShellFonts> {
    pdf.registerFontkit(fontkit);
    const inter = {} as Record<
        Weight,
        { pdf: PDFFont; has: (cp: number) => boolean }
    >;
    for (const w of Object.keys(INTER_FILES) as Weight[]) {
        const bytes = readFileSync(join(ASSETS, INTER_FILES[w]));
        const parsed = fontkit.create(bytes) as unknown as {
            hasGlyphForCodePoint(cp: number): boolean;
        };
        inter[w] = {
            pdf: await pdf.embedFont(bytes, { subset: true }),
            has: (cp) => parsed.hasGlyphForCodePoint(cp),
        };
    }
    const selawikBytes = readFileSync(join(ASSETS, 'selawk.ttf'));
    const selawik = await pdf.embedFont(selawikBytes, { subset: true });
    return {
        pick(text, weight) {
            const covered = [...text].every((c) =>
                inter[weight].has(c.codePointAt(0) as number),
            );
            return covered ? inter[weight].pdf : selawik;
        },
    };
}
