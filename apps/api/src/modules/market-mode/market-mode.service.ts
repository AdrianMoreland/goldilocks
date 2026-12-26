import { Injectable } from '@nestjs/common';
import {
    ADJUSTMENT_GROUPS,
    DEFAULT_ADJUSTMENTS,
    type AdjustmentGroup,
    type GroupAdjustment,
    type MarketAdjustments,
    type MarketModeState,
    type UpdateMarketAdjustmentsRequest,
    type UpdateMarketModeRequest,
} from '@goldilocks/shared-types';
import type { MarketAdjustment } from '../../../prisma/generated/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';

/** The one row that holds the shared mode. */
const ROW_ID = 1;

const STANDARD: MarketModeState = {
    weekend: false,
    volatile: false,
    shortage: false,
    updatedBy: null,
    updatedAt: null,
};

function label(state: UpdateMarketModeRequest): string {
    const on = (['weekend', 'volatile', 'shortage'] as const).filter(
        (mode) => state[mode],
    );
    return on.length === 0 ? 'standard' : on.join(' + ');
}

const FIELDS = Object.keys(
    DEFAULT_ADJUSTMENTS.GOLD,
) as (keyof GroupAdjustment)[];

const FIELD_LABELS: Record<keyof GroupAdjustment, string> = {
    wkdBuy: 'weekend buyback',
    wkdSell: 'weekend price',
    volBuy: 'volatile buyback',
    volSell: 'volatile price',
    shortageBuyReduction: 'shortage buyback discount cut',
    shortageSellIncrease: 'shortage price premium rise',
};

const percent = (fraction: number) => `${Number((fraction * 100).toFixed(4))}%`;

/** The stored rows over the defaults, so a group nobody has changed still has its figures. */
function toAdjustments(rows: MarketAdjustment[]): MarketAdjustments {
    const groups = {} as Record<AdjustmentGroup, GroupAdjustment>;
    for (const group of ADJUSTMENT_GROUPS) {
        const row = rows.find((r) => r.metalGroup === group);
        groups[group] = { ...DEFAULT_ADJUSTMENTS[group] };
        if (row)
            for (const field of FIELDS)
                groups[group][field] = Number(row[field]);
    }
    const latest = [...rows].sort(
        (a, b) => b.updatedAt.getTime() - a.updatedAt.getTime(),
    )[0];
    return {
        groups,
        updatedBy: latest?.updatedBy ?? null,
        updatedAt: latest?.updatedAt.toISOString() ?? null,
    };
}

function actorName(actor: {
    firstName: string;
    lastName: string;
    email: string;
}): string {
    return `${actor.firstName} ${actor.lastName}`.trim() || actor.email;
}

@Injectable()
export class MarketModeService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditLogService,
    ) {}

    /** No row yet means nobody has ever set a mode: Standard. */
    async get(): Promise<MarketModeState> {
        const row = await this.prisma.marketModeState.findUnique({
            where: { id: ROW_ID },
        });
        if (!row) return STANDARD;
        return {
            weekend: row.weekend,
            volatile: row.volatile,
            shortage: row.shortage,
            updatedBy: row.updatedBy,
            updatedAt: row.updatedAt.toISOString(),
        };
    }

    async set(
        next: UpdateMarketModeRequest,
        actor: { firstName: string; lastName: string; email: string },
    ): Promise<MarketModeState> {
        const name = actorName(actor);
        const data = {
            weekend: next.weekend,
            volatile: next.volatile,
            shortage: next.shortage,
            updatedBy: name,
        };
        // Read, write and audit share one transaction so the "before" in the entry is the state
        // that was actually replaced, and no change exists without its entry.
        const row = await this.prisma.$transaction(async (tx) => {
            const previous = await tx.marketModeState.findUnique({
                where: { id: ROW_ID },
            });
            const saved = await tx.marketModeState.upsert({
                where: { id: ROW_ID },
                create: { id: ROW_ID, ...data },
                update: data,
            });
            await this.audit.record(
                actor.email,
                'market-mode',
                `${label(previous ?? STANDARD)} → ${label(next)}`,
                tx,
            );
            return saved;
        });
        return {
            weekend: row.weekend,
            volatile: row.volatile,
            shortage: row.shortage,
            updatedBy: row.updatedBy,
            updatedAt: row.updatedAt.toISOString(),
        };
    }

    async getAdjustments(): Promise<MarketAdjustments> {
        return toAdjustments(await this.prisma.marketAdjustment.findMany());
    }

    /** Changes only the figures sent, and audits each one that differs from what was there. */
    async setAdjustments(
        next: UpdateMarketAdjustmentsRequest,
        actor: { firstName: string; lastName: string; email: string },
    ): Promise<MarketAdjustments> {
        const name = actorName(actor);
        return this.prisma.$transaction(async (tx) => {
            const before = toAdjustments(await tx.marketAdjustment.findMany());
            const entries: string[] = [];
            for (const group of ADJUSTMENT_GROUPS) {
                const changed: Partial<GroupAdjustment> = {};
                for (const field of FIELDS) {
                    const value = next[group]?.[field];
                    const old = before.groups[group][field];
                    // The column keeps six decimals; compare what would actually be stored.
                    if (
                        value === undefined ||
                        value.toFixed(6) === old.toFixed(6)
                    )
                        continue;
                    changed[field] = value;
                    entries.push(
                        `${group} ${FIELD_LABELS[field]} ${percent(old)} → ${percent(value)}`,
                    );
                }
                if (Object.keys(changed).length === 0) continue;
                await tx.marketAdjustment.upsert({
                    where: { metalGroup: group },
                    create: {
                        metalGroup: group,
                        ...before.groups[group],
                        ...changed,
                        updatedBy: name,
                    },
                    update: { ...changed, updatedBy: name },
                });
            }
            if (entries.length === 0) return before;
            await this.audit.record(
                actor.email,
                'market-adjustments',
                entries.join(', '),
                tx,
            );
            return toAdjustments(await tx.marketAdjustment.findMany());
        });
    }
}
