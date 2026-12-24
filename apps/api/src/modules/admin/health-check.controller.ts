import { Controller, Get, Header, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
    FetchAttempt,
    HealthCheckRecord,
    HealthDiagnostics,
    HealthSnapshot,
    SettingEntry,
} from '@goldilocks/shared-types';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import {
    HealthFetchHistoryQueryDto,
    HealthHistoryQueryDto,
} from '../../common/dto/dtos';
import { HealthCheckService } from './health-check.service';

/** Health data for the admin console (O-03). Read-only, admin only, and never calls the price vendor. */
@ApiTags('admin')
@Controller('admin/health')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
@ApiBearerAuth()
export class HealthCheckController {
    constructor(private readonly health: HealthCheckService) {}

    @Get()
    @ApiOperation({
        summary:
            'Dependency health, price-feed quota, deployed commit and uptime',
    })
    getSnapshot(): Promise<HealthSnapshot> {
        return this.health.snapshot();
    }

    @Get('history')
    @ApiOperation({ summary: 'Stored health checks, newest first' })
    async getHistory(
        @Query() query: HealthHistoryQueryDto,
    ): Promise<{ entries: HealthCheckRecord[] }> {
        return { entries: await this.health.history(query) };
    }

    @Get('fetch-history')
    @ApiOperation({ summary: 'Price-vendor calls, filtered, newest first' })
    async getFetchHistory(
        @Query() query: HealthFetchHistoryQueryDto,
    ): Promise<{ entries: FetchAttempt[] }> {
        return { entries: await this.health.fetchHistory(query) };
    }

    @Get('settings')
    @ApiOperation({
        summary: 'Which server settings are set; secret values are never sent',
    })
    getSettings(): { settings: SettingEntry[] } {
        return { settings: this.health.settings() };
    }

    @Get('diagnostics')
    @Header(
        'Content-Disposition',
        'attachment; filename="goldilocks-diagnostics.json"',
    )
    @ApiOperation({
        summary: 'Health, settings and recent history in one JSON file',
    })
    getDiagnostics(): Promise<HealthDiagnostics> {
        return this.health.diagnostics();
    }
}
