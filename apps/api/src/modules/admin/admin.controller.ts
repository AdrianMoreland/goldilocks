import {
    Body,
    Controller,
    Delete,
    Get,
    Param,
    Patch,
    Post,
    Query,
    Req,
    UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
    AdminLogEntry,
    AdminOverview,
    ApiEndpoint,
    AuditEntry,
    DbRowsResponse,
    DbTableSummary,
} from '@goldilocks/shared-types';
import {
    JwtAuthGuard,
    type RequestWithUser,
} from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import {
    AdminLogsQueryDto,
    AuditQueryDto,
    DbDeleteQueryDto,
    DbInsertRequestDto,
    DbRowsQueryDto,
    DbUpdateRequestDto,
} from '../../common/dto/dtos';
import { AppLogsService } from './app-logs.service';
import { AdminOverviewService } from './admin-overview.service';
import { ApiCatalogueService } from './api-catalogue.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import { DbBrowserService } from './db-browser.service';
import { DbRowWriterService } from './db-row-writer.service';

/** The admin console API. Class-level guards: every route here needs an admin, and a new route can't forget it. */
@ApiTags('admin')
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
@ApiBearerAuth()
export class AdminController {
    constructor(
        private readonly overview: AdminOverviewService,
        private readonly appLogs: AppLogsService,
        private readonly logs: AuditLogService,
        private readonly catalogue: ApiCatalogueService,
        private readonly db: DbBrowserService,
        private readonly dbWriter: DbRowWriterService,
    ) {}

    @Get('overview')
    @ApiOperation({
        summary: 'System health, 24h traffic, storage and error counts',
    })
    getOverview(): Promise<AdminOverview> {
        return this.overview.build();
    }

    @Get('logs')
    @ApiOperation({
        summary: 'Recent application log lines (pino), newest first',
    })
    getLogs(@Query() { limit, level, q }: AdminLogsQueryDto): {
        entries: AdminLogEntry[];
        capacity: number;
    } {
        return this.appLogs.search({ limit, level, q });
    }

    @Get('audit')
    @ApiOperation({ summary: 'Recent changes made from the admin console' })
    getAudit(
        @Query() { limit }: AuditQueryDto,
    ): Promise<{ entries: AuditEntry[]; persisted: boolean }> {
        return this.logs.getRecent(limit);
    }

    @Get('endpoints')
    @ApiOperation({ summary: 'Every API route, for the endpoint tester' })
    getEndpoints(): { endpoints: ApiEndpoint[] } {
        return { endpoints: this.catalogue.list() };
    }

    @Get('db/tables')
    @ApiOperation({
        summary: 'Tables in the public schema, with size and row count',
    })
    async getTables(): Promise<{ tables: DbTableSummary[] }> {
        return { tables: await this.db.listTables() };
    }

    @Get('db/tables/:table/rows')
    @ApiOperation({ summary: 'One page of rows from a table' })
    getRows(
        @Param('table') table: string,
        @Query() { page, pageSize, sort, dir, q }: DbRowsQueryDto,
    ): Promise<DbRowsResponse> {
        return this.db.getRows(table, {
            page,
            pageSize,
            sort,
            dir,
            search: q,
        });
    }

    @Post('db/tables/:table/rows')
    @ApiOperation({ summary: 'Insert a row (writable tables only)' })
    async insertRow(
        @Param('table') table: string,
        @Body() body: DbInsertRequestDto,
        @Req() req: RequestWithUser,
    ) {
        return {
            row: await this.dbWriter.insert(table, body.values, req.user.email),
        };
    }

    @Patch('db/tables/:table/rows')
    @ApiOperation({
        summary: 'Update a row by primary key (writable tables only)',
    })
    async updateRow(
        @Param('table') table: string,
        @Body() body: DbUpdateRequestDto,
        @Req() req: RequestWithUser,
    ) {
        return {
            row: await this.dbWriter.update(
                table,
                body.key,
                body.values,
                req.user.email,
            ),
        };
    }

    @Delete('db/tables/:table/rows')
    @ApiOperation({
        summary: 'Delete a row by primary key (writable tables only)',
        description:
            'The key is the `key` query parameter, JSON such as {"id":7}: a DELETE body is dropped by many proxies.',
    })
    async deleteRow(
        @Param('table') table: string,
        @Query() { key }: DbDeleteQueryDto,
        @Req() req: RequestWithUser,
    ) {
        await this.dbWriter.remove(table, key, req.user.email);
        return { message: 'Row deleted' };
    }
}
