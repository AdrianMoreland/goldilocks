import { NotFoundException } from '@nestjs/common';
import type { CertificateReady } from '@goldilocks/shared-types';
import { DocumentsService } from './documents.service';
import { pageText, readPdf } from './testing/pdf-read';

const ready: CertificateReady = {
    kind: 'CERTIFICATE',
    customerId: 5,
    invoiceRefs: ['INV-TEST-1'],
    verificationDate: '2026-12-20',
    representative: 'Pat Example',
    products: [
        {
            name: 'Austrian Philharmonic 1oz Gold Coin',
            family: 'GOLD_COIN',
            quantity: 2,
            unit: 'oz',
            unitWeight: 1,
            purityPermille: 999.9,
            mint: 'Austrian Mint',
        },
    ],
};

function setup(over: Record<string, unknown> = {}) {
    const tx = {
        documentRecord: { create: jest.fn().mockResolvedValue({ id: 41 }) },
        documentFile: { create: jest.fn().mockResolvedValue({}) },
    };
    const prisma = {
        customer: {
            findFirst: jest.fn().mockResolvedValue(null),
            findUnique: jest.fn().mockResolvedValue({
                id: 5,
                name: 'Example Customer Ltd',
                bcCustomerNo: 'C0001',
            }),
        },
        zohoInvoice: { findUnique: jest.fn().mockResolvedValue(null) },
        bcLedgerEntry: { findMany: jest.fn().mockResolvedValue([]) },
        bcItem: { findMany: jest.fn().mockResolvedValue([]) },
        documentRecord: { findMany: jest.fn(), findUnique: jest.fn() },
        $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
        ...over,
    };
    const audit = { record: jest.fn().mockResolvedValue(undefined) };
    const service = new DocumentsService(prisma as never, audit as never);
    return { service, prisma, tx, audit };
}

describe('DocumentsService.lookupCertificate', () => {
    it('builds a draft from a Zoho invoice and its lines', async () => {
        const { service, prisma } = setup();
        prisma.zohoInvoice.findUnique.mockResolvedValue({
            sourceKey: 'INV-TEST-1',
            date: new Date('2026-12-01'),
            customerId: 5,
            customer: { name: 'Example Customer Ltd' },
            lines: [
                {
                    itemName: 'Austrian Philharmonic 1oz Gold Coin',
                    qty: 2,
                    refinery: 'Austrian Mint',
                    salesProduct: {
                        metal: 'GOLD',
                        weightLabel: '1oz',
                        refinery: null,
                    },
                },
                {
                    itemName: 'Delivery',
                    qty: 1,
                    refinery: null,
                    salesProduct: null,
                },
            ],
        });
        const r = await service.lookupCertificate(
            'INV-TEST-1',
            new Date('2026-12-20'),
        );
        expect(r.source).toBe('ZOHO');
        expect(r.customerName).toBe('Example Customer Ltd');
        expect(r.draft.products).toHaveLength(1);
        expect(r.draft.products[0]).toMatchObject({
            family: 'GOLD_COIN',
            quantity: 2,
            mint: 'Austrian Mint',
        });
        expect(r.draft.verificationDate).toBe('2026-12-20');
        expect(JSON.stringify(r.draft)).not.toContain('Example Customer');
    });

    it('falls back to Business Central sale rows, summing the sold quantity per item', async () => {
        const { service, prisma } = setup();
        prisma.bcLedgerEntry.findMany.mockResolvedValue([
            { itemNo: 'GC1', quantity: -1, sourceNo: 'C0001', serialNo: 'S1' },
            { itemNo: 'GC1', quantity: -1, sourceNo: 'C0001', serialNo: 'S2' },
        ]);
        prisma.bcItem.findMany.mockResolvedValue([
            {
                itemNo: 'GC1',
                description: 'Maple Leaf 1oz Gold Coin',
                refineryHint: 'Royal Canadian Mint',
                salesProduct: {
                    metal: 'GOLD',
                    weightLabel: null,
                    refinery: null,
                },
            },
        ]);
        prisma.customer.findUnique.mockResolvedValue(null);
        (
            prisma as unknown as { customer: { findFirst: jest.Mock } }
        ).customer.findFirst = jest
            .fn()
            .mockResolvedValue({ id: 5, name: 'Example Customer Ltd' });
        const r = await service.lookupCertificate(
            'PSIN-9',
            new Date('2026-12-20'),
        );
        expect(r.source).toBe('BC');
        expect(r.draft.customerId).toBe(5);
        expect(r.draft.products[0]).toMatchObject({
            quantity: 2,
            mint: 'Royal Canadian Mint',
        });
        expect(prisma.bcLedgerEntry.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { documentNo: 'PSIN-9', entryType: 'Sale' },
            }),
        );
    });

    it('says 404 when no invoice has that number', async () => {
        const { service } = setup();
        await expect(
            service.lookupCertificate('NOPE', new Date()),
        ).rejects.toBeInstanceOf(NotFoundException);
    });
});

describe('DocumentsService.generateCertificate', () => {
    it('renders the PDF, stores the record, and audits with ids and invoice numbers only', async () => {
        const { service, tx, audit } = setup();
        const out = await service.generateCertificate(
            'staff@example.test',
            ready,
        );
        const read = readPdf(out.bytes);
        expect(pageText(read.pages[0])).toContain('Example Customer Ltd');
        expect(out.filename).toBe('verification-statement-INV-TEST-1.pdf');
        expect(tx.documentRecord.create).toHaveBeenCalledWith({
            data: expect.objectContaining({
                kind: 'CERTIFICATE',
                customerId: 5,
                invoiceRefs: ['INV-TEST-1'],
                createdBy: 'staff@example.test',
            }),
        });
        const stored = tx.documentRecord.create.mock.calls[0][0].data.draft;
        expect(JSON.stringify(stored)).not.toContain('Example Customer');
        expect(audit.record).toHaveBeenCalledTimes(1);
        const [actor, action, detail, txArg] = audit.record.mock.calls[0];
        expect(actor).toBe('staff@example.test');
        expect(action).toBe('documents.generate');
        expect(detail).toBe('CERTIFICATE record 41, invoice INV-TEST-1');
        expect(detail).not.toContain('Example');
        expect(txArg).toBe(tx);
    });

    it('prints the typed name for a customer that is not in Goldilocks, and stores it in the draft', async () => {
        const { service, tx, prisma } = setup();
        const unlinked = {
            ...ready,
            customerId: null,
            customerName: 'Typed Customer',
        };
        const out = await service.generateCertificate('a', unlinked);
        expect(prisma.customer.findUnique).not.toHaveBeenCalled();
        expect(pageText(readPdf(out.bytes).pages[0])).toContain(
            'Typed Customer',
        );
        const data = tx.documentRecord.create.mock.calls[0][0].data;
        expect(data.customerId).toBeNull();
        expect(data.draft.customerName).toBe('Typed Customer');
    });

    it('never stores a name for a linked customer even if one is sent', async () => {
        const { service, tx } = setup();
        await service.generateCertificate('a', {
            ...ready,
            customerName: 'Sent Anyway',
        });
        const stored = tx.documentRecord.create.mock.calls[0][0].data.draft;
        expect(JSON.stringify(stored)).not.toContain('Sent Anyway');
    });

    it('404s when the customer is gone', async () => {
        const { service, prisma } = setup();
        prisma.customer.findUnique.mockResolvedValue(null);
        await expect(
            service.generateCertificate('a', ready),
        ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('strips path characters from the filename', async () => {
        const { service } = setup();
        const out = await service.generateCertificate('a', {
            ...ready,
            invoiceRefs: ['INV/../1 x'],
        });
        expect(out.filename).toBe('verification-statement-INV-1-x.pdf');
    });
});

describe('DocumentsService.regenerate', () => {
    it('rebuilds a certificate from its stored draft and audits the download', async () => {
        const { service, prisma, audit } = setup();
        prisma.documentRecord.findUnique.mockResolvedValue({
            id: 41,
            kind: 'CERTIFICATE',
            draft: ready,
        });
        const out = await service.download('staff@example.test', 41);
        expect(pageText(readPdf(out.bytes).pages[0])).toContain(
            'Example Customer Ltd',
        );
        expect(audit.record).toHaveBeenCalledWith(
            'staff@example.test',
            'documents.download',
            'CERTIFICATE record 41',
        );
    });

    it('rebuilds an imported statement from the name kept in its draft', async () => {
        const { service, prisma } = setup();
        prisma.documentRecord.findUnique.mockResolvedValue({
            id: 42,
            kind: 'CERTIFICATE',
            draft: {
                ...ready,
                customerId: null,
                customerName: 'Typed Customer',
            },
        });
        const out = await service.download('staff@example.test', 42);
        expect(pageText(readPdf(out.bytes).pages[0])).toContain(
            'Typed Customer',
        );
        expect(prisma.customer.findUnique).not.toHaveBeenCalled();
    });

    it('404s for an unknown record', async () => {
        const { service, prisma } = setup();
        prisma.documentRecord.findUnique.mockResolvedValue(null);
        await expect(service.download('a', 9)).rejects.toBeInstanceOf(
            NotFoundException,
        );
    });
});

describe('DocumentsService.list', () => {
    it('returns summaries without any customer name', async () => {
        const { service, prisma } = setup();
        prisma.documentRecord.findMany.mockResolvedValue([
            {
                id: 1,
                kind: 'CERTIFICATE',
                invoiceRefs: ['INV-TEST-1'],
                createdAt: new Date('2026-12-20T10:00:00Z'),
                createdBy: 'staff@example.test',
            },
        ]);
        await expect(service.list()).resolves.toEqual({
            documents: [
                {
                    id: 1,
                    kind: 'CERTIFICATE',
                    invoiceRefs: ['INV-TEST-1'],
                    createdAt: '2026-12-20T10:00:00.000Z',
                    createdBy: 'staff@example.test',
                },
            ],
        });
    });
});

describe('DocumentsService.lookupRecap', () => {
    const zohoInvoice = (ref: string, customerId: number, over = {}) => ({
        sourceKey: ref,
        customerId,
        customer: { name: 'Example Customer Ltd', currency: 'GBP' },
        lines: [
            {
                id: 1,
                itemName: 'Austrian Philharmonic 1oz Gold Coin',
                qty: 2,
                lineTotal: 4000.5,
                salesProduct: {
                    metal: 'GOLD',
                    weightLabel: null,
                    purityPermille: 999.9,
                },
            },
            {
                id: 2,
                itemName: 'Delivery fee',
                qty: 1,
                lineTotal: 10,
                salesProduct: null,
            },
        ],
        ...over,
    });

    it('offers each gold and silver line of the invoices, with the customer read from them, in EUR', async () => {
        const { service, prisma } = setup();
        prisma.zohoInvoice.findUnique.mockResolvedValue(
            zohoInvoice('INV-TEST-1', 5),
        );
        const r = await service.lookupRecap({ invoiceRefs: ['INV-TEST-1'] });
        expect(r.customerId).toBe(5);
        expect(r.currency).toBe('EUR');
        expect(r.lots).toHaveLength(1);
        expect(r.lots[0]).toMatchObject({
            invoiceRef: 'INV-TEST-1',
            fineOz: '2',
            cost: '4000.5',
            included: true,
        });
    });

    it('sets out product, refinery and serials typed in the description of a stored invoice', async () => {
        const { service, prisma } = setup();
        prisma.zohoInvoice.findUnique.mockResolvedValue(
            zohoInvoice('INV-TEST-1', 5, {
                lines: [
                    {
                        id: 1,
                        itemName: '50g CombiBar',
                        itemDesc:
                            'Vakcambi Suisse:\nVC 100001,\nVC100002\nCollected: 14/08/2026',
                        refinery: null,
                        qty: 2,
                        lineTotal: 9000,
                        salesProduct: null,
                    },
                ],
            }),
        );
        const r = await service.lookupRecap({ invoiceRefs: ['INV-TEST-1'] });
        expect(r.lots).toMatchObject([
            {
                name: '50g bar',
                refinery: 'Valcambi Suisse',
                serials: ['VC100001', 'VC100002'],
                qty: 2,
            },
        ]);
        expect(r.notes).toEqual([
            expect.stringContaining('taken as gold. Check it.'),
        ]);
    });

    it('is in EUR when the customer has no currency', async () => {
        const { service, prisma } = setup();
        prisma.zohoInvoice.findUnique.mockResolvedValue(
            zohoInvoice('INV-TEST-1', 5, {
                customer: { name: 'Example Customer Ltd', currency: null },
            }),
        );
        expect(
            (await service.lookupRecap({ invoiceRefs: ['INV-TEST-1'] }))
                .currency,
        ).toBe('EUR');
    });

    it('refuses invoices of different customers', async () => {
        const { service, prisma } = setup();
        prisma.zohoInvoice.findUnique
            .mockResolvedValueOnce(zohoInvoice('INV-TEST-1', 5))
            .mockResolvedValueOnce(zohoInvoice('INV-TEST-2', 6));
        await expect(
            service.lookupRecap({ invoiceRefs: ['INV-TEST-1', 'INV-TEST-2'] }),
        ).rejects.toThrow('different customers');
    });

    it('reads Business Central sale rows, summing quantity and amount per item', async () => {
        const { service, prisma } = setup();
        prisma.bcLedgerEntry.findMany.mockResolvedValue([
            {
                itemNo: 'G1',
                quantity: -1,
                salesAmount: 2000,
                sourceNo: 'C0001',
                serialNo: 'S1',
            },
            {
                itemNo: 'G1',
                quantity: -1,
                salesAmount: 2000,
                sourceNo: 'C0001',
                serialNo: 'S2',
            },
        ]);
        prisma.bcItem.findMany.mockResolvedValue([
            {
                itemNo: 'G1',
                description: 'Austrian Philharmonic 1oz Gold Coin',
                salesProduct: {
                    metal: 'GOLD',
                    weightLabel: null,
                    purityPermille: 999.9,
                },
            },
        ]);
        prisma.customer.findFirst.mockResolvedValue({
            id: 5,
            name: 'Example Customer Ltd',
            currency: null,
        });
        const r = await service.lookupRecap({ invoiceRefs: ['BC-TEST-1'] });
        expect(r.lots[0]).toMatchObject({
            qty: 2,
            fineOz: '2',
            cost: '4000',
        });
    });

    it('shares the VAT in a Zoho invoice total over the lines it belongs to', async () => {
        const { service, prisma } = setup();
        prisma.zohoInvoice.findUnique.mockResolvedValue(
            zohoInvoice('INV-TEST-1', 5, {
                total: 123,
                lines: [
                    {
                        id: 1,
                        itemName: 'Silver Bar 100oz',
                        qty: 1,
                        lineTotal: 100,
                        salesProduct: {
                            metal: 'SILVER',
                            weightLabel: '100oz',
                            purityPermille: 999,
                        },
                    },
                ],
            }),
        );
        const r = await service.lookupRecap({ invoiceRefs: ['INV-TEST-1'] });
        expect(r.lots[0].cost).toBe('123');
        expect(r.notes).toContain('Costs include VAT.');
    });

    it('does not guess VAT on Business Central sales, and says the cost is before VAT', async () => {
        const { service, prisma } = setup();
        prisma.bcLedgerEntry.findMany.mockResolvedValue([
            {
                itemNo: 'S1',
                quantity: -1,
                salesAmount: 100,
                sourceNo: 'C0001',
                serialNo: null,
            },
        ]);
        prisma.bcItem.findMany.mockResolvedValue([
            {
                itemNo: 'S1',
                description: 'Silver Bar 100oz',
                salesProduct: {
                    metal: 'SILVER',
                    weightLabel: '100oz',
                    purityPermille: 999,
                    pricingProduct: { vatRate: 0.23 },
                },
            },
        ]);
        prisma.customer.findFirst.mockResolvedValue({
            id: 5,
            name: 'Example Customer Ltd',
        });
        const r = await service.lookupRecap({ invoiceRefs: ['BC-TEST-1'] });
        expect(r.lots[0].cost).toBe('100');
        expect(r.notes).toEqual([
            expect.stringContaining(
                '"Silver Bar 100oz": the cost is before VAT',
            ),
        ]);
    });

    it('404s when an invoice number is unknown', async () => {
        const { service } = setup();
        await expect(
            service.lookupRecap({ invoiceRefs: ['NOPE'] }),
        ).rejects.toThrow(NotFoundException);
    });
});

describe('DocumentsService.generateRecap', () => {
    it('refuses gold and silver at one spot price', async () => {
        const { service, tx } = setup();
        const lot = {
            invoiceRef: 'INV-TEST-1',
            name: 'Bar',
            fineOz: '1',
            cost: '1',
            serials: [],
            refinery: '',
        };
        await expect(
            service.generateRecap('staff@example.test', {
                kind: 'RECAP',
                customerId: 5,
                invoiceRefs: ['INV-TEST-1'],
                currency: 'EUR',
                spot: '39.47',
                date: '2026-12-21',
                lots: [
                    { ...lot, metal: 'GOLD' },
                    { ...lot, metal: 'SILVER' },
                ],
            }),
        ).rejects.toThrow('one metal');
        expect(tx.documentRecord.create).not.toHaveBeenCalled();
    });

    const recap = {
        kind: 'RECAP' as const,
        customerId: 5,
        invoiceRefs: ['INV-TEST-1'],
        currency: 'EUR',
        spot: '39.47',
        date: '2026-12-21',
        lots: [
            {
                invoiceRef: 'INV-TEST-1',
                name: 'Silver Bar 100oz',
                metal: 'SILVER' as const,
                fineOz: '100',
                cost: '3900',
                serials: [],
                refinery: '',
            },
        ],
    };

    it('renders the PDF, stores a record without the customer name, and audits with ids and invoice numbers only', async () => {
        const { service, tx, audit } = setup();
        const out = await service.generateRecap('staff@example.test', recap);
        expect(Buffer.from(out.bytes.subarray(0, 4)).toString()).toBe('%PDF');
        expect(out.filename).toBe('holdings-recap-INV-TEST-1-silver.pdf');
        const data = tx.documentRecord.create.mock.calls[0][0].data;
        expect(data).toMatchObject({
            kind: 'RECAP',
            customerId: 5,
            invoiceRefs: ['INV-TEST-1'],
            createdBy: 'staff@example.test',
        });
        expect(JSON.stringify(data)).not.toContain('Example Customer Ltd');
        expect(audit.record).toHaveBeenCalledWith(
            'staff@example.test',
            'documents.generate',
            'RECAP record 41, invoice INV-TEST-1',
            tx,
        );
    });

    it('prints the customer name read from the customer record', async () => {
        const { service } = setup();
        const out = await service.generateRecap('staff@example.test', recap);
        expect(pageText(readPdf(out.bytes).pages[0])).toContain(
            'Example Customer Ltd',
        );
    });

    it('prints the typed name for an imported document whose customer is not in Goldilocks', async () => {
        const { service, prisma, tx } = setup();
        const out = await service.generateRecap('staff@example.test', {
            ...recap,
            customerId: null,
            customerName: 'Typed Name Ltd',
        });
        expect(pageText(readPdf(out.bytes).pages[0])).toContain(
            'Typed Name Ltd',
        );
        expect(prisma.customer.findUnique).not.toHaveBeenCalled();
        expect(
            tx.documentRecord.create.mock.calls[0][0].data.customerId,
        ).toBeNull();
    });

    it('404s when the customer is gone', async () => {
        const { service } = setup({
            customer: {
                findUnique: jest.fn().mockResolvedValue(null),
                findFirst: jest.fn(),
            },
        });
        await expect(
            service.generateRecap('staff@example.test', recap),
        ).rejects.toThrow(NotFoundException);
    });

    it('makes a stored recap again on download, at the spot it was made with', async () => {
        const { service, prisma, audit } = setup();
        prisma.documentRecord.findUnique.mockResolvedValue({
            id: 41,
            kind: 'RECAP',
            draft: recap,
        });
        const out = await service.download('staff@example.test', 41);
        expect(out.filename).toBe('holdings-recap-INV-TEST-1-silver.pdf');
        expect(audit.record).toHaveBeenCalledWith(
            'staff@example.test',
            'documents.download',
            'RECAP record 41',
        );
    });
});
