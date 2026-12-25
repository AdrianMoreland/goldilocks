import { Injectable, NotFoundException } from '@nestjs/common';
import type { MarketEvent, MarketEventInput } from '@goldilocks/shared-types';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';

const ACTION = 'market-event';
/** The most rows one read returns: years of hand-typed events. The newest dates are the ones kept. */
const LIMIT = 500;

interface Row {
    id: number;
    date: Date;
    title: string;
    note: string;
    createdBy: string;
}

const toDto = (row: Row): MarketEvent => ({
    id: row.id,
    date: row.date.toISOString().slice(0, 10),
    title: row.title,
    note: row.note,
    createdBy: row.createdBy,
});

@Injectable()
export class MarketEventsService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditLogService,
    ) {}

    /** Oldest first. */
    async list(): Promise<MarketEvent[]> {
        const rows = await this.prisma.marketEvent.findMany({
            orderBy: [{ date: 'desc' }, { id: 'desc' }],
            take: LIMIT,
        });
        return rows.reverse().map(toDto);
    }

    async create(input: MarketEventInput, actor: string): Promise<MarketEvent> {
        const row = await this.prisma.$transaction(async (tx) => {
            const created = await tx.marketEvent.create({
                data: {
                    date: new Date(`${input.date}T00:00:00Z`),
                    title: input.title,
                    note: input.note,
                    createdBy: actor,
                },
            });
            await this.audit.record(
                actor,
                ACTION,
                `added #${created.id} on ${input.date}: ${input.title}`,
                tx,
            );
            return created;
        });
        return toDto(row);
    }

    /** The audit log keeps what was removed, enough to type it back in. */
    async remove(id: number, actor: string): Promise<void> {
        await this.prisma.$transaction(async (tx) => {
            const existing = await tx.marketEvent.findUnique({
                where: { id },
            });
            if (!existing) throw new NotFoundException('Event not found');
            await tx.marketEvent.delete({ where: { id } });
            await this.audit.record(
                actor,
                ACTION,
                `removed #${id}, was ${JSON.stringify(toDto(existing))}`,
                tx,
            );
        });
    }
}
