import { safeErrorText, safeLine, stackFrames } from './safe-log';

describe('safeErrorText', () => {
    it('keeps only the first line of a database error, which is where Prisma prints the data it tried to write', () => {
        const error = Object.assign(
            new Error(
                'Invalid `prisma.aiQuestionLog.create()` invocation:\n\n{\n  data: {\n    question: "Dear team, my name is Jane Doe, call me on 087 123 4567"\n  }\n}',
            ),
            { name: 'PrismaClientValidationError' },
        );
        const text = safeErrorText(error);
        expect(text).toBe(
            'PrismaClientValidationError: Invalid `prisma.aiQuestionLog.create()` invocation:',
        );
        expect(text).not.toContain('Jane');
        expect(text).not.toContain('087');
    });

    it('adds a short error code when there is one', () => {
        const error = Object.assign(new Error('Unique constraint failed'), {
            code: 'P2002',
        });
        expect(safeErrorText(error)).toBe(
            'Error P2002: Unique constraint failed',
        );
    });

    it('removes emails, phone and card numbers and IBANs from a one-line message', () => {
        const text = safeLine(
            'rejected input for jane.doe@example.ie, phone +353 87 123 4567, card 4111 1111 1111 1111, IBAN IE29AIBK93115212345678',
        );
        expect(text).toBe(
            'rejected input for [email], phone [number], card [number], IBAN [iban]',
        );
    });

    it('removes long quoted text, which is content rather than an error description', () => {
        const text = safeLine(
            '400 {"type":"error","error":{"message":"messages.0.content: \\"Hi, I would like to buy two kilos of gold bars please\\""}}',
        );
        expect(text).not.toContain('kilos of gold');
    });

    it('treats an escaped line break inside a JSON error body as the end of the first line', () => {
        expect(
            safeLine(
                '400 {"error":"bad request\\nthe customer wrote: send me gold"}',
            ),
        ).toBe('400 {"error":"bad request');
    });

    it('truncates a long line', () => {
        expect(safeLine('x'.repeat(1000)).length).toBeLessThanOrEqual(241);
    });

    it('describes values that are not errors without printing them', () => {
        expect(safeErrorText({ question: 'secret' })).toBe('object');
        expect(safeErrorText('Request timed out')).toBe(
            'Error: Request timed out',
        );
    });
});

describe('stackFrames', () => {
    it('keeps the code locations and drops the message line', () => {
        const error = new Error('quoted customer text here');
        const frames = stackFrames(error);
        expect(frames).not.toContain('quoted customer text');
        expect(frames).toMatch(/^\n\s+at /);
    });
});
