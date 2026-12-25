import { Module } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';
import { AuthModule } from '../auth/auth.module';
import { AiModule } from '../ai/ai.module';
import { MetalsModule } from '../metals/metals.module';
import { AuditLogModule } from '../audit-log/audit-log.module';
import { RequestMetricsModule } from '../request-metrics/request-metrics.module';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module';
import { RedisModule } from '../../infrastructure/redis/redis.module';
import { AdminController } from './admin.controller';
import { HealthCheckController } from './health-check.controller';
import { HealthCheckService as HealthDataService } from './health-check.service';
import { AdminOverviewService } from './admin-overview.service';
import { AppLogsService } from './app-logs.service';
import { ApiCatalogueService } from './api-catalogue.service';
import { DbBrowserService } from './db-browser.service';
import { DbColumnsService } from './db-columns.service';
import { DbRowWriterService } from './db-row-writer.service';
import { SystemHealthService } from './system-health.service';

@Module({
    imports: [
        TerminusModule,
        AuthModule, // JwtAuthGuard / RolesGuard
        AiModule, // AiSettings + QuestionLogService - today's assistant spend
        MetalsModule, // FetchAttemptService - last good price fetch
        PrismaModule,
        AuditLogModule,
        RequestMetricsModule,
        RedisModule,
    ],
    controllers: [AdminController, HealthCheckController],
    providers: [
        AdminOverviewService,
        ApiCatalogueService,
        AppLogsService,
        DbBrowserService,
        DbColumnsService,
        DbRowWriterService,
        SystemHealthService,
        HealthDataService,
    ],
})
export class AdminModule {}
