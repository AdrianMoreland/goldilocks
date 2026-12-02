import type { PublicCatalog } from '@goldilocks/shared-types';
import { CacheAsideStore } from '../../common/cache/cache-aside-store.base';
import { RedisService } from '../../infrastructure/redis/redis.service';
import { PublicCatalogBuilder } from './public-catalog.builder';
export declare const PUBLIC_CATALOG_CACHE_KEY = "public:catalog";
export declare const PUBLIC_CATALOG_TTL_SECONDS = 30;
export declare class PublicCatalogStore extends CacheAsideStore<'all', PublicCatalog> {
    private readonly builder;
    constructor(redis: RedisService, builder: PublicCatalogBuilder);
    protected cacheKey(): string;
    protected fetchFromSource(): Promise<PublicCatalog>;
}
//# sourceMappingURL=public-catalog.store.d.ts.map