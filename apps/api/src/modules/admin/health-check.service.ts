import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import type {
    FetchAttempt,
    HealthCheckRecord,
    HealthCheckResult,
    HealthCheckStatus,
    HealthDependency,
    HealthDiagnostics,
    HealthFetchHistoryQuery,
    HealthHistoryQuery,
    HealthSnapshot,
    MetalFeed,
    PriceQuota,
    SettingEntry,
} from '@goldilocks/shared-types';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { RedisService } from '../../infrastructure/redis/redis.service';
import { PriceRefreshSchedule } from '../metals/price-refresh-schedule';

const DB_TIMEOUT_MS = 3000;
const DB_SLOW_MS = 1000;
// A failed call with a good one this recent is a blip; without one it is an outage.
const VENDOR_RECENT_SUCCESS_MS = 24 * 60 * 60 * 1000;
const DIAGNOSTICS_ROWS = 500;
const DAY_MS = 24 * 60 * 60 * 1000;
const METALS: MetalFeed['metal'][] = [
    'GOLD',
    'SILVER',
    'PLATINUM',
    'PALLADIUM',
];

/** Settings safe to show as they are. Anything not named in one of these two lists is never read. */
const PLAIN_SETTINGS = [
    'NODE_ENV',
    'LOG_LEVEL',
    'TRUST_PROXY_HOPS',
    'SITE_ORIGIN',
    'AI_ENABLED',
    'AI_PROVIDER',
    'AI_MODEL',
    'AI_EFFORT',
    'AI_DAILY_BUDGET_USD',
    'AI_DAILY_QUOTA_PER_USER',
    'AI_CACHE_TTL_DAYS',
    'AI_LOG_RETENTION_DAYS',
    'ROADMAP_SOURCE',
    'METAL_PRICE_MONTHLY_LIMIT',
    'SPOT_PRICE_RETENTION_DAYS',
    'RETENTION_FETCH_ATTEMPTS_DAYS',
    'RETENTION_HEALTH_CHECKS_DAYS',
    'RETENTION_NOTIFICATIONS_DAYS',
    'RETENTION_AUDIT_LOG_DAYS',
];

/** Reported as set or not set; the value never leaves the server. */
const SECRET_SETTINGS = [
    'DATABASE_URL',
    'DIRECT_URL',
    'REDIS_URL',
    'SUPABASE_URL',
    'SUPABASE_KEY',
    'SUPABASE_ANON_KEY',
    'SUPABASE_SERVICE_ROLE_KEY',
    'METALPRICE_API_KEY',
    'ANTHROPIC_API_KEY',
    'OPENAI_API_KEY',
    'GITHUB_SYNC_TOKEN',
    'ROADMAP_STATE_TOKEN',
    'ROADMAP_INTAKE_TOKEN',
    'ROADMAP_DRAIN_TOKEN',
];

interface AttemptRow {
    id: bigint;
    attemptedAt: Date;
    durationMs: number;
    success: boolean;
    errorMessage: string | null;
    metalsResolved: FetchAttempt['metalsResolved'];
    triggeredBy: FetchAttempt['triggeredBy'];
}

function range(from?: string, to?: string) {
    if (!from && !to) return undefined;
    return {
        ...(from ? { gte: new Date(from) } : {}),
        ...(to ? { lte: new Date(to) } : {}),
    };
}

/**
 * Health of the things the API depends on, now and over time. The price vendor is judged from the
 * calls already stored in fetch_attempts: nothing here calls it or touches the price cron.
 */
@Injectable()
export class HealthCheckService {
    private readonly logger = new Logger(HealthCheckService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly redis: RedisService,
        private readonly schedule: PriceRefreshSchedule,
        private readonly config: ConfigService,
    ) {}

    @Cron('*/15 * * * *')
    async record(): Promise<void> {
        try {
            const { dependencies } = await this.probe();
            await this.prisma.healthCheck.createMany({ data: dependencies });
        } catch (error) {
            // Nowhere to write it (database down, or the table not migrated yet): leave a gap.
            this.logger.warn(
                `Health check not stored: ${error instanceof Error ? error.message : String(error)}`,
            );
        }
    }

    async snapshot(): Promise<HealthSnapshot> {
        const [probe, priceQuota, metals] = await Promise.all([
            this.probe(),
            this.quota().catch(() => null),
            this.metals().catch(() => null),
        ]);
        const uptime = process.uptime();
        return {
            checkedAt: new Date().toISOString(),
            commitSha:
                this.config.get<string>('RAILWAY_GIT_COMMIT_SHA') || null,
            startedAt: new Date(Date.now() - uptime * 1000).toISOString(),
            uptimeSeconds: Math.round(uptime),
            priceCronRunning: this.schedule.isRunning(),
            vendorLastAttemptAt: probe.lastAttemptAt,
            vendorLastSuccessAt: probe.lastSuccessAt,
            dependencies: probe.dependencies,
            priceQuota,
            metals,
        };
    }

    async history(query: HealthHistoryQuery): Promise<HealthCheckRecord[]> {
        const { dependency, status, from, to, limit } = query;
        const rows = await this.prisma.healthCheck.findMany({
            where: { dependency, status, checkedAt: range(from, to) },
            orderBy: { checkedAt: 'desc' },
            take: limit,
        });
        return rows.map((row) => ({
            id: row.id.toString(),
            checkedAt: row.checkedAt.toISOString(),
            dependency: row.dependency as HealthDependency,
            status: row.status as HealthCheckStatus,
            latencyMs: row.latencyMs,
            detail: row.detail,
        }));
    }

    async fetchHistory(
        query: HealthFetchHistoryQuery,
    ): Promise<FetchAttempt[]> {
        const { success, triggeredBy, from, to, limit } = query;
        const rows: AttemptRow[] = await this.prisma.fetchAttempt.findMany({
            where: {
                success: success === undefined ? undefined : success === 'true',
                triggeredBy,
                attemptedAt: range(from, to),
            },
            orderBy: { attemptedAt: 'desc' },
            take: limit,
        });
        return rows.map((row) => ({
            id: row.id.toString(),
            attemptedAt: row.attemptedAt.toISOString(),
            durationMs: row.durationMs,
            success: row.success,
            errorMessage: this.scrub(row.errorMessage),
            metalsResolved: row.metalsResolved,
            triggeredBy: row.triggeredBy,
        }));
    }

    settings(): SettingEntry[] {
        const entry = (name: string, secret: boolean): SettingEntry => {
            const raw = this.config.get<string | number | boolean>(name);
            const set = raw !== undefined && raw !== null && raw !== '';
            return {
                name,
                secret,
                set,
                value: set && !secret ? String(raw) : null,
            };
        };
        return [
            ...PLAIN_SETTINGS.map((name) => entry(name, false)),
            ...SECRET_SETTINGS.map((name) => entry(name, true)),
        ];
    }

    async diagnostics(): Promise<HealthDiagnostics> {
        const [snapshot, healthHistory, fetchHistory] = await Promise.all([
            this.snapshot(),
            this.history({ limit: DIAGNOSTICS_ROWS }).catch(() => null),
            this.fetchHistory({ limit: DIAGNOSTICS_ROWS }).catch(() => null),
        ]);
        return {
            snapshot,
            settings: this.settings(),
            healthHistory,
            fetchHistory,
        };
    }

    /** A vendor or network error can quote the request it made: no configured secret may travel with it. */
    private scrub(message: string | null): string | null {
        if (message === null) return null;
        let clean = message.replace(/(api_?key=)[^&\s"']+/gi, '$1***');
        for (const name of SECRET_SETTINGS) {
            const secret = this.config.get<string>(name);
            if (secret) clean = clean.split(secret).join('***');
        }
        return clean;
    }

    private async quota(): Promise<PriceQuota> {
        const now = new Date();
        const periodStart = new Date(
            Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
        );
        const used = await this.prisma.fetchAttempt.count({
            where: { attemptedAt: { gte: periodStart } },
        });
        const limit = Number(
            this.config.get<string>('METAL_PRICE_MONTHLY_LIMIT'),
        );
        return {
            periodStart: periodStart.toISOString(),
            used,
            limit: Number.isInteger(limit) && limit > 0 ? limit : null,
        };
    }

    /** From stored rows only: asking the market-data service could fall through to a paid call. */
    private async metals(): Promise<MetalFeed[]> {
        const [latest, attempts] = await Promise.all([
            Promise.all(
                METALS.map((metalType) =>
                    this.prisma.metalSpotPrice.findFirst({
                        where: { metalType },
                        orderBy: { timestamp: 'desc' },
                        select: {
                            timestamp: true,
                            createdAt: true,
                            source: true,
                        },
                    }),
                ),
            ),
            this.prisma.fetchAttempt.findMany({
                where: {
                    attemptedAt: { gte: new Date(Date.now() - DAY_MS) },
                },
                select: { metalsResolved: true },
            }),
        ]);
        return METALS.map((metal, i) => ({
            metal,
            priceAt: latest[i]?.timestamp.toISOString() ?? null,
            receivedAt: latest[i]?.createdAt.toISOString() ?? null,
            source: latest[i]?.source ?? null,
            failures24h: attempts.filter(
                (a) => !a.metalsResolved.includes(metal),
            ).length,
        }));
    }

    private async probe() {
        const [postgres, vendor] = await Promise.all([
            this.postgres(),
            this.vendor(),
        ]);
        const redis: HealthCheckResult = this.redis.isHealthy()
            ? {
                  dependency: 'redis',
                  status: 'up',
                  latencyMs: null,
                  detail: 'Connected',
              }
            : {
                  dependency: 'redis',
                  status: 'down',
                  latencyMs: null,
                  detail: 'Not connected',
              };
        return {
            dependencies: [postgres, redis, vendor.result],
            lastAttemptAt: vendor.lastAttemptAt,
            lastSuccessAt: vendor.lastSuccessAt,
        };
    }

    private async postgres(): Promise<HealthCheckResult> {
        const startedAt = Date.now();
        let timer: NodeJS.Timeout | undefined;
        try {
            await Promise.race([
                this.prisma.$queryRaw`SELECT 1`,
                new Promise((_, reject) => {
                    timer = setTimeout(
                        () => reject(new Error('timeout')),
                        DB_TIMEOUT_MS,
                    );
                }),
            ]);
            const latencyMs = Date.now() - startedAt;
            const slow = latencyMs > DB_SLOW_MS;
            return {
                dependency: 'postgres',
                status: slow ? 'degraded' : 'up',
                latencyMs,
                detail: slow ? 'Responding slowly' : 'Responding',
            };
        } catch {
            return {
                dependency: 'postgres',
                status: 'down',
                latencyMs: null,
                detail: 'Not answering',
            };
        } finally {
            clearTimeout(timer);
        }
    }

    private async vendor() {
        let status: HealthCheckStatus = 'unknown';
        let detail = 'No calls recorded';
        let latencyMs: number | null = null;
        let lastAttemptAt: string | null = null;
        let lastSuccessAt: string | null = null;
        try {
            const [last, good] = await Promise.all([
                this.prisma.fetchAttempt.findFirst({
                    orderBy: { attemptedAt: 'desc' },
                }),
                this.prisma.fetchAttempt.findFirst({
                    where: { success: true },
                    orderBy: { attemptedAt: 'desc' },
                }),
            ]);
            lastSuccessAt = good?.attemptedAt.toISOString() ?? null;
            if (last) {
                lastAttemptAt = last.attemptedAt.toISOString();
                latencyMs = last.durationMs;
                if (last.success) {
                    status = 'up';
                    detail = 'Last call succeeded';
                } else if (
                    good &&
                    Date.now() - good.attemptedAt.getTime() <
                        VENDOR_RECENT_SUCCESS_MS
                ) {
                    status = 'degraded';
                    detail = 'Last call failed';
                } else {
                    status = 'down';
                    detail = 'Last call failed, none succeeded in 24 hours';
                }
            }
        } catch {
            detail = 'Stored calls could not be read';
        }
        const result: HealthCheckResult = {
            dependency: 'metalsVendor',
            status,
            latencyMs,
            detail,
        };
        return { result, lastAttemptAt, lastSuccessAt };
    }
}
