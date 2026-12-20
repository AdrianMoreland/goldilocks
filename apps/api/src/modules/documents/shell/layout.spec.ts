import { PDFDocument, StandardFonts } from 'pdf-lib';
import { wrapText } from './layout';

describe('wrapText', () => {
    it('breaks on width, keeps explicit newlines and never cuts a long word', async () => {
        const font = await (
            await PDFDocument.create()
        ).embedFont(StandardFonts.Helvetica);
        const width = font.widthOfTextAtSize('alpha beta', 10) + 1; // fits 'alpha beta', not 'gamma delta' after it
        expect(wrapText('alpha beta gamma delta', font, 10, width)).toEqual([
            'alpha beta',
            'gamma',
            'delta',
        ]);
        expect(wrapText('one\ntwo', font, 10, 500)).toEqual(['one', 'two']);
        expect(wrapText('Supercalifragilistic', font, 10, 20)).toEqual([
            'Supercalifragilistic',
        ]);
    });
});
