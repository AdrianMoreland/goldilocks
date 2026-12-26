import { RequiresPermission } from '../../common/decorators/permission.decorator';
import { RequiresCapability } from '../../common/decorators/capability.decorator';
import {
    Body,
    Controller,
    Get,
    Patch,
    Put,
    Req,
    UseGuards,
} from '@nestjs/common';
import {
    ApiBearerAuth,
    ApiOperation,
    ApiResponse,
    ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { RequestWithUser } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import {
    MarketAdjustmentsDto,
    MarketModeStateDto,
    UpdateMarketAdjustmentsRequestDto,
    UpdateMarketModeRequestDto,
} from '../../common/dto/dtos';
import { MarketModeService } from './market-mode.service';
import type {
    MarketAdjustments,
    MarketModeState,
} from '@goldilocks/shared-types';

@ApiTags('market-mode')
@RequiresCapability('pricingWorkbook')
@RequiresPermission('page.dashboard')
@Controller('market-mode')
export class MarketModeController {
    constructor(private readonly service: MarketModeService) {}

    @Get()
    @ApiBearerAuth()
    @ApiOperation({ summary: 'The company-wide market mode every user sees' })
    @ApiResponse({ status: 200, type: MarketModeStateDto })
    get(): Promise<MarketModeState> {
        return this.service.get();
    }

    @Put()
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('admin', 'manager')
    @ApiBearerAuth()
    @ApiOperation({
        summary: 'Set the market mode for everyone (admin or manager)',
    })
    @ApiResponse({ status: 200, type: MarketModeStateDto })
    set(
        @Body() body: UpdateMarketModeRequestDto,
        @Req() req: RequestWithUser,
    ): Promise<MarketModeState> {
        return this.service.set(body, req.user);
    }

    @Get('adjustments')
    @ApiBearerAuth()
    @ApiOperation({ summary: 'The mode percentages every user is priced with' })
    @ApiResponse({ status: 200, type: MarketAdjustmentsDto })
    getAdjustments(): Promise<MarketAdjustments> {
        return this.service.getAdjustments();
    }

    @Patch('adjustments')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Change mode percentages for everyone (admin)' })
    @ApiResponse({ status: 200, type: MarketAdjustmentsDto })
    setAdjustments(
        @Body() body: UpdateMarketAdjustmentsRequestDto,
        @Req() req: RequestWithUser,
    ): Promise<MarketAdjustments> {
        return this.service.setAdjustments(body, req.user);
    }
}
