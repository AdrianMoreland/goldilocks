import { Injectable, NotFoundException } from '@nestjs/common';
import type {
    TradesheetLot,
    TradesheetLotDetail,
    TradesheetLotsList,
    TradesheetLotsQuery,
    TradesheetSale,
    TradesheetSalesList,
    TradesheetSalesQuery,
} from '@goldilocks/shared-types';
import type { Prisma } from '../../../prisma/generated/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { soldMismatch } from './tradesheet-allocation';

const SALE_SELECT = {
    id: true,
    reference: true,
    metal: true,
    branchCode: true,
    client: true,
    date: true,
    qty: true,
    productText: true,
    state: true,
    cptyRaw: true,
    lotKey: true,
    missingFromImport: true,
    lot: {
        select: {
            id: true,
            reference: true,
            qty: true,
            allocatedQty: true,
        },
    },
} satisfies Prisma.TradeSelect;

const LOT_SELECT = {
    id: true,
    reference: true,
    occurrence: true,
    metal: true,
    branchCode: true,
    client: true,
    received: true,
    qty: true,
    productText: true,
    allocatedQty: true,
    commentsRaw: true,
    commentSoldQty: true,
    missingFromImport: true,
} satisfies Prisma.PurchaseLotSelect;

type SaleRecord = Prisma.TradeGetPayload<{ select: typeof SALE_SELECT }>;
type LotRecord = Prisma.PurchaseLotGetPayload<{ select: typeof LOT_SELECT }>;

const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

/** Items left of a lot, never below zero. Null when the sheet gives no quantity. */
const leftOf = (qty: number | null, sold: number) =>
    qty === null ? null : Math.max(0, qty - sold);

function toSale(t: SaleRecord): TradesheetSale {
    return {
        id: t.id,
        reference: t.reference,
        metal: t.metal,
        branchCode: t.branchCode,
        client: t.client,
        date: day(t.date),
        qty: t.qty,
        product: t.productText,
        state: t.state,
        cpty: t.cptyRaw,
        lotKey: t.lotKey,
        lot: t.lot
            ? {
                  id: t.lot.id,
                  reference: t.lot.reference,
                  qty: t.lot.qty,
                  left: leftOf(t.lot.qty, t.lot.allocatedQty),
              }
            : null,
        missingFromImport: t.missingFromImport,
    };
}

function toLot(l: LotRecord): TradesheetLot {
    // Sales are linked to the first row of a repeated reference, so a repeat's own stock is unknown.
    const repeat = l.occurrence > 1;
    return {
        id: l.id,
        reference: l.reference,
        metal: l.metal,
        branchCode: l.branchCode,
        client: l.client,
        received: day(l.received),
        qty: l.qty,
        product: l.productText,
        sold: l.allocatedQty,
        left: repeat ? null : leftOf(l.qty, l.allocatedQty),
        overBy: l.qty === null ? 0 : Math.max(0, l.allocatedQty - l.qty),
        comment: l.commentsRaw,
        commentSold: l.commentSoldQty,
        disagrees: !repeat && soldMismatch(l, l.allocatedQty),
        repeat,
        missingFromImport: l.missingFromImport,
    };
}

const contains = (q: string) => ({ contains: q, mode: 'insensitive' as const });

/** Read-only views over what the tradesheet import stored. */
@Injectable()
export class TradesheetBrowseService {
    constructor(private readonly prisma: PrismaService) {}

    async sales(query: TradesheetSalesQuery): Promise<TradesheetSalesList> {
        const { q, metal, offset = 0, limit = 50 } = query;
        const where: Prisma.TradeWhereInput = {
            ...(metal && { metal }),
            ...(q && {
                OR: [
                    { reference: contains(q) },
                    { client: contains(q) },
                    { productText: contains(q) },
                ],
            }),
        };
        const [total, rows] = await Promise.all([
            this.prisma.trade.count({ where }),
            this.prisma.trade.findMany({
                where,
                orderBy: [
                    { date: { sort: 'desc', nulls: 'last' } },
                    { id: 'desc' },
                ],
                skip: offset,
                take: limit,
                select: SALE_SELECT,
            }),
        ]);
        return { total, rows: rows.map(toSale) };
    }

    async lots(query: TradesheetLotsQuery): Promise<TradesheetLotsList> {
        const { q, metal, view = 'ALL', offset = 0, limit = 50 } = query;
        // "Left" and "disagrees" compare two columns, so the matching lots are read once and filtered here.
        const all = (
            await this.prisma.purchaseLot.findMany({
                where: {
                    ...(metal && { metal }),
                    ...(q && {
                        OR: [
                            { reference: contains(q) },
                            { client: contains(q) },
                            { productText: contains(q) },
                        ],
                    }),
                },
                orderBy: [
                    { received: { sort: 'desc', nulls: 'last' } },
                    { id: 'desc' },
                ],
                select: LOT_SELECT,
            })
        ).map(toLot);

        const review = all.filter((l) => l.disagrees);
        let shown = all;
        if (view === 'IN_STOCK')
            shown = all.filter(
                (l) => !l.missingFromImport && (l.left ?? 0) > 0,
            );
        // Lots whose comment gives a figure come first: there are two numbers to compare.
        if (view === 'REVIEW')
            shown = [...review].sort(
                (a, b) =>
                    Number(a.commentSold === null) -
                    Number(b.commentSold === null),
            );
        return {
            total: shown.length,
            reviewTotal: review.length,
            rows: shown.slice(offset, offset + limit),
        };
    }

    /** One lot with every sale counted against it. */
    async lot(id: number): Promise<TradesheetLotDetail> {
        const lot = await this.prisma.purchaseLot.findUnique({
            where: { id },
            select: LOT_SELECT,
        });
        if (!lot) throw new NotFoundException('Purchase lot not found.');
        const sales = await this.prisma.trade.findMany({
            where: { lotId: id },
            orderBy: [{ date: { sort: 'asc', nulls: 'last' } }, { id: 'asc' }],
            select: SALE_SELECT,
        });
        return { lot: toLot(lot), sales: sales.map(toSale) };
    }
}
