import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module';
import { RedisModule } from '../../infrastructure/redis/redis.module';
import { AuditLogModule } from '../audit-log/audit-log.module';
import { MarketDataModule } from '../market-data/market-data.module';
import { AnalyticsController } from './analytics.controller';
import { CompetitorNotesController } from './competitor-notes.controller';
import { CompetitorNotesService } from './competitor-notes.service';
import { PermissionsModule } from '../permissions/permissions.module';
import { AnalyticsService } from './analytics.service';
import { HeldCutoffService } from './held-cutoff.service';
import { MarketEventsController } from './market-events.controller';
import { MarketEventsService } from './market-events.service';
import { PriceHistoryController } from './price-history.controller';
import { PriceHistoryService } from './price-history.service';
import { PriceSnapshotService } from './price-snapshot.service';
import { ManagementFiguresController } from './management-figures.controller';
import { ManagementFiguresService } from './management-figures.service';

@Module({
    imports: [
        PrismaModule,
        RedisModule,
        MarketDataModule,
        AuditLogModule,
        PermissionsModule,
    ],
    controllers: [
        AnalyticsController,
        CompetitorNotesController,
        ManagementFiguresController,
        PriceHistoryController,
        MarketEventsController,
    ],
    providers: [
        AnalyticsService,
        PriceSnapshotService,
        HeldCutoffService,
        ManagementFiguresService,
        PriceHistoryService,
        CompetitorNotesService,
        MarketEventsService,
    ],
})
export class AnalyticsModule {}
