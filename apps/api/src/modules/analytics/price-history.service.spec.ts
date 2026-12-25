import { NotFoundException } from '@nestjs/common';
import { PriceOnDateQuerySchema } from '@goldilocks/shared-types';
import {
    ANY_PERMISSION_KEY,
    PERMISSION_KEY,
} from '../../common/decorators/permission.decorator';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { PriceHistoryController } from './price-history.controller';
import { PriceHistoryService } from './price-history.service';

const d = (day: string) => new Date(`${day}T00:00:00Z`);
const row = (
    day: string,
    productId: number,
    metalType: string,
    sell: string,
) => ({
    day: d(day),
    productId,
    metalType,
    sellPriceEur: sell,
    buyPriceEur: '90.10',
    spotEur: '80.123456',
});

const ROWS = [
    row('2026-12-01', 1, 'SILVER', '100.55'),
    row('2026-12-01', 2, 'GOLD', '2000.00'),
    row('2026-12-03', 1, 'SILVER', '101.00'),
];

function build(rows = ROWS) {
    const productPriceSnapshot = {
        aggregate: jest.fn(() => {
            const days = rows.map((r) => r.day.getTime());
            return Promise.resolve({
                _min: { day: days.length ? new Date(Math.min(...days)) : null },
                _max: { day: days.length ? new Date(Math.max(...days)) : null },
            });
        }),
        findFirst: jest.fn(({ where }: { where: { day: { lte: Date } } }) =>
            Promise.resolve(
                [...rows]
                    .sort((a, b) => b.day.getTime() - a.day.getTime())
                    .find((r) => r.day <= where.day.lte) ?? null,
            ),
        ),
        findMany: jest.fn(
            ({ where }: { where: { day?: Date; productId?: number } }) =>
                Promise.resolve(
                    rows.filter((r) =>
                        where.day
                            ? r.day.getTime() === where.day.getTime()
                            : r.productId === where.productId,
                    ),
                ),
        ),
    };
    const names = [
        { id: 1, name: 'Silver Maple 1oz' },
        { id: 2, name: 'Gold Bar 1oz' },
    ];
    const product = {
        findMany: jest.fn(() => Promise.resolve(names)),
        findUnique: jest.fn(({ where }: { where: { id: number } }) =>
            Promise.resolve(names.find((n) => n.id === where.id) ?? null),
        ),
    };
    return new PriceHistoryService({
        productPriceSnapshot,
        product,
    } as unknown as PrismaService);
}

describe('PriceHistoryService', () => {
    it('returns the figures exactly as recorded, by metal then name', async () => {
        const result = await build().onDate('2026-12-01');
        expect(result.day).toBe('2026-12-01');
        expect(result.products.map((p) => p.name)).toEqual([
            'Gold Bar 1oz',
            'Silver Maple 1oz',
        ]);
        expect(result.products[1]).toEqual({
            productId: 1,
            name: 'Silver Maple 1oz',
            metalType: 'SILVER',
            priceEur: 100.55,
            buybackEur: 90.1,
            spotEur: 80.123456,
        });
    });

    it('falls back to the closest earlier day and says which day it used', async () => {
        const result = await build().onDate('2026-12-02');
        expect(result).toMatchObject({
            requested: '2026-12-02',
            day: '2026-12-01',
            firstDay: '2026-12-01',
            lastDay: '2026-12-03',
        });
    });

    it('gives the latest day when no date is asked for', async () => {
        const result = await build().onDate();
        expect(result.day).toBe('2026-12-03');
        expect(result.products).toHaveLength(1);
    });

    it('has nothing to show before the first record, or with no record at all', async () => {
        const early = await build().onDate('2026-11-30');
        expect(early.day).toBeNull();
        expect(early.products).toEqual([]);
        const empty = await build([]).onDate();
        expect(empty).toMatchObject({
            day: null,
            firstDay: null,
            products: [],
        });
    });

    it("lists one product's days, oldest first", async () => {
        const history = await build().forProduct(1);
        expect(history.name).toBe('Silver Maple 1oz');
        expect(history.points.map((p) => [p.day, p.priceEur])).toEqual([
            ['2026-12-01', 100.55],
            ['2026-12-03', 101],
        ]);
    });

    it('refuses an unknown product', async () => {
        await expect(build().forProduct(9)).rejects.toThrow(NotFoundException);
    });
});

describe('price history access and query', () => {
    it('needs the Analytics page and the market permission', () => {
        expect(
            Reflect.getMetadata(PERMISSION_KEY, PriceHistoryController),
        ).toEqual('page.analytics');
        for (const route of ['onDate', 'forProduct'] as const) {
            const handler = PriceHistoryController.prototype[route];
            expect(Reflect.getMetadata(PERMISSION_KEY, handler)).toEqual(
                'analytics.market',
            );
            expect(
                Reflect.getMetadata(ANY_PERMISSION_KEY, handler),
            ).toBeUndefined();
        }
    });

    it('accepts a real date or none, and refuses anything else', () => {
        expect(PriceOnDateQuerySchema.safeParse({}).success).toBe(true);
        expect(
            PriceOnDateQuerySchema.safeParse({ date: '2026-02-28' }).success,
        ).toBe(true);
        for (const date of ['2026-02-30', '28/02/2026', '']) {
            expect(PriceOnDateQuerySchema.safeParse({ date }).success).toBe(
                false,
            );
        }
    });
});
