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

    /** The cached catalogue; built directly if the cache has nothing to give. */
    async getCatalog(): Promise<PublicCatalog> {
        return (await this.store.get('all')) ?? this.builder.build();
    }
}
