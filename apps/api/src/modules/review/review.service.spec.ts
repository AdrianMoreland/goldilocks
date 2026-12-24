import {
    BadRequestException,
    ConflictException,
    NotFoundException,
} from '@nestjs/common';
import { ReviewService } from './review.service';

function setup() {
    const prisma = {
        entityLink: {
            groupBy: jest.fn(),
            count: jest.fn(),
            findMany: jest.fn(),
            updateMany: jest.fn(),
        },
        trade: { count: jest.fn(), findMany: jest.fn(), findFirst: jest.fn() },
        bcShipment: { updateMany: jest.fn() },
        itemEvent: { updateMany: jest.fn() },
        purchaseLot: { findMany: jest.fn().mockResolvedValue([]) },
        bcSalesOrder: { findMany: jest.fn().mockResolvedValue([]) },
        quote: { findMany: jest.fn().mockResolvedValue([]) },
        zohoInvoiceLine: { findMany: jest.fn() },
        productAlias: {
            count: jest.fn(),
            findMany: jest.fn(),
            findUnique: jest.fn(),
            update: jest.fn(),
        },
        salesProduct: {
            findMany: jest.fn(),
            findUnique: jest.fn(),
            create: jest.fn(),
        },
        product: { findUnique: jest.fn() },
        $transaction: jest.fn(),
    };
    prisma.$transaction.mockImplementation((fn: (tx: unknown) => unknown) =>
        fn(prisma),
    );
    const audit = { record: jest.fn().mockResolvedValue(undefined) };
    const rules = {
        judge: jest.fn().mockResolvedValue(new Map()),
        settle: jest.fn(),
    };
    return {
        prisma,
        audit,
        rules,
        service: new ReviewService(prisma as never, audit as never, rules),
    };
}

const date = (s: string) => new Date(`${s}T00:00:00.000Z`);

describe('ReviewService', () => {
    it('counts what waits in each queue', async () => {
        const { service, prisma } = setup();
        prisma.entityLink.groupBy.mockResolvedValue([
            { linkType: 'invoice_line_trade', _count: { _all: 551 } },
            { linkType: 'trade_lot', _count: { _all: 73 } },
        ]);
        prisma.trade.count
            .mockResolvedValueOnce(215)
            .mockResolvedValueOnce(122);
        prisma.productAlias.count.mockResolvedValue(689);
        expect(await service.summary()).toEqual({
            links: { invoice_line_trade: 551, trade_lot: 73 },
            unresolvedLots: 215,
            duplicates: 122,
            aliases: 689,
            overAllocated: 0,
        });
        expect(prisma.entityLink.groupBy).toHaveBeenCalledWith(
            expect.objectContaining({ where: { status: 'PENDING' } }),
        );
    });

    it('lists pending links with a recognisable line at each end', async () => {
        const { service, prisma } = setup();
        prisma.entityLink.count.mockResolvedValue(1);
        prisma.entityLink.findMany.mockResolvedValue([
            {
                id: 7,
                linkType: 'invoice_line_trade',
                confidence: 'PROBABLE',
                method: 'CUSTOMER_DATE_QTY',
                note: null,
                fromTable: 'invoice_lines',
                fromKey: 'L1',
                toTable: 'trades',
                toKey: 'T1',
            },
        ]);
        prisma.zohoInvoiceLine.findMany.mockResolvedValue([
            {
                sourceKey: 'L1',
                qty: 2,
                itemName: '1oz Gold Bar',
                refinery: 'VALCAMBI',
                date: date('2026-10-05'),
                customer: { name: 'Fake Person' },
            },
        ]);
        prisma.trade.findMany.mockResolvedValue([
            {
                sourceKey: 'T1',
                reference: 'DU-G20260941',
                qty: 2,
                productText: '1oz Gold Bar',
                date: date('2026-10-05'),
                client: 'Fake Person',
            },
        ]);

        const res = await service.links({ type: 'invoice_line_trade' });
        expect(prisma.entityLink.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { status: 'PENDING', linkType: 'invoice_line_trade' },
                take: 50,
                skip: 0,
            }),
        );
        expect(res.total).toBe(1);
        expect(res.rows[0]).toMatchObject({
            id: 7,
            from: {
                table: 'invoice_lines',
                label: '2 × · 1oz Gold Bar · VALCAMBI',
                detail: '2026-10-05 · Fake Person',
            },
            to: { table: 'trades', label: 'DU-G20260941 · 2 × · 1oz Gold Bar' },
        });
    });

    it('falls back to the key when a row is not found', async () => {
        const { service, prisma } = setup();
        prisma.entityLink.count.mockResolvedValue(1);
        prisma.entityLink.findMany.mockResolvedValue([
            {
                id: 1,
                linkType: 'safe_trade',
                confidence: 'PROBABLE',
                method: 'REFERENCE',
                note: null,
                fromTable: 'customer_safe_items',
                fromKey: 'S1',
                toTable: 'trades',
                toKey: 'missing',
            },
        ]);
        prisma.trade.findMany.mockResolvedValue([]);
        const res = await service.links({});
        expect(res.rows[0].from).toEqual({
            table: 'customer_safe_items',
            label: 'S1',
            detail: null,
        });
        expect(res.rows[0].to.label).toBe('missing');
    });

    it('rejects a bad query', async () => {
        const { service } = setup();
        await expect(
            service.links({ type: 'nonsense' }),
        ).rejects.toBeInstanceOf(BadRequestException);
        await expect(
            service.unresolvedLots({ limit: '9999' }),
        ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('decides only pending links, records who, and audits counts only', async () => {
        const { service, prisma, audit } = setup();
        prisma.entityLink.updateMany.mockResolvedValue({ count: 2 });
        prisma.entityLink.findMany.mockResolvedValue([]);
        const res = await service.decide(
            { ids: [1, 2, 3], decision: 'CONFIRMED' },
            'admin@example.com',
        );
        expect(res).toEqual({ updated: 2 });
        expect(prisma.entityLink.updateMany).toHaveBeenCalledWith({
            where: { id: { in: [1, 2, 3] }, status: 'PENDING' },
            data: expect.objectContaining({
                status: 'CONFIRMED',
                confirmedBy: 'admin@example.com',
            }),
        });
        expect(audit.record).toHaveBeenCalledWith(
            'admin@example.com',
            'review-links',
            '2 links confirmed',
            prisma,
        );
    });

    it('a confirmed shipment suggestion names the sale and rejects the others', async () => {
        const { service, prisma } = setup();
        prisma.entityLink.updateMany.mockResolvedValue({ count: 1 });
        // Only the shipment query finds the link; the receipt queries find none.
        prisma.entityLink.findMany.mockImplementation(
            async ({ where }: { where: { fromTable: unknown } }) =>
                where.fromTable === 'bc_shipments'
                    ? [{ fromKey: 'SHP-100200|1101', toKey: 'trade#42' }]
                    : [],
        );
        await service.decide({ ids: [7], decision: 'CONFIRMED' }, 'a@b.c');
        expect(prisma.bcShipment.updateMany).toHaveBeenCalledWith({
            where: { no: 'SHP-100200', tradeId: null },
            data: { tradeId: 42 },
        });
        expect(prisma.itemEvent.updateMany).toHaveBeenCalledWith({
            where: {
                sourceRef: 'SHP-100200',
                tradeId: null,
                item: { bcItemNo: '1101' },
            },
            data: { tradeId: 42 },
        });
        expect(prisma.entityLink.updateMany).toHaveBeenLastCalledWith({
            where: expect.objectContaining({
                fromKey: 'SHP-100200|1101',
                status: 'PENDING',
            }),
            data: expect.objectContaining({ status: 'REJECTED' }),
        });
    });

    const receiptLink = (id: number, fromKey: string, toKey: string) => ({
        id,
        fromKey,
        toKey,
        linkType: 'bc_receipt_lot',
    });

    /** Receipt links answered by the state asked for; lot#1 has since got the workbook key LOT|1. */
    function receiptSetup(links: {
        chosen: object[];
        done?: object[];
        pending?: object[];
    }) {
        const { service, prisma } = setup();
        Object.assign(prisma, {
            purchaseLot: {
                findMany: jest
                    .fn()
                    .mockResolvedValue([{ id: 1, sourceKey: 'LOT|1' }]),
            },
        });
        prisma.entityLink.updateMany.mockResolvedValue({ count: 1 });
        prisma.entityLink.findMany.mockImplementation(
            async ({ where }: { where: Record<string, unknown> }) => {
                if (!where['fromTable']) return [];
                if (where['id']) return links.chosen;
                return (
                    (where['status'] === 'CONFIRMED'
                        ? links.done
                        : links.pending) ?? []
                );
            },
        );
        return { service, prisma };
    }

    it('a confirmed receipt suggestion closes its other purchases and the same purchase elsewhere', async () => {
        const { service, prisma } = receiptSetup({
            chosen: [receiptLink(9, 'GRN-1|1101', 'LOT|1')],
            pending: [
                receiptLink(10, 'GRN-1|1101', 'LOT|2'),
                receiptLink(11, 'GRN-2|1101', 'lot#1'),
                receiptLink(12, 'GRN-3|1101', 'LOT|3'),
            ],
        });
        await service.decide({ ids: [9], decision: 'CONFIRMED' }, 'a@b.c');
        expect(prisma.entityLink.updateMany).toHaveBeenLastCalledWith({
            where: { id: { in: [10, 11] }, status: 'PENDING' },
            data: expect.objectContaining({ status: 'REJECTED' }),
        });
    });

    it('does not confirm two purchases for a receipt, two receipts for a purchase, or a purchase already linked', async () => {
        const { service, prisma } = receiptSetup({
            chosen: [
                receiptLink(1, 'GRN-1|1101', 'LOT|2'),
                receiptLink(2, 'GRN-1|1101', 'LOT|3'),
                receiptLink(3, 'GRN-2|1101', 'LOT|4'),
                receiptLink(4, 'GRN-3|1101', 'LOT|4'),
                receiptLink(5, 'GRN-4|1101', 'LOT|1'),
                receiptLink(6, 'GRN-5|1101', 'LOT|5'),
            ],
            done: [receiptLink(20, 'GRN-9|1101', 'lot#1')],
        });
        await service.decide(
            { ids: [1, 2, 3, 4, 5, 6, 7], decision: 'CONFIRMED' },
            'a@b.c',
        );
        expect(prisma.entityLink.updateMany).toHaveBeenNthCalledWith(1, {
            where: { id: { in: [6, 7] }, status: 'PENDING' },
            data: expect.objectContaining({ status: 'CONFIRMED' }),
        });
    });

    it('lists sales whose purchase line is not loaded, and repeated references', async () => {
        const { service, prisma } = setup();
        prisma.trade.count.mockResolvedValue(1);
        prisma.trade.findMany.mockResolvedValue([
            {
                id: 5,
                reference: 'DU-G20260941',
                occurrence: 2,
                date: date('2026-10-05'),
                qty: 1,
                productText: '1oz Bar',
                lotKey: 'DUGP20260100',
                branchCode: 'DU',
            },
        ]);
        const lots = await service.unresolvedLots({});
        expect(prisma.trade.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    cptyKind: 'LOT_REF',
                    lotKey: { not: null },
                    lotId: null,
                    missingFromImport: false,
                },
            }),
        );
        expect(lots.rows[0]).toMatchObject({
            tradeId: 5,
            lotKey: 'DUGP20260100',
            date: '2026-10-05',
        });
        const dups = await service.duplicates({});
        expect(prisma.trade.findMany).toHaveBeenLastCalledWith(
            expect.objectContaining({
                where: { occurrence: { gt: 1 }, missingFromImport: false },
            }),
        );
        expect(dups.rows[0]).toMatchObject({
            reference: 'DU-G20260941',
            occurrence: 2,
        });
    });

    it('settles pending links through the rules and audits counts only', async () => {
        const { service, rules, audit, prisma } = setup();
        rules.settle.mockResolvedValue({
            confirmed: 600,
            asked: 50,
            overAllocated: 21,
            quotesInvoiced: 3,
        });
        expect(await service.settle('a@example.com')).toEqual({
            confirmed: 600,
            asked: 50,
            overAllocated: 21,
            quotesInvoiced: 3,
        });
        expect(audit.record).toHaveBeenCalledWith(
            'a@example.com',
            'review-settle',
            '600 confirmed by rule, 50 left to ask, 21 over-allocated',
            prisma,
        );
    });

    it('says why a pending link was left to ask about', async () => {
        const { service, prisma, rules } = setup();
        prisma.entityLink.count.mockResolvedValue(2);
        prisma.entityLink.findMany.mockResolvedValue([
            {
                id: 1,
                linkType: 'trade_lot',
                confidence: 'PROBABLE',
                method: 'CPTY_REF',
                note: null,
                fromTable: 'trades',
                fromKey: 'T1',
                toTable: 'purchase_lots',
                toKey: 'L1',
            },
            {
                id: 2,
                linkType: 'bc_trade',
                confidence: 'PROBABLE',
                method: 'X',
                note: null,
                fromTable: 'bc_sales_orders',
                fromKey: 'B1',
                toTable: 'trades',
                toKey: 'T1',
            },
        ]);
        prisma.trade.findMany.mockResolvedValue([]);
        rules.judge.mockResolvedValue(
            new Map([
                [
                    1,
                    {
                        verdict: 'ASK',
                        reason: 'The sale and the purchase line are different products.',
                    },
                ],
            ]),
        );
        const res = await service.links({});
        expect(res.rows[0].why).toBe(
            'The sale and the purchase line are different products.',
        );
        expect(res.rows[1].why).toBeNull();
    });

    it('lists purchase lines with more sold than bought, worst first, with their sales', async () => {
        const { service, prisma } = setup();
        prisma.purchaseLot.findMany.mockResolvedValue([
            {
                id: 1,
                reference: 'DU-GP1',
                productText: '1oz Bar',
                received: date('2026-03-01'),
                qty: 10,
                allocatedQty: 12,
            },
            {
                id: 2,
                reference: 'DU-GP2',
                productText: '1oz Bar',
                received: null,
                qty: 10,
                allocatedQty: 30,
            },
            {
                id: 3,
                reference: 'DU-GP3',
                productText: '1oz Bar',
                received: null,
                qty: 10,
                allocatedQty: 10,
            },
            {
                id: 4,
                reference: 'DU-GP4',
                productText: '1oz Bar',
                received: null,
                qty: null,
                allocatedQty: 5,
            },
        ]);
        prisma.trade.findMany.mockResolvedValue([
            {
                id: 7,
                lotId: 2,
                reference: 'DU-G7',
                date: date('2026-04-01'),
                qty: 20,
            },
        ]);
        const res = await service.overAllocated({});
        expect(res.total).toBe(2);
        expect(res.rows.map((r) => r.reference)).toEqual(['DU-GP2', 'DU-GP1']);
        expect(res.rows[0]).toMatchObject({
            bought: 10,
            sold: 30,
            sales: [{ reference: 'DU-G7', qty: 20 }],
        });
    });

    describe('sales products', () => {
        const body = {
            name: '1oz Valcambi bar',
            metal: 'GOLD' as const,
            genericNorm: '1oz bar',
            refinery: 'VALCAMBI',
            pricingProductId: 9,
        };

        it('creates one tied to an existing pricing product', async () => {
            const { service, prisma, audit } = setup();
            prisma.product.findUnique.mockResolvedValue({ id: 9 });
            prisma.salesProduct.findUnique.mockResolvedValue(null);
            prisma.salesProduct.create.mockResolvedValue({
                id: 1,
                ...body,
                pricingProduct: { name: '1oz Gold Bar' },
            });
            const res = await service.createSalesProduct(body, 'a@example.com');
            expect(prisma.salesProduct.create).toHaveBeenCalledWith(
                expect.objectContaining({
                    data: expect.objectContaining({
                        refinery: 'VALCAMBI SUISSE',
                    }),
                }),
            );
            expect(res).toMatchObject({
                id: 1,
                name: '1oz Valcambi bar',
                pricingProductName: '1oz Gold Bar',
            });
            expect(audit.record).toHaveBeenCalledWith(
                'a@example.com',
                'sales-product-create',
                'sales product 1 created',
                prisma,
            );
        });

        it('refuses a duplicate name and a pricing product that does not exist', async () => {
            const { service, prisma } = setup();
            prisma.product.findUnique.mockResolvedValue(null);
            await expect(
                service.createSalesProduct(body, 'a'),
            ).rejects.toBeInstanceOf(BadRequestException);
            prisma.product.findUnique.mockResolvedValue({ id: 9 });
            prisma.salesProduct.findUnique.mockResolvedValue({ id: 2 });
            await expect(
                service.createSalesProduct(body, 'a'),
            ).rejects.toBeInstanceOf(ConflictException);
        });
    });

    describe('mapAlias', () => {
        it('ties the alias to the sales product and keeps its refinery', async () => {
            const { service, prisma, audit } = setup();
            prisma.productAlias.findUnique.mockResolvedValue({
                id: 3,
                refinery: null,
            });
            prisma.salesProduct.findUnique.mockResolvedValue({
                id: 8,
                refinery: 'VALCAMBI',
            });
            await service.mapAlias(3, { salesProductId: 8 }, 'a@example.com');
            expect(prisma.productAlias.update).toHaveBeenCalledWith({
                where: { id: 3 },
                data: {
                    salesProductId: 8,
                    productId: null,
                    noProduct: false,
                    refinery: 'VALCAMBI SUISSE',
                    decidedBy: 'PERSON',
                    suggestedProductId: null,
                    suggestedSalesProductId: null,
                    suggestedNoProduct: false,
                    question: null,
                },
            });
            expect(audit.record).toHaveBeenCalledWith(
                'a@example.com',
                'alias-map',
                'alias 3 mapped to sales product 8',
                prisma,
            );
        });

        it('ties the alias to a pricing product and clears the others', async () => {
            const { service, prisma, audit } = setup();
            prisma.productAlias.findUnique.mockResolvedValue({ id: 3 });
            prisma.product.findUnique.mockResolvedValue({ id: 12 });
            await service.mapAlias(3, { productId: 12 }, 'a@example.com');
            expect(prisma.productAlias.update).toHaveBeenCalledWith({
                where: { id: 3 },
                data: {
                    productId: 12,
                    salesProductId: null,
                    noProduct: false,
                    decidedBy: 'PERSON',
                    suggestedProductId: null,
                    suggestedSalesProductId: null,
                    suggestedNoProduct: false,
                    question: null,
                },
            });
            expect(audit.record).toHaveBeenCalledWith(
                'a@example.com',
                'alias-map',
                'alias 3 mapped to pricing product 12',
                prisma,
            );
        });

        it('marks the alias as not a product and clears the others', async () => {
            const { service, prisma, audit } = setup();
            prisma.productAlias.findUnique.mockResolvedValue({ id: 3 });
            await service.mapAlias(3, { noProduct: true }, 'a@example.com');
            expect(prisma.productAlias.update).toHaveBeenCalledWith({
                where: { id: 3 },
                data: {
                    noProduct: true,
                    salesProductId: null,
                    productId: null,
                    decidedBy: 'PERSON',
                    suggestedProductId: null,
                    suggestedSalesProductId: null,
                    suggestedNoProduct: false,
                    question: null,
                },
            });
            expect(audit.record).toHaveBeenCalledWith(
                'a@example.com',
                'alias-map',
                'alias 3 mapped to not a product',
                prisma,
            );
        });

        it('refuses zero or several choices, and an unknown pricing product', async () => {
            const { service, prisma } = setup();
            prisma.productAlias.findUnique.mockResolvedValue({ id: 3 });
            await expect(service.mapAlias(3, {}, 'a')).rejects.toBeInstanceOf(
                BadRequestException,
            );
            await expect(
                service.mapAlias(3, { productId: 1, noProduct: true }, 'a'),
            ).rejects.toBeInstanceOf(BadRequestException);
            prisma.product.findUnique.mockResolvedValue(null);
            await expect(
                service.mapAlias(3, { productId: 99 }, 'a'),
            ).rejects.toBeInstanceOf(BadRequestException);
            expect(prisma.productAlias.update).not.toHaveBeenCalled();
        });

        it('says so when either does not exist', async () => {
            const { service, prisma } = setup();
            prisma.productAlias.findUnique.mockResolvedValue(null);
            prisma.salesProduct.findUnique.mockResolvedValue({ id: 8 });
            await expect(
                service.mapAlias(3, { salesProductId: 8 }, 'a'),
            ).rejects.toBeInstanceOf(NotFoundException);
            prisma.productAlias.findUnique.mockResolvedValue({ id: 3 });
            prisma.salesProduct.findUnique.mockResolvedValue(null);
            await expect(
                service.mapAlias(3, { salesProductId: 8 }, 'a'),
            ).rejects.toBeInstanceOf(BadRequestException);
        });
    });
});
