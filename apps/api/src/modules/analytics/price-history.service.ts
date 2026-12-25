import { Injectable, NotFoundException } from '@nestjs/common';
import type {
    PriceOnDate,
    ProductPriceHistory,
    RecordedPrice,
} from '@goldilocks/shared-types';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

interface Amounts {
    sellPriceEur: unknown;
    buyPriceEur: unknown;
    spotEur: unknown;
}

// The figures as recorded: nothing is recalculated or rounded here.
const recorded = (r: Amounts): RecordedPrice => ({
    priceEur: Number(r.sellPriceEur),
    buybackEur: Number(r.buyPriceEur),
    spotEur: Number(r.spotEur),
});

/** Read-only look-up of the daily price record that PriceSnapshotService writes. */
@Injectable()
export class PriceHistoryService {
    constructor(private readonly prisma: PrismaService) {}

    async onDate(date?: string): Promise<PriceOnDate> {
        const table = this.prisma.productPriceSnapshot;
        const { _min, _max } = await table.aggregate({
            _min: { day: true },
            _max: { day: true },
        });
        const firstDay = _min.day ? isoDay(_min.day) : null;
        const lastDay = _max.day ? isoDay(_max.day) : null;

        // No record on the date itself (weekend outage, today before the run): the closest earlier day.
        const found = date
            ? await table.findFirst({
                  where: { day: { lte: new Date(`${date}T00:00:00Z`) } },
                  orderBy: { day: 'desc' },
                  select: { day: true },
              })
            : null;
        const day = date ? (found?.day ?? null) : _max.day;

        const rows = day
            ? await table.findMany({ where: { day } })
            : ([] as never[]);
        const names = await this.namesOf(rows.map((r) => r.productId));

        return {
            requested: date ?? null,
            day: day ? isoDay(day) : null,
            firstDay,
            lastDay,
            products: rows
                .map((r) => ({
                    productId: r.productId,
                    name: names.get(r.productId) ?? `Product ${r.productId}`,
                    metalType: r.metalType,
                    ...recorded(r),
                }))
                .sort(
                    (a, b) =>
                        a.metalType.localeCompare(b.metalType) ||
                        a.name.localeCompare(b.name),
                ),
        };
    }

    async forProduct(productId: number): Promise<ProductPriceHistory> {
        const [product, rows] = await Promise.all([
            this.prisma.product.findUnique({
                where: { id: productId },
                select: { name: true },
            }),
            this.prisma.productPriceSnapshot.findMany({
                where: { productId },
                orderBy: { day: 'asc' },
            }),
        ]);
        if (!product) throw new NotFoundException('Product not found');
        return {
            productId,
            name: product.name,
            points: rows.map((r) => ({ day: isoDay(r.day), ...recorded(r) })),
        };
    }

    // The record has no relation to Product, and a product removed since still keeps its name here.
    private async namesOf(ids: number[]): Promise<Map<number, string>> {
        if (ids.length === 0) return new Map();
        const products = await this.prisma.product.findMany({
            where: { id: { in: ids } },
            select: { id: true, name: true },
        });
        return new Map(products.map((p) => [p.id, p.name]));
    }
}
