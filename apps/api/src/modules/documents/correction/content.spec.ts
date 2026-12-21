import { parseSpans, type FontInfo } from './content';

describe('parseSpans in a composite font', () => {
    const font: FontInfo = {
        name: 'Test',
        composite: true,
        program: null,
        width: () => 500,
        toUnicode: new Map([
            [0x03, ' '],
            [0x24, 'A'],
            [0x5c, 'B'],
            [0x0c, 'C'],
            [0x29, ')'],
        ]),
    };

    it('reads two-byte codes from a literal string, including escaped bytes', () => {
        // codes 0024, 005c (escaped backslash), 000c (form feed written as \f) and 0029 (escaped parenthesis)
        const content =
            '/F1 10 Tf\n1 0 0 1 20 30 Tm\n(\u0000$\u0000\\\\\u0000\\f\u0000\\))Tj\n';
        const [span] = parseSpans(content, { F1: font });
        expect(span?.text).toBe('ABC)');
        expect(span?.composite).toBe(true);
        expect(span?.width).toBeCloseTo(4 * 5, 5);
    });

    it('reads a hex string in a TJ array with spacing', () => {
        const content = '/F1 10 Tf 1 0 0 1 0 0 Tm [<0024> -100 <005c>] TJ';
        const [span] = parseSpans(content, { F1: font });
        expect(span?.text).toBe('AB');
        expect(span?.width).toBeCloseTo(5 + 5 + 1, 5);
    });
});
