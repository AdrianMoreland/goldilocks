import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
    PriceOnDate,
    ProductPriceHistory,
} from '@goldilocks/shared-types';
import { RequiresCapability } from '../../common/decorators/capability.decorator';
import { RequiresPermission } from '../../common/decorators/permission.decorator';
import { PriceOnDateQueryDto } from '../../common/dto/dtos';
import { PriceHistoryService } from './price-history.service';

/** The daily price record, on the Analytics Market tab and behind the same permissions. Read-only. */
@ApiTags('analytics')
@ApiBearerAuth()
@RequiresCapability('pricingWorkbook')
@RequiresPermission('page.analytics')
@Controller('analytics/price-history')
export class PriceHistoryController {
    constructor(private readonly history: PriceHistoryService) {}

    @Get()
    @RequiresPermission('analytics.market')
    @ApiOperation({ summary: 'Price and Buyback of every product on a date' })
    onDate(@Query() { date }: PriceOnDateQueryDto): Promise<PriceOnDate> {
        return this.history.onDate(date);
    }

    @Get('products/:productId')
    @RequiresPermission('analytics.market')
    @ApiOperation({ summary: 'Recorded Price and Buyback of one product' })
    forProduct(
        @Param('productId', ParseIntPipe) productId: number,
    ): Promise<ProductPriceHistory> {
        return this.history.forProduct(productId);
    }
}
