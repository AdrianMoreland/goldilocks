import { UnprocessableEntityException } from '@nestjs/common';
import { RecapImportService } from './recap-import.service';
import { ImportRefused, type PageText } from './pdf-text';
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

function setup(page: PageText | Error, customers: unknown[] | null = null) {
    const prisma = {
        salesProduct: {
            findMany: jest.fn().mockResolvedValue([
                {
                    name: 'Imaginary Refinery 1oz bar',
                    metal: 'GOLD',
                    refinery: 'Imaginary Refinery',
                    weightLabel: '1oz',
                    purityPermille: { toString: () => '999.9' },
                },
            ]),
        },
        productAlias: { findMany: jest.fn().mockResolvedValue([]) },
        customer: {
            findMany: jest
                .fn()
                .mockResolvedValue(
                    customers ?? [
                        { id: 9, name: 'Imaginary Customer', currency: null },
                    ],
                ),
        },
    };
    const audit = { record: jest.fn().mockResolvedValue(undefined) };
    const reader = {
        read: jest.fn(() =>
            page instanceof Error
                ? Promise.reject(page)
                : Promise.resolve(page),
        ),
    };
    const service = new RecapImportService(
        prisma as never,
        audit as never,
        reader,
    );
    return { service, audit };
}

describe('RecapImportService', () => {
    it('drafts a recap from a sales order: fine ounces from the product, cost from the printed amount', async () => {
        const { service } = setup(await pageOf());
        const out = await service.importRecap('staff@x', new Uint8Array());
        expect(out).toMatchObject({
            customerId: 9,
            customerName: 'Imaginary Customer',
            currency: 'EUR',
            customerLinked: true,
            documentKind: 'SALES_ORDER',
            documentNo: 'SOR-000456',
            source: 'IMPORT',
        });
        // 30 bars x 1 oz x 0.9999
        expect(out.lots).toEqual([
            {
                key: 'SOR-000456#1',
                invoiceRef: 'SOR-000456',
                name: '1oz bar',
                metal: 'GOLD',
                qty: 30,
                fineOz: '29.997',
                cost: '109800',
                included: true,
                refinery: 'Imaginary Refinery',
                serials: [],
            },
        ]);
    });

    it('takes the printed amount, keeps serials, and fills a bar purity it assumes and says so', async () => {
        const { service } = setup(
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
                        name: '1oz Silver coin',
                        description: '0.999 Purity - Silver',
                        quantity: '6.00 PCS',
                        unit: '39.83',
                        amount: '238.99',
                    },
                    {
                        name: 'Delivery',
                        quantity: '1.00',
                        unit: '10.00',
                        amount: '10.00',
                    },
                ],
            }),
        );
        const out = await service.importRecap('staff@x', new Uint8Array());
        const [bars, coins] = out.lots;
        expect(out.lots).toHaveLength(2);
        expect(bars).toMatchObject({
            name: '100oz bar',
            // 3 x 100 oz x 0.999
            fineOz: '299.7',
            cost: '11949.3',
            included: true,
            serials: ['A200696', 'A335755', 'A251667'],
        });
        // the printed amount is 238.99 although 6 x 39.83 is 238.98
        expect(coins).toMatchObject({
            cost: '238.99',
            fineOz: '5.994',
            included: true,
            serials: [],
        });
        expect(out.notes).toEqual(
            expect.arrayContaining([
                expect.stringContaining('"Delivery" is not gold or silver'),
                expect.stringContaining(
                    '"100oz Silver Bars": purity 999 is assumed',
                ),
            ]),
        );
    });

    it('sets out product, refinery and serials however staff typed them, without years', async () => {
        const { service } = setup(
            await pageOf({
                kind: 'INVOICE',
                lines: [
                    {
                        name: '1oz Gold Krugerrand (Mixed Years)',
                        quantity: '2.00',
                        unit: '4,526.00',
                        amount: '9,052.00',
                    },
                    {
                        name: '100g Gold Bullion Bar',
                        description:
                            'Metalor 900169, Argor Heraeus AU 9001, AM9002',
                        quantity: '3.00',
                        unit: '10,000.00',
                        amount: '30,000.01',
                    },
                ],
            }),
        );
        const out = await service.importRecap('staff@x', new Uint8Array());
        expect(
            out.lots.map((l) => [l.qty, l.name, l.refinery, l.serials, l.cost]),
        ).toEqual([
            [2, '1oz coin', 'Krugerrand', [], '9052'],
            [1, '100g bar', 'Metalor', ['900169'], '10000.01'],
            [2, '100g bar', 'Argor-Heraeus', ['AU9001', 'AM9002'], '20000'],
        ]);
    });

    it('includes the printed VAT in the cost of the lines it belongs to, and says so', async () => {
        const { service } = setup(
            await pageOf({
                kind: 'INVOICE',
                lines: [
                    {
                        name: 'Imaginary Refinery 1oz bar',
                        description: '0.999 Purity - Gold',
                        quantity: '1.00 PCS',
                        unit: '1,000.00',
                        amount: '1,000.00',
                    },
                    {
                        name: '1oz Silver coin',
                        description: '0.999 Purity - Silver',
                        quantity: '2.00 PCS',
                        unit: '48.30',
                        amount: '96.60',
                    },
                ],
                vat: { amount: '22.22', total: '1,118.82' },
            }),
        );
        const out = await service.importRecap('staff@x', new Uint8Array());
        expect(out.lots.map((l) => l.cost)).toEqual(['1000', '118.82']);
        expect(out.notes).toContain('Costs include VAT.');
    });

    it('leaves the cost before VAT and says so when the VAT cannot be placed', async () => {
        const { service } = setup(
            await pageOf({
                vat: { amount: '5.55', total: '109,805.55' },
            }),
        );
        const out = await service.importRecap('staff@x', new Uint8Array());
        expect(out.lots[0].cost).toBe('109800');
        expect(out.notes.join(' ')).toContain(
            'VAT of 5.55 could not be shared',
        );
    });

    it('reads a line amount printed with a currency sign', async () => {
        const { service } = setup(
            await pageOf({
                lines: [
                    {
                        name: 'Imaginary Refinery 1oz bar',
                        quantity: '1.00 PCS',
                        unit: '3,660.00',
                        amount: '€3,660.00',
                    },
                ],
            }),
        );
        const out = await service.importRecap('staff@x', new Uint8Array());
        expect(out.lots[0].cost).toBe('3660');
    });

    it('offers the printed name when no customer matches, and does not link when two do', async () => {
        const none = await setup(await pageOf(), []).service.importRecap(
            'staff@x',
            new Uint8Array(),
        );
        expect(none).toMatchObject({
            customerId: null,
            customerName: 'Imaginary Customer',
            customerLinked: false,
        });
        const two = await setup(await pageOf(), [
            { id: 1, name: 'Imaginary Customer', currency: 'GBP' },
            { id: 2, name: 'Imaginary Customer', currency: 'EUR' },
        ]).service.importRecap('staff@x', new Uint8Array());
        expect(two.customerId).toBeNull();
        expect(two.notes.join(' ')).toContain('More than one customer');
    });

    it('is in EUR whatever the customer is billed in', async () => {
        const out = await setup(await pageOf(), [
            { id: 3, name: 'Imaginary Customer', currency: 'GBP' },
        ]).service.importRecap('staff@x', new Uint8Array());
        expect(out.currency).toBe('EUR');
    });

    it('audits the document number only, never the customer', async () => {
        const { service, audit } = setup(await pageOf());
        await service.importRecap('staff@x', new Uint8Array());
        expect(audit.record).toHaveBeenCalledWith(
            'staff@x',
            'documents.generate',
            'RECAP import SALES_ORDER SOR-000456',
        );
    });

    it('refuses a document with no gold or silver, and an unreadable file', async () => {
        const { service } = setup(
            await pageOf({
                lines: [
                    {
                        name: 'Delivery',
                        quantity: '1.00',
                        unit: '10.00',
                        amount: '10.00',
                    },
                ],
            }),
        );
        await expect(
            service.importRecap('staff@x', new Uint8Array()),
        ).rejects.toBeInstanceOf(UnprocessableEntityException);
        await expect(
            setup(
                new ImportRefused('The file is not a PDF.'),
            ).service.importRecap('staff@x', new Uint8Array()),
        ).rejects.toThrow('The file is not a PDF.');
    });
});
