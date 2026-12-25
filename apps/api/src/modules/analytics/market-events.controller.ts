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
import type { MarketEvent } from '@goldilocks/shared-types';
import { RequiresCapability } from '../../common/decorators/capability.decorator';
import { RequiresPermission } from '../../common/decorators/permission.decorator';
import { MarketEventInputDto } from '../../common/dto/dtos';
import type { RequestWithUser } from '../../common/guards/jwt-auth.guard';
import { MarketEventsService } from './market-events.service';

/** Market events typed in by staff, on the Analytics Market tab and behind the same permissions. */
@ApiTags('analytics')
@ApiBearerAuth()
@RequiresCapability('pricingWorkbook')
@RequiresPermission('page.analytics')
@Controller('analytics/market-events')
export class MarketEventsController {
    constructor(private readonly events: MarketEventsService) {}

    @Get()
    @RequiresPermission('analytics.market')
    @ApiOperation({ summary: 'Market events, oldest first' })
    list(): Promise<MarketEvent[]> {
        return this.events.list();
    }

    @Post()
    @RequiresPermission('analytics.market')
    @ApiOperation({ summary: 'Add a market event' })
    create(
        @Body() body: MarketEventInputDto,
        @Req() req: RequestWithUser,
    ): Promise<MarketEvent> {
        return this.events.create(body, req.user.email);
    }

    @Delete(':id')
    @HttpCode(204)
    @RequiresPermission('analytics.market')
    @ApiOperation({ summary: 'Remove a market event' })
    async remove(
        @Param('id', ParseIntPipe) id: number,
        @Req() req: RequestWithUser,
    ): Promise<void> {
        await this.events.remove(id, req.user.email);
    }
}
