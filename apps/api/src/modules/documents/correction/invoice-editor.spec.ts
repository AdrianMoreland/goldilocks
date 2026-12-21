import { CorrectionRefused, openPdf } from './pdf-doc';
import { applyEdits } from './invoice-editor';
import { readInvoice } from './invoice-reader';
import { buildInvoiceFixture } from '../testing/invoice-fixture';
import { pageText, readPdf } from '../testing/pdf-read';

describe('reading the invoice', () => {
    it('reads the fields a correction cares about', async () => {
        const bytes = await buildInvoiceFixture();
        const { model } = readInvoice(await openPdf(bytes));
        expect(model).toMatchObject({
            invoiceNo: 'SPN-000123',
            invoiceDate: '10 Dec 2026',
            dueDate: '10 Mar 2027',
            customerBlock: 'Imaginary Customer Co',
            currency: 'EUR',
            net: '5,600.00',
            vat: '0.00',
            gross: '5,600.00',
        });
        expect(model.lines).toHaveLength(4);
        expect(model.lines[0]).toEqual({
            productName: 'Silver Bar 100g',
            serial: 'AB000101',
            comment: '',
            quantity: '1',
            unitPrice: '1,250.00',
            lineTotal: '1,250.00',
            vatRate: '0',
        });
    });

    it('refuses a layout it does not recognise', async () => {
        const bytes = await buildInvoiceFixture({ 'h-unit': 'Rate' });
        await expect(openPdf(bytes).then(readInvoice)).rejects.toBeInstanceOf(
            CorrectionRefused,
        );
    });
});

describe('opening a file', () => {
    it('refuses something that is not a PDF', async () => {
        await expect(openPdf(Buffer.from('hello world'))).rejects.toThrow(
            'not a PDF',
        );
    });

    it('refuses a file over 5 MB', async () => {
        const big = Buffer.alloc(5 * 1024 * 1024 + 1, 0x20);
        big.write('%PDF-1.7');
        await expect(openPdf(big)).rejects.toThrow('5 MB');
    });
});

describe('applyEdits', () => {
    it('replaces a product name and leaves every amount alone', async () => {
        const bytes = await buildInvoiceFixture();
        const {
            bytes: out,
            before,
            after,
        } = await applyEdits(bytes, [
            {
                kind: 'REPLACE_TEXT',
                role: 'PRODUCT_NAME',
                lineIndex: 0,
                oldText: 'Silver Bar 100g',
                newText: 'Silver Bar 100g Heraeus',
            },
        ]);
        const text = pageText(readPdf(out).pages[0]);
        expect(text).toContain('Silver Bar 100g Heraeus');
        expect(after.lines[0].productName).toBe('Silver Bar 100g Heraeus');
        expect(after.lines[0].unitPrice).toBe(before.lines[0].unitPrice);
        expect(after.gross).toBe('5,600.00');
        // the other rows are untouched
        expect(text).toContain('Gold Bar 50g');
        expect(text).toContain('2,980.00');
    });

    it('keeps the invoice font when every letter exists in it', async () => {
        const bytes = await buildInvoiceFixture();
        const { bytes: out } = await applyEdits(bytes, [
            {
                kind: 'REPLACE_TEXT',
                role: 'SERIAL',
                lineIndex: 1,
                oldText: 'AB000102',
                newText: 'AB000999',
            },
        ]);
        const doc = await openPdf(out);
        expect(Object.keys(doc.fonts)).toEqual(['F1']);
        expect(readInvoice(doc).model.lines[1].serial).toBe('AB000999');
    });

    it('uses the fallback font for a letter the invoice font lacks, for that text only', async () => {
        const bytes = await buildInvoiceFixture();
        const { bytes: out } = await applyEdits(bytes, [
            {
                kind: 'REPLACE_TEXT',
                role: 'PRODUCT_NAME',
                lineIndex: 1,
                oldText: 'Gold Bar 50g',
                newText: 'Gold Bar 50g Johnson Matthey',
            },
        ]);
        const text = pageText(readPdf(out).pages[0]);
        expect(text).toContain('Gold Bar 50g Johnson Matthey');
        expect(text).toContain('Silver Bar 100g');
    });

    it('adds a grey comment under a line', async () => {
        const bytes = await buildInvoiceFixture();
        const { bytes: out, after } = await applyEdits(bytes, [
            {
                kind: 'ADD_LINE_COMMENT',
                lineIndex: 0,
                text: 'Serials: AB000101',
            },
        ]);
        expect(pageText(readPdf(out).pages[0])).toContain('Serials: AB000101');
        expect(after.lines[0].comment).toBe('Serials: AB000101');
    });

    it('refuses a comment when the next row is too close', async () => {
        const bytes = await buildInvoiceFixture();
        await expect(
            applyEdits(bytes, [
                {
                    kind: 'ADD_LINE_COMMENT',
                    lineIndex: 2,
                    text: 'Serials: AB000103',
                },
            ]),
        ).rejects.toThrow('no room');
    });

    it('refuses to edit text that no longer matches', async () => {
        const bytes = await buildInvoiceFixture();
        await expect(
            applyEdits(bytes, [
                {
                    kind: 'REPLACE_TEXT',
                    role: 'PRODUCT_NAME',
                    lineIndex: 0,
                    oldText: 'Something else',
                    newText: 'x1',
                },
            ]),
        ).rejects.toThrow('changed since');
    });

    it('refuses a character no font here can draw', async () => {
        const bytes = await buildInvoiceFixture();
        await expect(
            applyEdits(bytes, [
                {
                    kind: 'REPLACE_TEXT',
                    role: 'PRODUCT_NAME',
                    lineIndex: 0,
                    oldText: 'Silver Bar 100g',
                    newText: 'Silver \u2603',
                },
            ]),
        ).rejects.toThrow(CorrectionRefused);
    });

    it('refuses a line that does not exist', async () => {
        const bytes = await buildInvoiceFixture();
        await expect(
            applyEdits(bytes, [
                { kind: 'ADD_LINE_COMMENT', lineIndex: 9, text: 'x1' },
            ]),
        ).rejects.toThrow('does not exist');
    });

    it('a second correction applies on top of the first', async () => {
        const bytes = await buildInvoiceFixture();
        const first = await applyEdits(bytes, [
            {
                kind: 'ADD_LINE_COMMENT',
                lineIndex: 0,
                text: 'Serials: AB000101',
            },
        ]);
        const second = await applyEdits(first.bytes, [
            {
                kind: 'REPLACE_TEXT',
                role: 'LINE_COMMENT',
                lineIndex: 0,
                oldText: 'Serials: AB000101',
                newText: 'Serials: AB000101, AB000105',
            },
        ]);
        expect(second.after.lines[0].comment).toBe(
            'Serials: AB000101, AB000105',
        );
    });
});
