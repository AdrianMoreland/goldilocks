import { Module } from '@nestjs/common';
import { LiveStockModule } from '../live-stock/live-stock.module';
import { MarketDataModule } from '../market-data/market-data.module';
import { ProductsModule } from '../products/products.module';
import { MetalsModule } from '../metals/metals.module';
import { RedisModule } from '../../infrastructure/redis/redis.module';
import { PublicCatalogBuilder } from './public-catalog.builder';
import { PublicCatalogController } from './public-catalog.controller';
import { PublicCatalogService } from './public-catalog.service';
import { PublicCatalogStore } from './public-catalog.store';
import { PublicPriceHistoryController } from './public-price-history.controller';
import { PublicPriceHistoryService } from './public-price-history.service';

@Module({
    imports: [
        MarketDataModule,
        LiveStockModule,
        ProductsModule,
        RedisModule,
        MetalsModule,
    ],
    controllers: [PublicCatalogController, PublicPriceHistoryController],
    providers: [
        PublicCatalogBuilder,
        PublicCatalogStore,
        PublicCatalogService,
        PublicPriceHistoryService,
    ],
    exports: [PublicCatalogService],
})
export class PublicCatalogModule {}
