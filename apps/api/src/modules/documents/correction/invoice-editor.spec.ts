import { CorrectionRefused, openPdf } from './pdf-doc';
import { applyEdits } from './invoice-editor';
import { readInvoice } from './invoice-reader';
import { buildInvoiceFixture } from '../testing/invoice-fixture';
import { pageText, readPdf } from '../testing/pdf-read';

describe('the newer layouts', () => {
    const read = async (options: Parameters<typeof buildInvoiceFixture>[0]) =>
        readInvoice(await openPdf(await buildInvoiceFixture(options))).model;

    it('reads an invoice whose text runs onto a second page', async () => {
        const model = await read({ overflow: ['Stored in the vault'] });
        expect(model.invoiceNo).toBe('INV-000123');
        expect(model.lines).toHaveLength(2);
    });

    it('refuses a second page that carries on the product table', async () => {
        await expect(read({ overflow: ['AMOUNT'] })).rejects.toThrow(
            CorrectionRefused,
        );
        await expect(read({ overflow: ['7,500.00'] })).rejects.toThrow(
            CorrectionRefused,
        );
    });

    it('reads "Total Without VAT" as the net total', async () => {
        const model = await read({ netLabel: 'Total Without VAT' });
        expect(model.net).toBe('10,480.00');
        expect(model.gross).toBe('€10,480.00');
    });

    it('reads a sales order with its "Order#" and "Date" labels', async () => {
        const model = await read({ salesOrder: true });
        expect(model.invoiceNo).toBe('SOR-000456');
        expect(model.invoiceDate).toBe('10 Dec 2026');
    });

    it('edits page one of a two-page invoice and keeps page two', async () => {
        const bytes = await buildInvoiceFixture({
            overflow: ['Stored in the vault'],
        });
        const out = await applyEdits(bytes, [
            {
                kind: 'REPLACE_TEXT',
                role: 'SERIAL',
                lineIndex: 0,
                oldText: 'AB-000101',
                newText: 'AB-000110',
            },
        ]);
        expect(out.after.lines[0]?.serial).toBe('AB-000110');
        expect(readPdf(out.bytes).pages).toHaveLength(2);
    });
});

describe('reading the invoice', () => {
    it('reads the fields a correction cares about', async () => {
        const { model } = readInvoice(
            await openPdf(await buildInvoiceFixture()),
        );
        expect(model).toMatchObject({
            invoiceNo: 'INV-000123',
            invoiceDate: '10 Dec 2026',
            dueDate: '10 Dec 2026',
            customerBlock: 'Imaginary Customer Co (EUR)',
            currency: 'EUR',
            net: '10,480.00',
            vat: '',
            gross: '€10,480.00',
            paid: '(-) 10,480.00',
            balanceDue: '€0.00',
        });
        expect(model.lines).toHaveLength(2);
        expect(model.lines[0]).toEqual({
            productName: 'Silver Bar 100 oz',
            serial: 'AB-000101',
            comment: 'Stored in the vault (annual fee applies)',
            quantity: '1.00',
            unitPrice: '7,500.00',
            lineTotal: '€7,500.00',
            vatRate: '',
        });
    });

    it('reads several serial lines and a line with no description', async () => {
        const { model } = readInvoice(
            await openPdf(await buildInvoiceFixture()),
        );
        expect(model.lines[1]).toMatchObject({
            productName: 'Gold Bar 50 g',
            serial: 'AB-000102\nAB-000103',
            comment: '',
            quantity: '2.00',
            unitPrice: '1,490.00',
        });
    });

    it('reads a VAT row when there is one', async () => {
        const bytes = await buildInvoiceFixture({ vat: '2,410.40' });
        const { model } = readInvoice(await openPdf(bytes));
        expect(model.vat).toBe('2,410.40');
        expect(model.gross).toBe('€10,480.00');
    });

    it('reads a line with no serials', async () => {
        const bytes = await buildInvoiceFixture({
            lines: [
                {
                    name: 'Silver Coin 1 oz',
                    quantity: '10.00',
                    unit: '34.50',
                    amount: '€345.00',
                },
            ],
        });
        const { model } = readInvoice(await openPdf(bytes));
        expect(model.lines[0]).toMatchObject({ serial: '', comment: '' });
    });

    it('refuses a layout it does not recognise', async () => {
        const bytes = await buildInvoiceFixture({ itemHeading: 'DESCRIPTION' });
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
                oldText: 'Silver Bar 100 oz',
                newText: 'Silver Bar 100 oz Pamp',
            },
        ]);
        const text = pageText(readPdf(out).pages[0]);
        expect(text).toContain('Silver Bar 100 oz Pamp');
        expect(after.lines[0].productName).toBe('Silver Bar 100 oz Pamp');
        expect(after.lines[0].unitPrice).toBe(before.lines[0].unitPrice);
        expect(after.gross).toBe(before.gross);
        expect(text).toContain('Gold Bar 50 g');
        expect(text).toContain('€7,500.00');
        // the old name is gone from the page, not just covered
        expect(text).not.toMatch(/Silver Bar 100 oz(?! Pamp)/);
    });

    it('keeps the invoice font when every letter exists in it', async () => {
        const bytes = await buildInvoiceFixture();
        const { bytes: out } = await applyEdits(bytes, [
            {
                kind: 'REPLACE_TEXT',
                role: 'PRODUCT_NAME',
                lineIndex: 1,
                oldText: 'Gold Bar 50 g',
                newText: 'Gold Bar 100 g',
            },
        ]);
        const doc = await openPdf(out);
        expect(Object.keys(doc.fonts)).toHaveLength(1);
        expect(readInvoice(doc).model.lines[1].productName).toBe(
            'Gold Bar 100 g',
        );
    });

    it('uses the fallback font for a letter the invoice font lacks, for that text only', async () => {
        const bytes = await buildInvoiceFixture();
        const { bytes: out } = await applyEdits(bytes, [
            {
                kind: 'REPLACE_TEXT',
                role: 'PRODUCT_NAME',
                lineIndex: 1,
                oldText: 'Gold Bar 50 g',
                newText: 'Gold Bar Zq',
            },
        ]);
        const text = pageText(readPdf(out).pages[0]);
        expect(text).toContain('Gold Bar Zq');
        expect(text).toContain('Silver Bar 100 oz');
        expect(Object.keys((await openPdf(out)).fonts)).toHaveLength(2);
    });

    it('replaces each serial line and keeps the count', async () => {
        const bytes = await buildInvoiceFixture();
        const { bytes: out, after } = await applyEdits(bytes, [
            {
                kind: 'REPLACE_TEXT',
                role: 'SERIAL',
                lineIndex: 1,
                oldText: 'AB-000102\nAB-000103',
                newText: 'AB-000202\nAB-000203',
            },
        ]);
        expect(after.lines[1].serial).toBe('AB-000202\nAB-000203');
        const text = pageText(readPdf(out).pages[0]);
        expect(text).toContain('AB-000202');
        expect(text).not.toContain('AB-000102');
    });

    it('refuses a serial edit that changes the number of lines', async () => {
        const bytes = await buildInvoiceFixture();
        await expect(
            applyEdits(bytes, [
                {
                    kind: 'REPLACE_TEXT',
                    role: 'SERIAL',
                    lineIndex: 1,
                    oldText: 'AB-000102\nAB-000103',
                    newText: 'AB-000202',
                },
            ]),
        ).rejects.toThrow('2 lines');
    });

    it('replaces a description line', async () => {
        const bytes = await buildInvoiceFixture();
        const { after } = await applyEdits(bytes, [
            {
                kind: 'REPLACE_TEXT',
                role: 'LINE_COMMENT',
                lineIndex: 0,
                oldText: 'Stored in the vault (annual fee applies)',
                newText: 'Stored in the vault',
            },
        ]);
        expect(after.lines[0].comment).toBe('Stored in the vault');
    });

    it('adds a comment under a line that has none', async () => {
        const bytes = await buildInvoiceFixture();
        const { bytes: out, after } = await applyEdits(bytes, [
            { kind: 'ADD_LINE_COMMENT', lineIndex: 1, text: 'Vault 7' },
        ]);
        expect(pageText(readPdf(out).pages[0])).toContain('Vault 7');
        expect(after.lines[1].comment).toBe('Vault 7');
        expect(after.lines[1].quantity).toBe('2.00');
    });

    it('refuses to add a comment where one exists', async () => {
        const bytes = await buildInvoiceFixture();
        await expect(
            applyEdits(bytes, [
                { kind: 'ADD_LINE_COMMENT', lineIndex: 0, text: 'More' },
            ]),
        ).rejects.toThrow('already has a comment');
    });

    it('refuses new text that would run into the amount', async () => {
        const bytes = await buildInvoiceFixture();
        await expect(
            applyEdits(bytes, [
                {
                    kind: 'REPLACE_TEXT',
                    role: 'PRODUCT_NAME',
                    lineIndex: 0,
                    oldText: 'Silver Bar 100 oz',
                    newText: 'Silver Bar 100 oz '.repeat(8).trim(),
                },
            ]),
        ).rejects.toThrow('too long');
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
                    oldText: 'Silver Bar 100 oz',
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
            { kind: 'ADD_LINE_COMMENT', lineIndex: 1, text: 'Vault 7' },
        ]);
        const second = await applyEdits(first.bytes, [
            {
                kind: 'REPLACE_TEXT',
                role: 'LINE_COMMENT',
                lineIndex: 1,
                oldText: 'Vault 7',
                newText: 'Vault 9',
            },
        ]);
        expect(second.after.lines[1].comment).toBe('Vault 9');
    });
});

describe('a layout that places each block with its own transform', () => {
    const lines = [
        {
            name: 'Gold Bar 1 oz',
            quantity: '1.00 PCS',
            unit: '3,556.00',
            amount: '3,556.00',
        },
    ];

    it('reads it by page position, with a unit in the quantity', async () => {
        const bytes = await buildInvoiceFixture({ placed: true, lines });
        const { model } = readInvoice(await openPdf(bytes));
        expect(model.invoiceNo).toBe('INV-000123');
        expect(model.lines[0]).toMatchObject({
            productName: 'Gold Bar 1 oz',
            quantity: '1.00',
            unitPrice: '3,556.00',
        });
    });

    it('renames a product and adds a comment where the line is', async () => {
        const bytes = await buildInvoiceFixture({ placed: true, lines });
        const out = await applyEdits(bytes, [
            {
                kind: 'REPLACE_TEXT',
                role: 'PRODUCT_NAME',
                lineIndex: 0,
                oldText: 'Gold Bar 1 oz',
                newText: 'Gold Bar 1oz',
            },
            {
                kind: 'ADD_LINE_COMMENT',
                lineIndex: 0,
                text: 'Stored in the vault',
            },
        ]);
        const { model, layout } = readInvoice(await openPdf(out.bytes));
        expect(model.lines[0].productName).toBe('Gold Bar 1oz');
        expect(model.lines[0].comment).toBe('Stored in the vault');
        expect(layout.lines[0].notes[0].x).toBeCloseTo(
            layout.lines[0].item.x,
            1,
        );
    });
});

describe('adding serials to a line that has none', () => {
    const lines = [
        {
            name: 'Gold Bar 1 oz',
            notes: ['999.9 Purity'],
            quantity: '1.00 PCS',
            unit: '3,556.00',
            amount: '3,556.00',
        },
    ];
    const add = {
        kind: 'ADD_SERIAL' as const,
        lineIndex: 0,
        text: 'AB-000201, AB-000202',
    };

    it('writes them under the line, where they read back and can be changed', async () => {
        // the heading's letters are in the document's own font, so the line stays editable
        const bytes = await buildInvoiceFixture({
            lines,
            extra: 'Serial numbers: AB 0123456789,',
        });
        const first = await applyEdits(bytes, [add]);
        expect(first.after.lines[0].serial).toBe('AB-000201, AB-000202');
        expect(first.after.lines[0].comment).toBe('999.9 Purity');

        const second = await applyEdits(first.bytes, [
            {
                kind: 'REPLACE_TEXT',
                role: 'SERIAL',
                lineIndex: 0,
                oldText: 'AB-000201, AB-000202',
                newText: 'AB-000203',
            },
        ]);
        expect(second.after.lines[0].serial).toBe('AB-000203');
        const page = readPdf(second.bytes).pages[0];
        expect(pageText(page)).toContain('Serial numbers: AB-000203');
        await expect(applyEdits(first.bytes, [add])).rejects.toThrow(
            'already has serials',
        );
    });
});
