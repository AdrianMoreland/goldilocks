import { Module } from '@nestjs/common';
import { MarketDataModule } from '../market-data/market-data.module';
import { RedisModule } from '../../infrastructure/redis/redis.module';
import { PublicCatalogBuilder } from './public-catalog.builder';
import { PublicCatalogController } from './public-catalog.controller';
import { PublicCatalogService } from './public-catalog.service';
import { PublicCatalogStore } from './public-catalog.store';

@Module({
    imports: [MarketDataModule, RedisModule],
    controllers: [PublicCatalogController],
    providers: [PublicCatalogBuilder, PublicCatalogStore, PublicCatalogService],
})
export class PublicCatalogModule {}
