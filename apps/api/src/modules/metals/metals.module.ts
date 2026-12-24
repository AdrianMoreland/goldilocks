import { Module } from '@nestjs/common';
import { MetalsController } from './metals.controller';
import { MetalsProvider } from './metals.provider';
import { MetalsCron } from './metals.cron';
import { AuthModule } from '../auth/auth.module';
import { AuditLogModule } from '../audit-log/audit-log.module';
import { RedisModule } from '../../infrastructure/redis/redis.module';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module';
import { MetalPriceApiModule } from '../../infrastructure/metal-price-api/metal-price-api.module';
import { SpotPriceCacheStore } from './spot-price-cache.store';
import { CascadeMetricsService } from './cascade-metrics.service';
import { FetchAttemptService } from './fetch-attempt.service';
import { HistoricSpotService } from './historic-spot.service';
import { SpotPriceRetentionService } from './spot-price-retention.service';
import { HistoricSpotCacheStore } from './historic-spot-cache.store';
import { PriceRefreshSchedule } from './price-refresh-schedule';
import { PriceAlertsModule } from '../price-alerts/price-alerts.module';

@Module({
    imports: [
        AuthModule, // needed by JwtAuthGuard/RolesGuard on the refresh endpoint
        RedisModule, // MetalsProvider reads/writes the spot-price cache
        PrismaModule, // MetalsProvider reads/writes spot history
        MetalPriceApiModule, // external vendor API - infra concern, not a "metals" concern
        AuditLogModule, // the cron pause/resume is audited
        PriceAlertsModule, // people's thresholds are checked against each newly stored price
    ],
    controllers: [MetalsController],
    providers: [
        MetalsProvider,
        HistoricSpotService,
        HistoricSpotCacheStore,
        MetalsCron,
        SpotPriceCacheStore,
        CascadeMetricsService,
        FetchAttemptService,
        SpotPriceRetentionService,
        PriceRefreshSchedule,
    ],
    exports: [
        MetalsProvider, // MarketDataModule needs this - MetalsService no longer exists
        HistoricSpotService, // MarketDataModule reads the chart history and runs the manual backfills
        HistoricSpotCacheStore, // AdminModule's DB browser clears it after an edit of historic_spot_prices
        FetchAttemptService, // AppModule's /health endpoint needs "last successful API call"
        PriceRefreshSchedule, // AdminModule's health data reports whether the price cron is running (read-only)
    ],
})
export class MetalsModule {}
