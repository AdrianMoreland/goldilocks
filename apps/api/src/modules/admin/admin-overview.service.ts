import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AdminOverview } from '@goldilocks/shared-types';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AiSettings } from '../ai/ai.settings';
import { startOfDublinDay } from '../ai/dublin-day';
import { QuestionLogService } from '../ai/question-log.service';
import { ErrorLogService } from '../error-log/error-log.service';
import { DbBrowserService } from './db-browser.service';
import { RequestMetricsService } from '../request-metrics/request-metrics.service';
import { SystemHealthService } from './system-health.service';
import { MINUTE_MS } from '../../common/utils/durations';
import { dayWindowStart } from '../../common/utils/date.utils';

// The page polls; one build per minute is plenty and keeps the catalogue/count queries off every request.
const CACHE_MS = MINUTE_MS;

/** Assembles the Overview tab's one payload, so the page makes a single request and every panel shows the same moment. */
@Injectable()
export class AdminOverviewService {
    constructor(
        private readonly config: ConfigService,
        private readonly prisma: PrismaService,
        private readonly health: SystemHealthService,
        private readonly metrics: RequestMetricsService,
        private readonly db: DbBrowserService,
        private readonly errorLog: ErrorLogService,
        private readonly aiSettings: AiSettings,
        private readonly questionLog: QuestionLogService,
    ) {}

    /** Today's assistant spend against its daily limit; null when the log can't be read. */
    private async aiSpend(): Promise<AdminOverview['aiSpend']> {
        try {
            const micros = await this.questionLog.spentSince(
                startOfDublinDay(new Date()),
            );
            return {
                spentUsd: micros / 1_000_000,
                dailyLimitUsd: this.aiSettings.dailyBudgetUsd,
            };
        } catch {
            return null;
        }
    }

    private cached: { at: number; value: Promise<AdminOverview> } | null = null;

    build(): Promise<AdminOverview> {
        const now = Date.now();
        if (this.cached && now - this.cached.at < CACHE_MS) {
            return this.cached.value;
        }
        const value = this.compute();
        this.cached = { at: now, value };
        // Never cache a failure.
        value.catch(() => {
            if (this.cached?.value === value) this.cached = null;
        });
        return value;
    }

    private async compute(): Promise<AdminOverview> {
        const since = dayWindowStart(1);
        const [
            health,
            traffic,
            tables,
            databaseBytes,
            roles,
            activeUsers,
            errors,
            aiSpend,
        ] = await Promise.all([
            this.health.check(),
            this.metrics.getLastDay(),
            this.db.listTables(),
            this.db.databaseBytes(),
            this.prisma.user.groupBy({ by: ['role'], _count: { _all: true } }),
            this.prisma.user.count({ where: { lastLoginAt: { gte: since } } }),
            this.errorLog.getRecent(500),
            this.aiSpend(),
        ]);

        const errorCounts = new Map<string, number>();
        for (const entry of errors.entries) {
            if (Date.parse(entry.at) < since.getTime()) continue;
            errorCounts.set(entry.kind, (errorCounts.get(entry.kind) ?? 0) + 1);
        }

        return {
            generatedAt: new Date().toISOString(),
            uptimeSeconds: Math.round(process.uptime()),
            nodeVersion: process.version,
            environment: this.config.get<string>('NODE_ENV', 'development'),
            aiEnabled: this.config.get<string>('AI_ENABLED') === 'true',
            aiSpend,
            health,
            metricsAvailable: traffic !== null,
            hours: traffic?.hours ?? [],
            topRoutes: traffic?.topRoutes ?? [],
            databaseBytes,
            tables: tables
                .map((t) => ({ name: t.name, bytes: t.bytes, rows: t.rows }))
                .sort((a, b) => b.bytes - a.bytes),
            usersByRole: roles.map((r) => ({
                role: r.role,
                count: r._count._all,
            })),
            activeUsers,
            errorsByKind: [...errorCounts.entries()].map(([kind, count]) => ({
                kind,
                count,
            })),
        };
    }
}
