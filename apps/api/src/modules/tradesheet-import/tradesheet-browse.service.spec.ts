import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
    TradesheetLotsQuerySchema,
    TradesheetSalesQuerySchema,
} from '@goldilocks/shared-types';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { TradesheetBrowseService } from './tradesheet-browse.service';

const lot = (over: Record<string, unknown>) => ({
    id: 1,
    reference: 'DU-GP20261001',
    occurrence: 1,
    metal: 'GOLD',
    branchCode: 'DU',
    client: 'Seller',
    received: new Date('2026-10-02T00:00:00.000Z'),
    qty: 5,
    productText: '1oz bar',
    allocatedQty: 2,
    commentsRaw: '2 sold',
    commentSoldQty: 2,
    missingFromImport: false,
    ...over,
});

const LOTS = [
    lot({ id: 1 }),
    // Comment says 3, sales say 2.
    lot({ id: 2, commentsRaw: '3 sold', commentSoldQty: 3 }),
    // Sales took something and the comment says nothing.
    lot({ id: 3, commentsRaw: null, commentSoldQty: null }),
    // All gone, and the sales took one more than was bought.
    lot({ id: 4, allocatedQty: 6, commentSoldQty: 5 }),
    // A repeat of a reference: its stock is unknown.
    lot({
        id: 5,
        occurrence: 2,
        allocatedQty: 0,
        commentsRaw: '2 sold',
        commentSoldQty: 2,
    }),
    lot({ id: 6, missingFromImport: true }),
];

describe('TradesheetBrowseService', () => {
    const prisma = {
        trade: {
            count: jest.fn(),
            findMany: jest.fn(),
            findUnique: jest.fn(),
        },
        purchaseLot: { findMany: jest.fn(), findUnique: jest.fn() },
    };
    let service: TradesheetBrowseService;

    beforeEach(async () => {
        jest.resetAllMocks();
        const module = await Test.createTestingModule({
            providers: [
                TradesheetBrowseService,
                { provide: PrismaService, useValue: prisma },
            ],
        }).compile();
        service = module.get(TradesheetBrowseService);
        prisma.purchaseLot.findMany.mockResolvedValue(LOTS);
    });

    it('lists for review the lots whose comment disagrees, those with a figure first', async () => {
        const res = await service.lots({ view: 'REVIEW' });

        expect(res.rows.map((l) => l.id)).toEqual([2, 4, 3]);
        expect(res.total).toBe(3);
        expect(res.reviewTotal).toBe(3);
    });

    it('does not ask for a review of a repeated reference, even with a comment', async () => {
        const res = await service.lots({});

        expect(res.rows.find((l) => l.id === 5)).toMatchObject({
            repeat: true,
            disagrees: false,
        });
    });

    it('lists as in stock only lots with a known remainder that are still in the file', async () => {
        const res = await service.lots({ view: 'IN_STOCK' });

        expect(res.rows.map((l) => l.id)).toEqual([1, 2, 3]);
        expect(res.rows[0].left).toBe(3);
        expect(res.reviewTotal).toBe(3);
    });

    it('never shows less than zero left, and pages the whole list', async () => {
        const res = await service.lots({ offset: 3, limit: 2 });

        expect(res.total).toBe(6);
        expect(res.rows.map((l) => [l.id, l.left, l.overBy])).toEqual([
            [4, 0, 1],
            [5, null, 0],
        ]);
    });

    it('returns a lot with its sales and what remains', async () => {
        prisma.purchaseLot.findUnique.mockResolvedValue(lot({ id: 2 }));
        prisma.trade.findMany.mockResolvedValue([
            {
                id: 9,
                reference: 'DU-G20261002',
                metal: 'GOLD',
                branchCode: 'DU',
                client: 'Buyer',
                date: new Date('2026-10-05T00:00:00.000Z'),
                qty: 2,
                productText: '1oz bar',
                state: 'HEDGED',
                cptyRaw: 'DU-GP20261001',
                lotKey: 'DUGP20261001',
                missingFromImport: false,
                deferredTo: [],
                lot: {
                    id: 2,
                    reference: 'DU-GP20261001',
                    qty: 5,
                    allocatedQty: 2,
                },
            },
        ]);

        const res = await service.lot(2);

        expect(res.lot.left).toBe(3);
        expect(res.sales[0]).toMatchObject({
            date: '2026-10-05',
            lot: { id: 2, left: 3 },
        });
        expect(prisma.trade.findMany).toHaveBeenCalledWith(
            expect.objectContaining({ where: { lotId: 2 } }),
        );
    });

    it('404s for a lot that does not exist', async () => {
        prisma.purchaseLot.findUnique.mockResolvedValue(null);

        await expect(service.lot(99)).rejects.toThrow(NotFoundException);
    });

    it('searches sales by reference, client or product', async () => {
        prisma.trade.count.mockResolvedValue(0);
        prisma.trade.findMany.mockResolvedValue([]);

        await service.sales({ q: 'bar', metal: 'SILVER' });

        const { where } = prisma.trade.count.mock.calls[0][0] as {
            where: { metal: string; OR: unknown[] };
        };
        expect(where.metal).toBe('SILVER');
        expect(where.OR).toHaveLength(3);
    });

    it('bounds what a query may ask for', () => {
        expect(
            TradesheetSalesQuerySchema.safeParse({ limit: 500 }).success,
        ).toBe(false);
        expect(TradesheetLotsQuerySchema.parse({}).view).toBe('ALL');
    });

    describe('plines', () => {
        const sale = (over: Record<string, unknown> = {}) => ({
            id: 9,
            reference: 'DU-G20261002',
            metal: 'GOLD',
            branchCode: 'DU',
            client: 'Buyer',
            date: new Date('2026-10-05T00:00:00.000Z'),
            qty: 2,
            productText: '1oz bar',
            state: 'HEDGED',
            cptyRaw: 'HEDGED',
            lotKey: null,
            missingFromImport: false,
            deferredTo: [],
            lot: null,
            productKey: '1oz bar',
            productId: 4,
            ...over,
        });
        const candidate = (over: Record<string, unknown>) =>
            lot({ productKey: '1oz bar', ...over });

        it('suggests lots with items left, best fit first', async () => {
            prisma.trade.findUnique.mockResolvedValue(sale());
            prisma.purchaseLot.findMany.mockResolvedValue([
                // Only one left: not enough for two.
                candidate({ id: 1, allocatedQty: 4, commentSoldQty: 4 }),
                // Received after the sale.
                candidate({ id: 2, received: new Date('2026-10-09') }),
                // Same product, worded differently.
                candidate({ id: 3, productKey: 'one ounce bar' }),
                // Sheet comment and sales disagree.
                candidate({ id: 4, commentSoldQty: 4 }),
                // Another branch.
                candidate({ id: 5, branchCode: 'CO' }),
                candidate({ id: 6 }),
                candidate({ id: 7, received: new Date('2026-10-01') }),
                // Nothing left.
                candidate({ id: 8, allocatedQty: 5, commentSoldQty: 5 }),
            ]);

            const res = await service.plines(9);

            expect(res.rows.map((p) => p.lot.id)).toEqual([
                7, 6, 5, 3, 2, 4, 1,
            ]);
            expect(res.total).toBe(7);
            expect(res.rows[0]).toMatchObject({
                covers: true,
                soldComment: '4 sold',
            });
            const comments = new Map(
                res.rows.map((p) => [p.lot.id, p.soldComment]),
            );
            expect(comments.get(4)).toBeNull();
            expect(comments.get(1)).toBeNull();
            expect(prisma.purchaseLot.findMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: {
                        metal: 'GOLD',
                        missingFromImport: false,
                        occurrence: 1,
                        qty: { not: null },
                        OR: [{ productKey: '1oz bar' }, { productId: 4 }],
                    },
                }),
            );
        });

        it('never offers a comment that would erase what is written in the lot', async () => {
            prisma.trade.findUnique.mockResolvedValue(sale());
            const noSales = { allocatedQty: 0, commentSoldQty: null };
            prisma.purchaseLot.findMany.mockResolvedValue([
                candidate({ id: 1, ...noSales, commentsRaw: '1 damaged' }),
                candidate({ id: 2, commentsRaw: '2 sold, 1 damaged' }),
                candidate({ id: 3, ...noSales, commentsRaw: null }),
            ]);

            const res = await service.plines(9);

            expect(
                res.rows.map((p) => [p.lot.id, p.checkComment, p.soldComment]),
            ).toEqual([
                [3, false, '2 sold'],
                [1, true, null],
                [2, true, null],
            ]);
        });

        it('says when a sale was carried to another row', async () => {
            prisma.trade.findUnique.mockResolvedValue(
                sale({ state: 'DEFERRED', deferredTo: ['DU-G20261101'] }),
            );
            prisma.purchaseLot.findMany.mockResolvedValue([]);

            const res = await service.plines(9);

            expect(res.sale.carriedOver).toBe(true);
        });

        it('cannot tell whether a lot covers a sale with no quantity', async () => {
            prisma.trade.findUnique.mockResolvedValue(sale({ qty: null }));
            prisma.purchaseLot.findMany.mockResolvedValue([
                candidate({ id: 1 }),
            ]);

            const res = await service.plines(9);

            expect(res.rows[0]).toMatchObject({
                covers: null,
                soldComment: null,
            });
        });

        it('looks for nothing when the product was never read or the sale has a lot', async () => {
            prisma.trade.findUnique.mockResolvedValue(
                sale({ productKey: null, productId: null }),
            );
            await expect(service.plines(9)).resolves.toMatchObject({
                productKnown: false,
                rows: [],
            });

            prisma.trade.findUnique.mockResolvedValue(
                sale({
                    lot: {
                        id: 2,
                        reference: 'DU-GP20261001',
                        qty: 5,
                        allocatedQty: 2,
                    },
                }),
            );
            await expect(service.plines(9)).resolves.toMatchObject({
                total: 0,
            });
            expect(prisma.purchaseLot.findMany).not.toHaveBeenCalled();
        });

        it('404s for a sale that does not exist', async () => {
            prisma.trade.findUnique.mockResolvedValue(null);

            await expect(service.plines(99)).rejects.toThrow(NotFoundException);
        });
    });
});
