import { Injectable } from '@nestjs/common';
import {
    capabilitiesFor,
    collectionStage,
    type HistoricSpot,
    type MetalType,
    type MorningBrief,
    type MorningSpot,
    type PermissionKey,
} from '@goldilocks/shared-types';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { ALL_METALS, enrichSpotPrices } from '../../common/utils/pricing.util';
import { toRawMetalSpotPrice } from '../../common/utils/prisma-mappers';
import type { RequestWithUser } from '../../common/guards/jwt-auth.guard';
import { dublinMidnight } from '../market-data/intraday-spot.service';
import { HistoricSpotService } from '../metals/historic-spot.service';
import { NewsService } from '../news/news.service';
import { NotebookService } from '../notebook/notebook.service';
import { CollectionsService } from '../orders/collections.service';
import { OrdersService } from '../orders/orders.service';
import { SheetTasksService } from '../orders/sheet-tasks.service';
import { PermissionsService } from '../permissions/permissions.service';

const HEADLINES = 6;
const LIST_ROWS = 10;
const DAY_MS = 24 * 60 * 60_000;

type User = RequestWithUser['user'];

/**
 * Gathers what other pages already show, for one person, without writing anything. A part is only read when the person
 * holds the permission (and branch capability) its own page needs.
 */
@Injectable()
export class MorningBriefService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly permissions: PermissionsService,
        private readonly historic: HistoricSpotService,
        private readonly news: NewsService,
        private readonly orders: OrdersService,
        private readonly collections: CollectionsService,
        private readonly sheetTasks: SheetTasksService,
        private readonly notebook: NotebookService,
    ) {}

    async brief(user: User, now = new Date()): Promise<MorningBrief> {
        const held = new Set<PermissionKey>(
            await this.permissions.forUser(user),
        );
        const { pricingWorkbook } = capabilitiesFor({
            branchRegion: user.branch?.region ?? null,
            admin: user.admin,
        });
        const [spot, news, collections, sheetTasks, todos] = await Promise.all([
            pricingWorkbook && held.has('page.dashboard') ? this.spot() : null,
            held.has('page.news') ? this.headlines() : null,
            held.has('page.orders') ? this.ready() : null,
            held.has('page.orders') ? this.openSheetTasks() : null,
            held.has('page.notebook') ? this.dueTodos(user, now) : null,
        ]);
        return {
            asOf: now.toISOString(),
            spot,
            news,
            collections,
            sheetTasks,
            todos,
        };
    }

    /**
     * Stored prices only: never MetalsProvider, which can call the paid vendor. The move is worked out the same way
     * as on the dashboard.
     */
    private async spot(): Promise<MorningSpot[]> {
        const [rows, history] = await Promise.all([
            Promise.all(
                ALL_METALS.map((metalType) =>
                    this.prisma.metalSpotPrice.findFirst({
                        where: { metalType },
                        orderBy: { timestamp: 'desc' },
                    }),
                ),
            ),
            this.historic.getHistoricSpots(),
        ]);
        const closes = new Map<MetalType, HistoricSpot>();
        for (const h of history) {
            const current = closes.get(h.metalType);
            if (
                !current ||
                Date.parse(h.timestamp) > Date.parse(current.timestamp)
            )
                closes.set(h.metalType, h);
        }
        const raw = rows.flatMap((row) =>
            row && Number(row.priceEur) > 0 ? [toRawMetalSpotPrice(row)] : [],
        );
        return enrichSpotPrices(raw, closes).map((s) => {
            const close = closes.get(s.metalType);
            // A close is stamped at the start of its day, so only a price from a later day has moved since it.
            const moved =
                !!close &&
                close.priceEur > 0 &&
                Date.parse(s.timestamp) >= Date.parse(close.timestamp) + DAY_MS;
            return {
                metalType: s.metalType,
                priceEur: s.priceEur,
                asOf: s.timestamp,
                closeDate: close ? close.timestamp.slice(0, 10) : null,
                change: moved ? s.change : null,
                changePercent: moved ? s.changePercent : null,
            };
        });
    }

    private async headlines() {
        return (await this.news.list()).items.slice(0, HEADLINES);
    }

    private async ready() {
        const [{ rows }, checks] = await Promise.all([
            this.orders.list({ queue: 'all' }),
            this.collections.list(),
        ]);
        // Longest waiting first, as on the collections board; the order list arrives newest first.
        const ready = rows
            .filter((r) => collectionStage(r) === 'READY')
            .sort(
                (a, b) =>
                    (a.date ?? '').localeCompare(b.date ?? '') || a.id - b.id,
            );
        return {
            total: ready.length,
            coming: rows.filter((r) => collectionStage(r) === 'COMING').length,
            rows: ready.slice(0, LIST_ROWS).map((r) => ({
                id: r.id,
                reference: r.reference,
                client: r.client,
                product: r.product,
                qty: r.qty,
                branchCode: r.branchCode,
                checksDone: checks.filter((c) => c.tradeId === r.id).length,
            })),
        };
    }

    private async openSheetTasks() {
        const open = await this.sheetTasks.list({ status: 'OPEN' });
        return {
            total: open.length,
            rows: open.slice(0, LIST_ROWS).map((t) => ({
                id: t.id,
                reference: t.reference,
                client: t.client,
                sheet: t.sheet,
                what: t.what,
            })),
        };
    }

    private async dueTodos(user: User, now: Date) {
        // Noon-ish of tomorrow, so a 23 or 25 hour day still lands on tomorrow's midnight.
        const tomorrow = dublinMidnight(
            new Date(dublinMidnight(now).getTime() + 1.5 * DAY_MS),
        ).toISOString();
        const { tasks } = await this.notebook.today(user, now);
        return tasks.flatMap((t) =>
            t.dueAt && t.dueAt < tomorrow
                ? [
                      {
                          id: t.id,
                          text: t.text,
                          dueAt: t.dueAt,
                          contactName: t.contactName,
                      },
                  ]
                : [],
        );
    }
}
