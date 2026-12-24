import {
    decideCompany,
    decidePrivate,
    matchReceipts,
    type Purchase,
} from './receipt-matcher';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service';

const received = { qty: 2, amount: 5000, date: new Date('2026-10-20') };

function buy(over: Partial<Purchase> = {}): Purchase {
    return {
        key: 'P1',
        qty: 2,
        amount: 5000,
        date: new Date('2026-10-19'),
        ...over,
    };
}

describe('decidePrivate', () => {
    it('links the one row with the same quantity and the amount to the cent', () => {
        expect(
            decidePrivate(received, [buy(), buy({ key: 'P2', qty: 1 })]),
        ).toEqual({ outcome: 'LINK', key: 'P1' });
    });

    it('suggests a close amount, a different quantity, several fits or an undated row', () => {
        for (const p of [
            buy({ amount: 5001 }),
            buy({ qty: 3 }),
            buy({ date: null }),
        ])
            expect(decidePrivate(received, [p])).toMatchObject({
                outcome: 'SUGGEST',
                keys: ['P1'],
            });
        expect(
            decidePrivate(received, [buy(), buy({ key: 'P2' })]),
        ).toMatchObject({ outcome: 'SUGGEST', note: 'SEVERAL_PURCHASES_FIT' });
    });

    it('never adds VAT to a private purchase, and leaves out other dates', () => {
        expect(
            decidePrivate(received, [buy({ qty: 3, amount: 6150 })]).outcome,
        ).toBe('NONE');
        expect(
            decidePrivate(received, [buy({ date: new Date('2026-01-01') })])
                .outcome,
        ).toBe('NONE');
    });
});

describe('decideCompany', () => {
    it('links the one invoice to the cent with the same quantity, with or without VAT', () => {
        for (const amount of [5000, 6150])
            expect(decideCompany(received, [buy({ amount })])).toEqual({
                outcome: 'LINK',
                key: 'P1',
            });
    });

    it('suggests only where the amount agrees: the quantity alone is not enough', () => {
        expect(decideCompany(received, [buy({ qty: 5 })]).outcome).toBe(
            'SUGGEST',
        );
        expect(decideCompany(received, [buy({ amount: 5010 })]).outcome).toBe(
            'SUGGEST',
        );
        for (const p of [
            buy({ amount: 9000 }),
            buy({ amount: null }),
            buy({ date: null }),
        ])
            expect(decideCompany(received, [p]).outcome).toBe('NONE');
        expect(decideCompany({ ...received, amount: 0 }, [buy()]).outcome).toBe(
            'NONE',
        );
    });
});

type Row = Record<string, unknown>;

/** Each delegate returns its rows whatever the filter; the matcher's own filtering is what is tested. */
function db(over: Record<string, Row[]> = {}) {
    const table = (name: string, rows: Row[]) => ({
        findMany: jest.fn(async () => over[name] ?? rows),
        createMany: jest.fn(),
    });
    const date = new Date('2026-10-20');
    return {
        bcReceipt: table('bcReceipt', [
            { no: 'GRN-1', vendorNo: 'PRV1', sellerId: 5, documentDate: date },
            {
                no: 'GRN-2',
                vendorNo: 'COI001',
                sellerId: null,
                documentDate: date,
            },
        ]),
        bcLedgerEntry: table('bcLedgerEntry', [
            {
                documentNo: 'GRN-1',
                itemNo: '1101',
                quantity: 2,
                costAmount: 5000,
                postingDate: date,
            },
            {
                documentNo: 'GRN-2',
                itemNo: '1101',
                quantity: 10,
                costAmount: 30000,
                postingDate: date,
            },
        ]),
        bcItem: table('bcItem', [{ itemNo: '1101', productId: 7 }]),
        customer: table('customer', [{ id: 5, name: 'Jane Doe' }]),
        purchaseLot: table('purchaseLot', [
            {
                id: 1,
                sourceKey: 'LOT|1',
                sourceTab: 'IE-GP',
                sellerId: 5,
                client: 'Jane Doe',
                qty: 2,
                pricePaid: 5000,
                received: date,
                datePaid: null,
                productId: 7,
            },
        ]),
        supplierInvoice: table('supplierInvoice', [
            { id: 3, sourceKey: 'SI|3', firstDate: date, lastDate: date },
        ]),
        trade: table('trade', [{ supplierInvoiceId: 3, qty: 10, cost: 30000 }]),
        entityLink: table('entityLink', []),
    };
}

const run = (tables: ReturnType<typeof db>, dry = false) =>
    matchReceipts(tables as unknown as PrismaService, dry);

const written = (tables: ReturnType<typeof db>) =>
    (tables.entityLink.createMany.mock.calls[0]?.[0] as { data: Row[] })?.data;

describe('matchReceipts', () => {
    it('links a private receipt line to its purchase row and a company receipt to its invoice', async () => {
        const tables = db();
        // The same delegate serves the invoice's rows (none here) and the sellers' rows.
        const lots = await db().purchaseLot.findMany();
        tables.purchaseLot.findMany.mockImplementation((async (args: {
            where: { supplierInvoiceId?: unknown };
        }) => (args.where.supplierInvoiceId ? [] : lots)) as never);
        expect(await run(tables)).toEqual({
            linked: 2,
            suggested: 0,
            unmatched: 0,
        });
        expect(
            written(tables).map((l) => [
                l['linkType'],
                l['fromKey'],
                l['toKey'],
                l['status'],
            ]),
        ).toEqual([
            ['bc_receipt_lot', 'GRN-1|1101', 'LOT|1', 'CONFIRMED'],
            ['bc_receipt_supplier_invoice', 'GRN-2', 'SI|3', 'CONFIRMED'],
        ]);
    });

    it('writes nothing in a preview, or for a receipt already linked', async () => {
        const preview = db({ purchaseLot: [] });
        expect(await run(preview, true)).toMatchObject({ linked: 1 });
        expect(preview.entityLink.createMany).not.toHaveBeenCalled();

        const done = db({
            purchaseLot: [],
            entityLink: [
                { fromKey: 'GRN-1|1101', toKey: 'LOT|1', status: 'CONFIRMED' },
                { fromKey: 'GRN-2', toKey: 'SI|3', status: 'PENDING' },
            ],
        });
        expect(await run(done)).toEqual({
            linked: 0,
            suggested: 0,
            unmatched: 0,
        });
    });

    it('does not offer a rejected pair again', async () => {
        const tables = db({
            purchaseLot: [],
            entityLink: [
                { fromKey: 'GRN-2', toKey: 'SI|3', status: 'REJECTED' },
            ],
        });
        expect(await run(tables)).toEqual({
            linked: 0,
            suggested: 0,
            unmatched: 2,
        });
    });

    it('asks when two receipts both fit one purchase exactly', async () => {
        const receipt = (no: string) => ({
            no,
            vendorNo: 'COI001',
            sellerId: null,
            documentDate: new Date('2026-10-20'),
        });
        const line = (documentNo: string) => ({
            documentNo,
            itemNo: '1101',
            quantity: 10,
            costAmount: 30000,
            postingDate: null,
        });
        const tables = db({
            bcReceipt: [receipt('GRN-2'), receipt('GRN-3')],
            bcLedgerEntry: [line('GRN-2'), line('GRN-3')],
            purchaseLot: [],
        });
        expect(await run(tables)).toMatchObject({ linked: 0, suggested: 2 });
        expect(written(tables).map((l) => [l['status'], l['note']])).toEqual([
            ['PENDING', 'SEVERAL_RECEIPTS_FIT'],
            ['PENDING', 'SEVERAL_RECEIPTS_FIT'],
        ]);
    });

    const day = new Date('2026-10-20');
    const companyReceipt = (no: string) => ({
        no,
        vendorNo: 'COI001',
        sellerId: null,
        documentDate: day,
    });
    const companyLine = (documentNo: string, quantity = 10) => ({
        documentNo,
        itemNo: '1101',
        quantity,
        costAmount: 30000,
        postingDate: null,
    });
    const sellerReceipt = {
        no: 'GRN-1',
        vendorNo: 'PRV1',
        sellerId: 5,
        documentDate: day,
    };

    it('does not link a purchase already offered to a receipt waiting in review', async () => {
        const tables = db({
            bcReceipt: [companyReceipt('GRN-9'), companyReceipt('GRN-2')],
            bcLedgerEntry: [companyLine('GRN-2')],
            purchaseLot: [],
            entityLink: [
                {
                    linkType: 'bc_receipt_supplier_invoice',
                    fromKey: 'GRN-9',
                    toKey: 'SI|3',
                    status: 'PENDING',
                },
            ],
        });
        expect(await run(tables)).toMatchObject({ linked: 0, suggested: 1 });
        expect(written(tables)).toMatchObject([
            { fromKey: 'GRN-2', status: 'PENDING' },
        ]);
    });

    it('counts a receipt that only suggests a purchase against another that fits it exactly', async () => {
        const invoice = (id: number) => ({
            id,
            sourceKey: `SI|${id}`,
            firstDate: day,
            lastDate: day,
        });
        // GRN-A (20 items) could be either invoice by amount; GRN-B (10 items) is SI|3 exactly.
        const tables = db({
            bcReceipt: [companyReceipt('GRN-A'), companyReceipt('GRN-B')],
            bcLedgerEntry: [companyLine('GRN-A', 20), companyLine('GRN-B')],
            supplierInvoice: [invoice(3), invoice(4)],
            trade: [
                { supplierInvoiceId: 3, qty: 10, cost: 30000 },
                { supplierInvoiceId: 4, qty: 5, cost: 30000 },
            ],
            purchaseLot: [],
        });
        expect(await run(tables)).toMatchObject({ linked: 0, suggested: 2 });
        expect(written(tables).map((l) => l['status'])).toEqual([
            'PENDING',
            'PENDING',
            'PENDING',
        ]);
    });

    it.each([
        ['CONFIRMED', 'GRN-0|1101'],
        ['REJECTED', 'GRN-1|1101'],
    ])(
        'knows a %s row stored as lot#id once it has a workbook key',
        async (status, fromKey) => {
            const tables = db({
                bcReceipt: [sellerReceipt],
                entityLink: [
                    {
                        linkType: 'bc_receipt_lot',
                        fromKey,
                        toKey: 'lot#1',
                        status,
                    },
                ],
            });
            expect(await run(tables)).toEqual({
                linked: 0,
                suggested: 0,
                unmatched: 1,
            });
        },
    );

    it('only suggests a row matched by the seller name', async () => {
        const [row] = await db().purchaseLot.findMany();
        const tables = db({
            bcReceipt: [sellerReceipt],
            purchaseLot: [{ ...row, sellerId: null }],
        });
        expect(await run(tables)).toMatchObject({ linked: 0, suggested: 1 });
        expect(written(tables)).toMatchObject([
            { toKey: 'LOT|1', status: 'PENDING', note: 'NAME_ONLY' },
        ]);
    });
});
