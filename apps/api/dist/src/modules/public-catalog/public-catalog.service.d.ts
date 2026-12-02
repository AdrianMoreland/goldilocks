import type { PublicCatalog } from '@goldilocks/shared-types';
import { PublicCatalogBuilder } from './public-catalog.builder';
import { PublicCatalogStore } from './public-catalog.store';
export declare class PublicCatalogService {
    private readonly store;
    private readonly builder;
    constructor(store: PublicCatalogStore, builder: PublicCatalogBuilder);
    private inFlight;
    getCatalog(): Promise<PublicCatalog>;
}
//# sourceMappingURL=public-catalog.service.d.ts.map