import { Injectable } from '@nestjs/common';
import type { PublicCatalog } from '@goldilocks/shared-types';
import { CacheAsideStore } from '../../common/cache/cache-aside-store.base';
import { RedisService } from '../../infrastructure/redis/redis.service';
import { PublicCatalogBuilder } from './public-catalog.builder';

export const PUBLIC_CATALOG_CACHE_KEY = 'public:catalog';
export const PUBLIC_CATALOG_TTL_SECONDS = 30;

/** The built catalogue, cached for 30 s so a busy shop page never fans out to the price feed and database. */
@Injectable()
export class PublicCatalogStore extends CacheAsideStore<'all', PublicCatalog> {
    constructor(
        redis: RedisService,
        private readonly builder: PublicCatalogBuilder,
    ) {
        super(redis, PUBLIC_CATALOG_TTL_SECONDS);
    }

    protected cacheKey(): string {
        return PUBLIC_CATALOG_CACHE_KEY;
    }

    protected fetchFromSource(): Promise<PublicCatalog> {
        return this.builder.build();
    }
}
