import type { PublicCatalog } from '@goldilocks/shared-types';
import { RedisService } from '../../infrastructure/redis/redis.service';
import { MarketDataService } from '../market-data/market-data.service';
import { PublicCatalogBuilder } from './public-catalog.builder';
import { PublicCatalogStore } from './public-catalog.store';
export declare const PUBLIC_REFRESH_LOCK_KEY = "public:catalog:refresh-lock";
export declare const PUBLIC_REFRESH_COOLDOWN_SECONDS: number;
export declare class PublicCatalogService {
    private readonly store;
    private readonly builder;
    private readonly marketData;
    private readonly redis;
    private readonly logger;
    constructor(store: PublicCatalogStore, builder: PublicCatalogBuilder, marketData: MarketDataService, redis: RedisService);
    private inFlight;
    private refreshing;
    getCatalog(): Promise<PublicCatalog>;
    refresh(): Promise<PublicCatalog>;
    private refreshOnce;
}
//# sourceMappingURL=public-catalog.service.d.ts.map