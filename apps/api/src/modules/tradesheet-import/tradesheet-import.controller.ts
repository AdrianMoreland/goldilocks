import { RequiresPermission } from '../../common/decorators/permission.decorator';
import {
    Body,
    Controller,
    Get,
    HttpCode,
    Param,
    ParseIntPipe,
    Post,
    Req,
    UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
    TradesheetImportPlan,
    TradesheetImportResult,
    TradesheetLotDetail,
    TradesheetLotsList,
    TradesheetPLines,
    TradesheetSalesList,
} from '@goldilocks/shared-types';
import { TradesheetImportService } from './tradesheet-import.service';
import { TradesheetBrowseService } from './tradesheet-browse.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { RequestWithUser } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import {
    TradesheetImportRequestDto,
    TradesheetLotsQueryDto,
    TradesheetSalesQueryDto,
} from '../../common/dto/dtos';

/** Monthly trade sheets (roadmap 1.19). Admin only for now. */
@ApiTags('tradesheet-import')
@ApiBearerAuth()
@Controller('tradesheet-import')
@UseGuards(JwtAuthGuard, RolesGuard)
@RequiresPermission('page.tradesheets')
export class TradesheetImportController {
    constructor(
        private readonly service: TradesheetImportService,
        private readonly browse: TradesheetBrowseService,
    ) {}

    // The two searches are POSTs so a client's name never reaches the address bar or access logs. They write nothing.
    @Post('sales')
    @HttpCode(200)
    @ApiOperation({ summary: 'Imported sales, newest first.' })
    sales(@Body() body: TradesheetSalesQueryDto): Promise<TradesheetSalesList> {
        return this.browse.sales(body);
    }

    @Get('sales/:id/plines')
    @ApiOperation({
        summary:
            'Purchase lots a sale with no lot could come from. Writes nothing.',
    })
    plines(@Param('id', ParseIntPipe) id: number): Promise<TradesheetPLines> {
        return this.browse.plines(id);
    }

    @Post('lots')
    @HttpCode(200)
    @ApiOperation({
        summary:
            'Imported purchase lots: all, still in stock, or those whose "N sold" comment disagrees with their sales.',
    })
    lots(@Body() body: TradesheetLotsQueryDto): Promise<TradesheetLotsList> {
        return this.browse.lots(body);
    }

    @Get('lots/:id')
    @ApiOperation({ summary: 'One purchase lot with its sales.' })
    lot(@Param('id', ParseIntPipe) id: number): Promise<TradesheetLotDetail> {
        return this.browse.lot(id);
    }

    @Post('preview')
    @HttpCode(200)
    @ApiOperation({
        summary:
            'What importing this file would add, change or flag. Writes nothing.',
    })
    preview(
        @Body() body: TradesheetImportRequestDto,
    ): Promise<TradesheetImportPlan> {
        return this.service.preview(body);
    }

    @Post('commit')
    @HttpCode(200)
    @ApiOperation({
        summary:
            'Import this file. Reimporting a month updates its rows by reference.',
    })
    commit(
        @Body() body: TradesheetImportRequestDto,
        @Req() req: RequestWithUser,
    ): Promise<TradesheetImportResult> {
        return this.service.commit(body, req.user.email);
    }
}
