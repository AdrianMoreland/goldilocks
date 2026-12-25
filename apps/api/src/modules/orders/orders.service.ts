import {
    BadRequestException,
    Optional,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { NotificationsService } from '../settings/notifications.service';
import {
    ORDER_LIFECYCLE_LABELS,
    allowedSteps,
    deriveOrder,
    isCashOverThreshold,
    isOpenOrder,
    nextAction,
    paidQuoteAction,
    paidQuotes,
    QUOTE_LINK_DAYS,
    sheetTasksForStep,
    type PaidQuote,
    type QuoteCheckRow,
    type OrderDetail,
    type OrderEvent,
    type OrderListQuery,
    type OrderListResponse,
    type OrderRow,
    type OrderStep,
    type RecordStepRequest,
    type SheetTask,
} from '@goldilocks/shared-types';
import type { Prisma } from '../../../prisma/generated/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import { dayWindowStart } from '../../common/utils/date.utils';
import { addStockAdvice } from './order-stock-advice';

/** How far back the order list looks. Older sales are history, not work to do. */
const WINDOW_DAYS = 120;
const MAX_ROWS = 500;

const tradeInclude = {
    events: { orderBy: { id: 'asc' } },
    tasks: { orderBy: { id: 'asc' } },
} satisfies Prisma.TradeInclude;
type TradeWithSteps = Prisma.TradeGetPayload<{ include: typeof tradeInclude }>;

/** The list needs only the columns and the step/status of children that a row shows or derives from. */
const listSelect = {
    id: true,
    reference: true,
    client: true,
    branchCode: true,
    metal: true,
    qty: true,
    productText: true,
    date: true,
    receipt: true,
    totalPrice: true,
    cptyRaw: true,
    cptyKind: true,
    collected: true,
    lotId: true,
    supplierInvoice: true,
    customerId: true,
    productId: true,
    events: { select: { step: true }, orderBy: { id: 'asc' } },
    tasks: { select: { status: true } },
} satisfies Prisma.TradeSelect;
type TradeListed = Prisma.TradeGetPayload<{ select: typeof listSelect }>;

const iso = (d: Date) => d.toISOString();
const dateOnly = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
const num = (v: Prisma.Decimal | null) => (v === null ? null : Number(v));

export const toSheetTask = (t: TradeWithSteps['tasks'][number]): SheetTask => ({
    id: t.id,
    tradeId: t.tradeId,
    reference: t.reference,
    client: t.client,
    sheet: t.sheet as SheetTask['sheet'],
    what: t.what,
    value: t.value,
    check: t.check,
    status: t.status,
    createdAt: iso(t.createdAt),
    createdBy: t.createdBy,
    closedAt: t.closedAt ? iso(t.closedAt) : null,
    closedBy: t.closedBy,
    closedVia: t.closedVia,
});

const toQuoteCheckRow = (t: TradeListed | TradeWithSteps): QuoteCheckRow => ({
    id: t.id,
    reference: t.reference,
    client: t.client,
    customerId: t.customerId,
    productId: t.productId,
    productText: t.productText,
    date: dateOnly(t.date),
    quoteOnly: t.cptyKind === 'QUOTE_ONLY',
    receipt: num(t.receipt),
    collected: t.collected,
});

/** Puts a quote that looks paid in its queue, with a check as its next action. */
const flagPaidQuote = (row: OrderRow, paid: Map<number, PaidQuote>) => {
    const hit = paid.get(row.id);
    if (hit === undefined) return;
    row.queues = [...row.queues, 'paidquote'];
    row.nextAction = paidQuoteAction(hit);
};

const toEvent = (e: TradeWithSteps['events'][number]): OrderEvent => ({
    id: e.id,
    step: e.step,
    by: e.by,
    at: iso(e.at),
    note: e.note,
});

/**
 * Orders as staff see them: one row per tradesheet sale, with the lifecycle derived from what the tradesheet shows
 * plus the steps recorded here. Imported trades are never changed; a recorded step only adds an event and the sheet
 * tasks that go with it.
 */
@Injectable()
export class OrdersService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditLogService,
        @Optional() private readonly notifications?: NotificationsService,
    ) {}

    private facts(t: TradeListed | TradeWithSteps) {
        return deriveOrder({
            cptyKind: t.cptyKind,
            collected: t.collected,
            hasLot: t.lotId !== null,
            supplierInvoice: t.supplierInvoice,
            cptyRaw: t.cptyRaw,
            steps: (
                t.events as { step: TradeWithSteps['events'][number]['step'] }[]
            ).map((e) => e.step),
            // Filled in once the BC "Orders Awaiting Collection" report is imported.
            bcOpen: null,
        });
    }

    private toRow(t: TradeListed | TradeWithSteps): OrderRow {
        const d = this.facts(t);
        return {
            id: t.id,
            reference: t.reference,
            client: t.client,
            branchCode: t.branchCode,
            metal: t.metal,
            qty: t.qty,
            product: t.productText,
            date: dateOnly(t.date),
            amount: num(t.receipt) ?? num(t.totalPrice),
            cpty: t.cptyRaw,
            supplierInvoice: t.supplierInvoice,
            lifecycle: d.lifecycle,
            source: d.source,
            queues: d.queues,
            nextAction: nextAction(d.lifecycle, d.source, d.queues),
            openTasks: t.tasks.filter((x) => x.status === 'OPEN').length,
        };
    }

    async list(query: OrderListQuery): Promise<OrderListResponse> {
        const since = dayWindowStart(WINDOW_DAYS);
        const trades = await this.prisma.trade.findMany({
            where: {
                missingFromImport: false,
                OR: [
                    { date: { gte: since } },
                    { tasks: { some: { status: 'OPEN' } } },
                ],
                ...(query.branch && { branchCode: query.branch.toUpperCase() }),
            },
            select: listSelect,
            orderBy: [{ date: 'desc' }, { id: 'desc' }],
            take: 4000,
        });

        const all = trades.map((t) => ({
            row: this.toRow(t),
            d: this.facts(t),
        }));
        const paid = paidQuotes(trades.map(toQuoteCheckRow));
        for (const { row } of all) flagPaidQuote(row, paid);
        const open = all.filter(({ d }) => isOpenOrder(d, null));
        const counts: Record<string, number> = { all: open.length };
        for (const { row } of all)
            for (const q of row.queues) counts[q] = (counts[q] ?? 0) + 1;

        const needle = query.q?.toLowerCase();
        const queue = query.queue ?? 'all';
        const rows = (
            queue === 'all'
                ? open
                : all.filter(({ row }) => row.queues.includes(queue))
        )
            .map(({ row }) => row)
            .filter(
                (r) =>
                    !needle ||
                    `${r.client} ${r.product} ${r.reference} ${r.cpty ?? ''}`
                        .toLowerCase()
                        .includes(needle),
            )
            .slice(0, MAX_ROWS);
        await addStockAdvice(this.prisma, rows);

        const openTasks = await this.prisma.sheetTask.count({
            where: { status: 'OPEN' },
        });
        return { rows, counts, openTasks, asOf: iso(new Date()) };
    }

    async get(id: number): Promise<OrderDetail> {
        const t = await this.prisma.trade.findUnique({
            where: { id },
            include: tradeInclude,
        });
        if (!t) throw new NotFoundException(`Order ${id} not found`);
        const detail = this.toDetail(t);
        if (t.cptyKind === 'QUOTE_ONLY')
            flagPaidQuote(detail, await this.paidQuoteFor(t));
        await addStockAdvice(this.prisma, [detail]);
        return detail;
    }

    /** Only rows from the quote's day to QUOTE_LINK_DAYS after it can decide whether it looks paid. */
    private async paidQuoteFor(t: TradeWithSteps) {
        const near = t.date
            ? await this.prisma.trade.findMany({
                  where: {
                      missingFromImport: false,
                      date: {
                          gte: t.date,
                          lte: new Date(
                              t.date.getTime() + QUOTE_LINK_DAYS * 86_400_000,
                          ),
                      },
                  },
                  select: listSelect,
              })
            : [];
        return paidQuotes(
            [t, ...near.filter((x) => x.id !== t.id)].map(toQuoteCheckRow),
        );
    }

    private toDetail(t: TradeWithSteps): OrderDetail {
        const d = this.facts(t);
        return {
            ...this.toRow(t),
            events: t.events.map(toEvent),
            tasks: t.tasks.map(toSheetTask),
            allowedSteps: allowedSteps(d.lifecycle, d.source),
            notes: t.notes,
            // "Paid" on the tradesheet holds how it was paid: AIB, CARD, CASH.
            largeCash: isCashOverThreshold(
                t.paid ?? '',
                num(t.receipt) ?? num(t.totalPrice) ?? 0,
            ),
        };
    }

    async recordStep(
        id: number,
        step: OrderStep,
        body: RecordStepRequest,
        actor: string,
    ): Promise<OrderDetail> {
        const t = await this.prisma.trade.findUnique({
            where: { id },
            include: tradeInclude,
        });
        if (!t) throw new NotFoundException(`Order ${id} not found`);
        const d = this.facts(t);
        if (!allowedSteps(d.lifecycle, d.source).includes(step)) {
            throw new BadRequestException(
                `${step} cannot be recorded while the order is ${ORDER_LIFECYCLE_LABELS[d.lifecycle]}`,
            );
        }

        const drafts = sheetTasksForStep(step, {
            client: t.client,
            reference: t.reference,
            product: t.productText,
            qty: t.qty,
            supplierInvoice: body.supplierInvoice ?? t.supplierInvoice,
            pline: body.pline,
            soldComment: body.soldComment,
            serials: body.serials,
            refinery: body.refinery,
            stockChange: body.stockChange,
            date: t.date ? t.date.toISOString().slice(0, 10) : null,
        });

        await this.prisma.$transaction(async (tx) => {
            await tx.orderEvent.create({
                data: { tradeId: id, step, by: actor, note: body.note ?? null },
            });
            if (drafts.length) {
                await tx.sheetTask.createMany({
                    data: drafts.map((x) => ({
                        tradeId: id,
                        reference: t.reference,
                        client: t.client,
                        sheet: x.sheet,
                        what: x.what,
                        value: x.value,
                        check: x.check,
                        createdBy: actor,
                    })),
                });
            }
            await this.audit.record(
                actor,
                'order-step',
                `${t.reference}: ${step} (${drafts.length} sheet task${drafts.length === 1 ? '' : 's'})`,
                tx,
            );
        });
        await this.notifications?.notifyAdmins({
            kind: 'order_step',
            title: `${t.reference} reached ${step.charAt(0)}${step.slice(1).toLowerCase()}`,
            body: `${t.client} · ${t.productText}${t.qty ? ` × ${t.qty}` : ''} (recorded by ${actor})`,
            link: '/orders',
        });
        return this.get(id);
    }
}
