import { ImportRefused, type PageText } from './pdf-text';
import { readImportedDocument, serialsOfLine } from './import-reader';
import {
    buildImportFixture,
    buildOlderInvoiceFixture,
} from '../testing/import-fixture';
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

const olderPage = async (serials?: string): Promise<PageText> => {
    const p = readPdf(await buildOlderInvoiceFixture(serials)).pages[0];
    return {
        width: p.width,
        height: p.height,
        items: p.items.map((i) => ({ str: i.str.trim(), x: i.x, y: i.y })),
    };
};

describe('readImportedDocument', () => {
    it('reads the older invoice layout with Qty, Rate and Amount columns', async () => {
        const doc = readImportedDocument(
            await olderPage('XY A1001, A1002, A1003'),
        );
        expect(doc).toEqual({
            kind: 'INVOICE',
            documentNo: 'INV-000777',
            customerName: 'Imaginary Customer',
            lines: [
                {
                    name: 'Silver - 100 oz bar',
                    description: [
                        'Bonded Storage - Example Vault (storage fee to',
                        'apply) - XY A1001, A1002, A1003',
                    ],
                    quantity: 3,
                    unitPrice: '1,000.1234',
                    amount: '3,000.37',
                    serials: ['XY: A1001', 'XY: A1002', 'XY: A1003'],
                },
            ],
        });
    });

    it('takes no serials from a list that does not match the quantity', async () => {
        const doc = readImportedDocument(await olderPage('XY A1001, A1002'));
        expect(doc.lines[0]?.serials).toEqual([]);
    });

    it('reads serials listed after a refiner on one description line', async () => {
        const page = await pageOf({
            kind: 'INVOICE',
            lines: [
                {
                    name: 'Silver - 100 oz bar',
                    description: 'RCM - B0000101,B0000102',
                    quantity: '2.00',
                    unit: '5,000.00',
                    amount: '10,000.00',
                },
            ],
        });
        const doc = readImportedDocument(page);
        expect(doc.lines[0].serials).toEqual([
            'RCM: B0000101',
            'RCM: B0000102',
        ]);
        expect(doc.lines[0].description).toEqual([]);
    });

    it('reads serials listed after a corrected heading', async () => {
        const page = await pageOf({
            kind: 'INVOICE',
            lines: [
                {
                    name: 'Gold Bar 1 oz',
                    description: 'Serial numbers: AB-000201, AB-000202',
                    quantity: '2.00',
                    unit: '3,556.00',
                    amount: '7,112.00',
                },
            ],
        });
        const doc = readImportedDocument(page);
        expect(doc.lines[0].serials).toEqual(['AB-000201', 'AB-000202']);
    });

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
                    amount: '109,800.00',
                    serials: [],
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
                amount: '7,500.00',
                serials: ['AB-000101', 'AB-000102'],
            },
            {
                name: 'Gold Bar 50 g',
                description: [],
                quantity: 2,
                unitPrice: '1,490.00',
                amount: '2,980.00',
                serials: [],
            },
        ]);
    });

    it('reads serials printed as one grey line, and keeps them out of the description', async () => {
        const doc = readImportedDocument(
            await pageOf({
                kind: 'INVOICE',
                lines: [
                    {
                        name: '100oz Silver Bars',
                        description: 'A200696 | A335755 | A251667',
                        quantity: '3.00 PCS',
                        unit: '3,983.10',
                        amount: '11,949.30',
                    },
                    {
                        name: '949oz Silver bar',
                        description: '164618',
                        quantity: '1.00 PCS',
                        unit: '37,799.62',
                        amount: '37,799.62',
                    },
                    {
                        name: '1oz Gold Eagle',
                        description: '0.916 Purity - 22 Carat - Gold',
                        quantity: '1.00 PCS',
                        unit: '3,472.12',
                        amount: '3,472.12',
                    },
                ],
            }),
        );
        expect(doc.lines.map((l) => l.serials)).toEqual([
            ['A200696', 'A335755', 'A251667'],
            ['164618'],
            [],
        ]);
        expect(doc.lines.map((l) => l.description)).toEqual([
            [],
            [],
            ['0.916 Purity - 22 Carat - Gold'],
        ]);
    });

    it('reads the printed amount, which can differ by a cent from quantity x price', async () => {
        const doc = readImportedDocument(
            await pageOf({
                kind: 'INVOICE',
                lines: [
                    {
                        name: 'Silver coin 1oz',
                        quantity: '6.00 PCS',
                        unit: '39.83',
                        amount: '238.99',
                    },
                ],
            }),
        );
        expect(doc.lines[0]?.amount).toBe('238.99');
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

    it('does not mistake purity or plain words for serials', () => {
        expect(serialsOfLine('Silver')).toBeNull();
        expect(serialsOfLine('0.999')).toBeNull();
        expect(
            serialsOfLine('0.999/.9999 Purity - 24 Carat - Gold'),
        ).toBeNull();
        expect(serialsOfLine('A1B2C3')).toEqual(['A1B2C3']);
    });
});
