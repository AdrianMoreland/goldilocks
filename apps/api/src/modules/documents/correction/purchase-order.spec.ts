import { applyEdits } from './invoice-editor';
import { readInvoice } from './invoice-reader';
import { CorrectionRefused, openPdf } from './pdf-doc';
import { buildPurchaseOrderFixture } from '../testing/purchase-order-fixture';
import { pageText, readPdf } from '../testing/pdf-read';

const rename = (oldText: string, newText: string) =>
    ({
        kind: 'REPLACE_TEXT',
        lineIndex: 0,
        role: 'PRODUCT_NAME',
        oldText,
        newText,
    }) as never;

describe('reading a purchase order', () => {
    it('reads the number, date, vendor, line and totals', async () => {
        const { model } = readInvoice(
            await openPdf(await buildPurchaseOrderFixture()),
        );
        expect(model).toMatchObject({
            invoiceNo: 'POR-000123',
            invoiceDate: 'December 10, 2026',
            customerBlock: 'Imaginary Seller\n1 Example Street',
            currency: 'EUR',
            net: '766.00',
            vat: '0.00',
            gross: '766.00',
        });
        expect(model.lines).toEqual([
            {
                productName: 'Gold Sovereign (Mixed Years)',
                serial: '',
                comment: '',
                quantity: '1',
                unitPrice: '766.00',
                lineTotal: '766.00',
                vatRate: '0',
            },
        ]);
    });

    it('refuses a description that runs over two lines', async () => {
        await expect(
            openPdf(
                await buildPurchaseOrderFixture({ overflow: 'second line' }),
            ).then(readInvoice),
        ).rejects.toBeInstanceOf(CorrectionRefused);
    });
});

describe('correcting a purchase order', () => {
    it('replaces the description in the document font and changes nothing else', async () => {
        const original = await buildPurchaseOrderFixture();
        const r = await applyEdits(original, [
            rename('Gold Sovereign (Mixed Years)', 'Gold Sovereign (Mixed)'),
        ]);
        expect(r.after.lines[0].productName).toBe('Gold Sovereign (Mixed)');
        expect(r.after.lines[0].lineTotal).toBe('766.00');
        const text = readPdf(r.bytes).pages.map(pageText).join(' ');
        expect(text).toContain('Gold Sovereign (Mixed)');
        expect(text).not.toContain('Mixed Years');
        expect(text).toContain('POR-000123');
    });

    it('draws a letter the font does not carry in the fallback font', async () => {
        const r = await applyEdits(await buildPurchaseOrderFixture(), [
            rename('Gold Sovereign (Mixed Years)', 'Gold Sovereign (Mixed Q)'),
        ]);
        expect(r.after.lines[0].productName).toBe('Gold Sovereign (Mixed Q)');
    });

    it('refuses text too long for the space before the quantity', async () => {
        await expect(
            applyEdits(await buildPurchaseOrderFixture(), [
                rename(
                    'Gold Sovereign (Mixed Years)',
                    'Gold Sovereign (Mixed Years) Elizabeth II Platinum Jubilee',
                ),
            ]),
        ).rejects.toThrow(/too long/);
    });

    it('refuses to edit a serial or add a comment, which this layout does not have', async () => {
        const bytes = await buildPurchaseOrderFixture();
        await expect(
            applyEdits(bytes, [
                {
                    kind: 'REPLACE_TEXT',
                    lineIndex: 0,
                    role: 'SERIAL',
                    oldText: 'x',
                    newText: 'y',
                } as never,
            ]),
        ).rejects.toThrow(/no such text/);
        await expect(
            applyEdits(bytes, [
                {
                    kind: 'ADD_LINE_COMMENT',
                    lineIndex: 0,
                    text: 'note',
                } as never,
            ]),
        ).rejects.toThrow(/no room/);
    });

    it('stays correctable after an edit, on the same stale-text check as an invoice', async () => {
        await expect(
            applyEdits(await buildPurchaseOrderFixture(), [
                rename('Something else', 'Gold Sovereign'),
            ]),
        ).rejects.toThrow(/changed since it was read/);
    });
});
