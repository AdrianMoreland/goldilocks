import { documentKindOf } from '@goldilocks/shared-types';
import { readDocument } from './read-document';
import { type PageText, type PdfTextReader } from './pdf-text';
import { buildImportFixture } from '../testing/import-fixture';
import { buildPurchaseOrderFixture } from '../testing/purchase-order-fixture';
import { readPdf } from '../testing/pdf-read';

const reader: PdfTextReader = {
    read: (bytes: Uint8Array): Promise<PageText> => {
        const p = readPdf(Buffer.from(bytes)).pages[0];
        return Promise.resolve({
            width: p.width,
            height: p.height,
            items: p.items.map((i) => ({ str: i.str.trim(), x: i.x, y: i.y })),
        });
    },
};

describe('documentKindOf', () => {
    it.each([
        ['INV-000123', 'INVOICE'],
        ['PPI-000451', 'INVOICE'],
        ['PSIN-100300', 'INVOICE'],
        ['SOR-100498', 'SALES_ORDER'],
        ['SQT-000789', 'QUOTE'],
        ['POR-100272', 'PURCHASE_ORDER'],
        ['PPIN-000124', 'PURCHASE_INVOICE'],
        ['ABC-1', null],
    ])('reads %s as %s', (no, kind) => {
        expect(documentKindOf(no)).toBe(kind);
    });
});

describe('readDocument', () => {
    it.each([
        ['INVOICE', 'PSIN-100300', 'INVOICE'],
        ['SALES_ORDER', 'SOR-100498', 'SALES_ORDER'],
        ['QUOTE', 'SQT-000789', 'QUOTE'],
    ] as const)('reads a %s layout numbered %s', async (kind, no, expected) => {
        const bytes = await buildImportFixture({ kind, documentNo: no });
        const doc = await readDocument(reader, bytes);
        expect(doc).toMatchObject({ kind: expected, documentNo: no });
        expect(doc.lines).toHaveLength(1);
    });

    it.each([
        ['order', 'POR-000123', 'PURCHASE_ORDER'],
        ['invoice', 'PPIN-000124', 'PURCHASE_INVOICE'],
    ] as const)('reads a purchase %s', async (variant, no, kind) => {
        const bytes = await buildPurchaseOrderFixture({ variant });
        expect(await readDocument(reader, bytes)).toEqual({
            kind,
            documentNo: no,
            customerName: 'Imaginary Seller',
            lines: [
                {
                    name: 'Gold Sovereign (Mixed Years)',
                    description: [],
                    quantity: 1,
                    unitPrice: '766.00',
                    amount: '766.00',
                    serials: [],
                },
            ],
        });
    });

    it('keeps the VAT of each purchase line', async () => {
        const bytes = await buildPurchaseOrderFixture({
            vat: { rate: '23', amount: '176.18', gross: '942.18' },
        });
        const doc = await readDocument(reader, bytes);
        expect(doc.lines[0]).toMatchObject({
            amount: '766.00',
            vat: '176.18',
        });
    });

    it('keeps the further description lines of a purchase, where serials can be', async () => {
        const bytes = await buildPurchaseOrderFixture({
            overflow: 'Umicore: 123456',
        });
        const doc = await readDocument(reader, bytes);
        expect(doc.lines[0]?.description).toEqual(['Umicore: 123456']);
    });
});
