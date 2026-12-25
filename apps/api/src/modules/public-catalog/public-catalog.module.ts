import { Module } from '@nestjs/common';
import { LiveStockModule } from '../live-stock/live-stock.module';
import { MarketDataModule } from '../market-data/market-data.module';
import { ProductsModule } from '../products/products.module';
import { RedisModule } from '../../infrastructure/redis/redis.module';
import { PublicCatalogBuilder } from './public-catalog.builder';
import { PublicCatalogController } from './public-catalog.controller';
import { PublicCatalogService } from './public-catalog.service';
import { PublicCatalogStore } from './public-catalog.store';

@Module({
    imports: [MarketDataModule, LiveStockModule, ProductsModule, RedisModule],
    controllers: [PublicCatalogController],
    providers: [PublicCatalogBuilder, PublicCatalogStore, PublicCatalogService],
    exports: [PublicCatalogService],
})
export class PublicCatalogModule {}
