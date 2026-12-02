import { PublicCatalogService } from './public-catalog.service';
import type { PublicCatalog } from '@goldilocks/shared-types';
export declare class PublicCatalogController {
    private readonly service;
    constructor(service: PublicCatalogService);
    getCatalog(): Promise<PublicCatalog>;
    refreshCatalog(): Promise<PublicCatalog>;
}
//# sourceMappingURL=public-catalog.controller.d.ts.map