import { Injectable } from '@nestjs/common';
import type { HistoricSpot } from '@goldilocks/shared-types';
import { RedisService } from '../../infrastructure/redis/redis.service';
import { CacheAsideStore } from '../../common/cache/cache-aside-store.base';

export const HISTORIC_SPOT_CACHE_KEY = 'historic-spot:all';
// The series only changes when the daily-close job or a backfill writes, and both
// call invalidate(), so a long TTL is safe; it is a backstop, not the freshness rule.
const HISTORIC_SPOT_CACHE_TTL_SECONDS = 6 * 60 * 60;
// Process-local copy so a Redis outage (or a Redis round trip) never turns into a
// five-year database read per request.
const MEMORY_TTL_MS = 10 * 60 * 1000;

type Loader = () => Promise<HistoricSpot[]>;

/**
 * Cache-aside store for the thinned five-year historic spot series.
 * Redis first, then a short process-local copy, then the database loader.
 */
@Injectable()
export class HistoricSpotCacheStore extends CacheAsideStore<
    'all',
    HistoricSpot[]
> {
    private memory: { value: HistoricSpot[]; expires: number } | null = null;
    private loader: Loader | null = null;

    constructor(redis: RedisService) {
        super(redis, HISTORIC_SPOT_CACHE_TTL_SECONDS);
    }

    protected cacheKey(): string {
        return HISTORIC_SPOT_CACHE_KEY;
    }

    protected async fetchFromSource(): Promise<HistoricSpot[] | null> {
        if (!this.loader)
            throw new Error('HistoricSpotCacheStore: no loader set');
        return this.loader();
    }

    // An empty series means the table has not been filled yet; do not cache that.
    protected isUsable(value: HistoricSpot[]): boolean {
        return value.length > 0;
    }

    /** Returns the cached series, loading it with `load` on a miss. */
    async getOrLoad(load: Loader): Promise<HistoricSpot[]> {
        if (this.memory && this.memory.expires > Date.now())
            return this.memory.value;
        this.loader = load;
        const value = (await this.get('all')) ?? [];
        if (value.length > 0) {
            this.memory = { value, expires: Date.now() + MEMORY_TTL_MS };
        }
        return value;
    }

    /** Call after any write to historic_spot_prices. */
    async invalidate(): Promise<void> {
        this.memory = null;
        await this.redis.del(HISTORIC_SPOT_CACHE_KEY);
    }
}
