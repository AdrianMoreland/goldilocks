import { Injectable, Logger } from '@nestjs/common';
import type { PublicCatalog } from '@goldilocks/shared-types';
import { RedisService } from '../../infrastructure/redis/redis.service';
import { MarketDataService } from '../market-data/market-data.service';
import { PublicCatalogBuilder } from './public-catalog.builder';
import { PublicCatalogStore } from './public-catalog.store';
import { MINUTE_SECONDS } from '../../common/utils/durations';

/** Redis key that allows one shop-triggered vendor fetch per cooldown, across every API instance. */
export const PUBLIC_REFRESH_LOCK_KEY = 'public:catalog:refresh-lock';
/** At most one vendor fetch from the shop every 10 minutes, however often the button is pressed. */
export const PUBLIC_REFRESH_COOLDOWN_SECONDS = 10 * MINUTE_SECONDS;

@Injectable()
export class PublicCatalogService {
    private readonly logger = new Logger(PublicCatalogService.name);

    constructor(
        private readonly store: PublicCatalogStore,
        private readonly builder: PublicCatalogBuilder,
        private readonly marketData: MarketDataService,
        private readonly redis: RedisService,
    ) {}

    private inFlight: Promise<PublicCatalog> | null = null;
    private refreshing: Promise<PublicCatalog> | null = null;

    /**
     * The cached catalogue; built directly if the cache has nothing to give. Concurrent requests while the cache is
     * being rebuilt share one build (single flight), so a burst of visitors cannot fan out to the feed and database.
     */
    getCatalog(): Promise<PublicCatalog> {
        if (this.inFlight) return this.inFlight;
        this.inFlight = (async () =>
            (await this.store.get('all')) ?? this.builder.build())().finally(
            () => {
                this.inFlight = null;
            },
        );
        return this.inFlight;
    }

    /**
     * The shop's "Refresh prices" button while the price refresh job is paused. It spends vendor quota only when the
     * prices are stale and no shop refresh ran in the last 10 minutes (a Redis lock shared by all instances; no Redis
     * means no fetch). Otherwise it answers with the current catalogue, so pressing it repeatedly costs nothing.
     */
    refresh(): Promise<PublicCatalog> {
        if (this.refreshing) return this.refreshing;
        this.refreshing = this.refreshOnce().finally(() => {
            this.refreshing = null;
        });
        return this.refreshing;
    }

    private async refreshOnce(): Promise<PublicCatalog> {
        const current = await this.getCatalog();
        if (!current.stale) return current;

        const turn = await this.redis.increment(
            PUBLIC_REFRESH_LOCK_KEY,
            PUBLIC_REFRESH_COOLDOWN_SECONDS,
        );
        if (turn !== 1) return current;

        try {
            await this.marketData.refresh();
        } catch (err) {
            this.logger.warn(
                `Shop price refresh failed: ${err instanceof Error ? err.message : String(err)}`,
            );
            return current;
        }
        const fresh = await this.builder.build();
        await this.store.set('all', fresh);
        this.logger.log(
            `Shop price refresh: fetched live prices (stale=${fresh.stale})`,
        );
        return fresh;
    }
}
