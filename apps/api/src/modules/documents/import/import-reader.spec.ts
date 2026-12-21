import { ImportRefused, type PageText } from './pdf-text';
import { readImportedDocument } from './import-reader';
import { buildImportFixture } from '../testing/import-fixture';
import { readPdf } from '../testing/pdf-read';

const pageOf = async (
    options?: Parameters<typeof buildImportFixture>[0],
): Promise<PageText> => {
    const p = readPdf(await buildImportFixture(options)).pages[0];
    return {
        width: p.width,
        height: p.height,
        items: p.items.map((i) => ({ str: i.str.trim(), x: i.x, y: i.y })),
    };
};

describe('readImportedDocument', () => {
    it('reads a sales order', async () => {
        const doc = readImportedDocument(await pageOf());
        expect(doc).toEqual({
            kind: 'SALES_ORDER',
            documentNo: 'SOR-000456',
            customerName: 'Imaginary Customer',
            lines: [
                {
                    name: 'Imaginary Refinery 1oz bar',
                    description: ['0.999/.9999 Purity - 24 Carat - Gold'],
                    quantity: 30,
                    unitPrice: '3,660.00',
                },
            ],
        });
    });

    it('reads an invoice, drops the currency from the customer and skips the serial block', async () => {
        const doc = readImportedDocument(
            await pageOf({
                kind: 'INVOICE',
                lines: [
                    {
                        name: 'Silver Bar 100 oz',
                        description: 'Stored in the vault',
                        quantity: '1.00',
                        unit: '7,500.00',
                        amount: '7,500.00',
                        serials: ['AB-000101', 'AB-000102'],
                    },
                    {
                        name: 'Gold Bar 50 g',
                        quantity: '2.00',
                        unit: '1,490.00',
                        amount: '2,980.00',
                    },
                ],
            }),
        );
        expect(doc.kind).toBe('INVOICE');
        expect(doc.documentNo).toBe('INV-000123');
        expect(doc.customerName).toBe('Imaginary Customer');
        expect(doc.lines).toEqual([
            {
                name: 'Silver Bar 100 oz',
                description: ['Stored in the vault'],
                quantity: 1,
                unitPrice: '7,500.00',
            },
            {
                name: 'Gold Bar 50 g',
                description: [],
                quantity: 2,
                unitPrice: '1,490.00',
            },
        ]);
    });

    it('refuses a layout it does not recognise', async () => {
        await expect(
            Promise.resolve().then(async () =>
                readImportedDocument(
                    await pageOf({ itemHeading: 'DESCRIPTION' }),
                ),
            ),
        ).rejects.toBeInstanceOf(ImportRefused);
    });
});
