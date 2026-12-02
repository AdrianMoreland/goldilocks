import { Injectable } from '@nestjs/common';
import type { PublicCatalog } from '@goldilocks/shared-types';
import { PublicCatalogBuilder } from './public-catalog.builder';
import { PublicCatalogStore } from './public-catalog.store';

@Injectable()
export class PublicCatalogService {
    constructor(
        private readonly store: PublicCatalogStore,
        private readonly builder: PublicCatalogBuilder,
    ) {}

    private inFlight: Promise<PublicCatalog> | null = null;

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
}
