import { PublicCatalog } from '@goldilocks/shared-types';
import { LiveStockService } from '../live-stock/live-stock.service';
import { IntradaySpotService } from '../market-data/intraday-spot.service';
import { MarketDataService } from '../market-data/market-data.service';
export declare class PublicCatalogBuilder {
    private readonly marketData;
    private readonly liveStock;
    private readonly intraday;
    constructor(marketData: MarketDataService, liveStock: LiveStockService, intraday: IntradaySpotService);
    build(now?: Date): Promise<PublicCatalog>;
}
//# sourceMappingURL=public-catalog.builder.d.ts.map