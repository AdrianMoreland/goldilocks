import {
    Body,
    Controller,
    Delete,
    Get,
    HttpCode,
    Param,
    ParseIntPipe,
    Post,
    Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { PriceAlert } from '@goldilocks/shared-types';
import { RequiresCapability } from '../../common/decorators/capability.decorator';
import { RequiresPermission } from '../../common/decorators/permission.decorator';
import { AnySignedInUser } from '../../common/decorators/roles.decorator';
import { CreatePriceAlertDto } from '../../common/dto/dtos';
import type { RequestWithUser } from '../../common/guards/jwt-auth.guard';
import { PriceAlertsService } from './price-alerts.service';

/** My price alerts: only ever the caller's own, for people who can read the Analytics market tab. */
@ApiTags('price-alerts')
@ApiBearerAuth()
@AnySignedInUser()
@RequiresCapability('pricingWorkbook')
@RequiresPermission('page.analytics')
@Controller('price-alerts')
export class PriceAlertsController {
    constructor(private readonly alerts: PriceAlertsService) {}

    @Get()
    @RequiresPermission('analytics.market')
    @ApiOperation({ summary: 'My price alerts' })
    list(@Req() req: RequestWithUser): Promise<PriceAlert[]> {
        return this.alerts.list(req.user.id);
    }

    @Post()
    @RequiresPermission('analytics.market')
    @ApiOperation({ summary: 'Set a price alert for myself' })
    create(
        @Req() req: RequestWithUser,
        @Body() body: CreatePriceAlertDto,
    ): Promise<PriceAlert> {
        return this.alerts.create(req.user.id, body);
    }

    @Delete(':id')
    @RequiresPermission('analytics.market')
    @HttpCode(204)
    @ApiOperation({ summary: 'Remove one of my price alerts' })
    async remove(
        @Req() req: RequestWithUser,
        @Param('id', ParseIntPipe) id: number,
    ): Promise<void> {
        await this.alerts.remove(req.user.id, id);
    }
}
