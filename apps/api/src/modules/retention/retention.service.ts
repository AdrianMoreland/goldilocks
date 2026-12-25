import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { NOTEBOOK_RETENTION_MONTHS } from '@goldilocks/shared-types';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { dayWindowStart } from '../../common/utils/date.utils';

const BATCH = 1000;
const MAX_BATCHES = 50;

/** Reads a whole-number env var, falling back to `fallback` when unset or invalid. */
function days(name: string, fallback: number): number {
    const n = Number(process.env[name]);
    return Number.isInteger(n) && n >= 0 ? n : fallback;
}

type Pruner = {
    findMany(args: {
        where: object;
        select: { id: true };
        take: number;
    }): Promise<{ id: number | bigint }[]>;
    deleteMany(args: {
        where: { id: { in: (number | bigint)[] } };
    }): Promise<{ count: number }>;
};

/**
 * Prunes tables that would otherwise grow for ever, once a day off-peak.
 * - fetch_attempts: RETENTION_FETCH_ATTEMPTS_DAYS (default 60)
 * - health_checks: RETENTION_HEALTH_CHECKS_DAYS (default 30)
 * - notifications: only READ ones, RETENTION_NOTIFICATIONS_DAYS after being read (default 90); unread are kept
 * - audit_log: a compliance trail, so NEVER trimmed unless RETENTION_AUDIT_LOG_DAYS is set (default off; 0 = off)
 * - notebook notes: NOTEBOOK_RETENTION_MONTHS after their last change, with their to-dos and quotes; contacts left
 *   without a note go with them. Fixed, not configurable: it is what was decided for customer details.
 * Deletes run in bounded batches by id; safe with several instances (deleting an already-deleted id is a no-op).
 */
@Injectable()
export class RetentionService {
    private readonly logger = new Logger(RetentionService.name);

    constructor(private readonly prisma: PrismaService) {}

    @Cron('15 3 * * *')
    async purge(now = new Date()): Promise<void> {
        const jobs: [string, string, () => Promise<number>][] = [];
        const fetchDays = days('RETENTION_FETCH_ATTEMPTS_DAYS', 60);
        const healthDays = days('RETENTION_HEALTH_CHECKS_DAYS', 30);
        const notifDays = days('RETENTION_NOTIFICATIONS_DAYS', 90);
        const auditDays = days('RETENTION_AUDIT_LOG_DAYS', 0);
        const cutoff = (d: number) => dayWindowStart(d, now);

        if (fetchDays > 0) {
            jobs.push([
                'fetch_attempts',
                `${fetchDays} days`,
                () =>
                    this.prune(this.prisma.fetchAttempt as unknown as Pruner, {
                        attemptedAt: { lt: cutoff(fetchDays) },
                    }),
            ]);
        }
        if (healthDays > 0) {
            jobs.push([
                'health_checks',
                `${healthDays} days`,
                () =>
                    this.prune(this.prisma.healthCheck as unknown as Pruner, {
                        checkedAt: { lt: cutoff(healthDays) },
                    }),
            ]);
        }
        if (notifDays > 0) {
            jobs.push([
                'notifications',
                `${notifDays} days`,
                () =>
                    this.prune(this.prisma.notification as unknown as Pruner, {
                        readAt: { not: null, lt: cutoff(notifDays) },
                    }),
            ]);
        }
        if (auditDays > 0) {
            jobs.push([
                'audit_log',
                `${auditDays} days`,
                () =>
                    this.prune(this.prisma.auditLog as unknown as Pruner, {
                        at: { lt: cutoff(auditDays) },
                    }),
            ]);
        }

        const notebookCutoff = new Date(now);
        notebookCutoff.setUTCMonth(
            notebookCutoff.getUTCMonth() - NOTEBOOK_RETENTION_MONTHS,
        );
        const notebookAge = `${NOTEBOOK_RETENTION_MONTHS} months`;
        jobs.push(
            [
                'notebook_notes',
                notebookAge,
                () =>
                    this.prune(this.prisma.notebookNote as unknown as Pruner, {
                        updatedAt: { lt: notebookCutoff },
                    }),
            ],
            [
                'notebook_contacts',
                notebookAge,
                () =>
                    this.prune(
                        this.prisma.notebookContact as unknown as Pruner,
                        { notes: { none: {} } },
                    ),
            ],
        );

        for (const [table, age, run] of jobs) {
            try {
                const count = await run();
                if (count) {
                    this.logger.log(
                        `Pruned ${count} ${table} row(s) older than ${age}.`,
                    );
                }
            } catch (error) {
                this.logger.warn(
                    `Pruning ${table} failed: ${error instanceof Error ? error.message : String(error)}`,
                );
            }
        }
    }

    private async prune(model: Pruner, where: object): Promise<number> {
        let total = 0;
        for (let i = 0; i < MAX_BATCHES; i++) {
            const rows = await model.findMany({
                where,
                select: { id: true },
                take: BATCH,
            });
            if (rows.length === 0) break;
            const { count } = await model.deleteMany({
                where: { id: { in: rows.map((r) => r.id) } },
            });
            total += count;
            if (rows.length < BATCH) break;
        }
        return total;
    }
}
