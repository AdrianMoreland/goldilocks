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
        trade: { count: jest.fn(), findMany: jest.fn() },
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
});
