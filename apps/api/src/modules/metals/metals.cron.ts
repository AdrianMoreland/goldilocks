import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Cron, CronExpression, SchedulerRegistry } from '@nestjs/schedule';
import { MetalsProvider } from './metals.provider';
import { HistoricSpotService } from './historic-spot.service';
import { getYesterday } from '../../common/utils/date.utils';
import { isSpotMarketClosed } from '@goldilocks/shared-types';
import { PRICE_REFRESH_JOB } from './price-refresh-schedule';

const STALE_THRESHOLD_DAYS = 1;

@Injectable()
export class MetalsCron implements OnModuleInit {
    private readonly logger = new Logger(MetalsCron.name);

    constructor(
        private metalsProvider: MetalsProvider,
        private readonly historicSpots: HistoricSpotService,
        private readonly schedulerRegistry: SchedulerRegistry,
    ) {}

    /** Whether the 5-minute price-refresh cron is currently running. It starts paused on every restart/redeploy (vendor quota); an admin resumes it from the Admin panel. */
    isPriceCronRunning(): boolean {
        return this.schedulerRegistry.getCronJob(PRICE_REFRESH_JOB).isActive;
    }

    async setPriceCronEnabled(enabled: boolean): Promise<boolean> {
        const job = this.schedulerRegistry.getCronJob(PRICE_REFRESH_JOB);
        if (enabled) {
            job.start();
            this.logger.log('▶️ Price-refresh cron resumed by admin');
        } else {
            // stop() can be asynchronous - wait for it so the status returned
            // below reflects the job actually being stopped.
            await job.stop();
            this.logger.warn('⏸️ Price-refresh cron paused by admin');
        }
        return this.isPriceCronRunning();
    }

    /**
     * The daily historic-close cron only ever fires while this process is
     * alive - in dev (and on any host that isn't up 24/7) that leaves gaps
     * every time the app was down at 6am UTC. On startup, check how stale
     * the newest historic row is and backfill the whole gap in one go
     * (skipDuplicates makes this safe to run even when nothing is missing).
     *
     * Runs in the background: it makes vendor calls, and a vendor outage or
     * slow response at boot must not stop (or delay) the API from starting.
     */
    onModuleInit(): void {
        void this.backfillHistoricIfStale().catch((error: unknown) => {
            this.logger.error(
                'Historic backfill failed - will be retried on the next restart or by the daily job',
                error instanceof Error ? error.stack : String(error),
            );
        });
    }

    private async backfillHistoricIfStale(): Promise<void> {
        const latest = await this.historicSpots.getLatestHistoricDate();

        const daysStale = latest
            ? (Date.now() - latest.getTime()) / (1000 * 60 * 60 * 24)
            : Infinity;

        if (daysStale <= STALE_THRESHOLD_DAYS) {
            return;
        }

        this.logger.warn(
            latest
                ? `Historic spot data is stale (latest: ${latest.toISOString()}) - backfilling…`
                : 'No historic spot data found - seeding…',
        );

        await this.historicSpots.seedHistoricPrices();
    }

    // Every 5 minutes while running; registered paused so a deploy never
    // starts spending vendor quota on its own (an admin resumes it).
    @Cron(CronExpression.EVERY_5_MINUTES, {
        name: PRICE_REFRESH_JOB,
        disabled: true,
    })
    async updateMetals() {
        // Spot metals don't trade Fri 22:00 - Sun 23:00 London, so a vendor
        // call would only buy the same closing price. Skip it (and the DB
        // writes). The manual Refresh button calls refreshAll directly and is
        // unaffected; the first tick at Sun 23:00 fetches as usual.
        if (isSpotMarketClosed(new Date())) {
            this.logger.debug(
                'Market closed - skipping scheduled price refresh',
            );
            return;
        }
        try {
            const { degradedMetals } =
                await this.metalsProvider.refreshAll('CRON');
            if (degradedMetals.length > 0) {
                this.logger.warn(
                    `No usable price anywhere (API/DB) for: ${degradedMetals.join(', ')}`,
                );
            }
        } catch (err) {
            // A scheduled job must never throw: log it and try again at the next tick.
            this.logger.error(
                `Scheduled price refresh failed: ${err instanceof Error ? err.message : String(err)}`,
            );
        }
    }

    @Cron('0 6 * * *', {
        timeZone: 'UTC',
    })
    async dailyHistoricClose() {
        this.logger.log('Running daily historic close job');

        const yesterday = getYesterday();

        await this.historicSpots.fetchAndStoreHistoricClose(yesterday);
    }
}
