import {
    RequiresAnyPermission,
    RequiresPermission,
} from '../../common/decorators/permission.decorator';
import { RequiresCapability } from '../../common/decorators/capability.decorator';
import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import {
    ApiBearerAuth,
    ApiOperation,
    ApiQuery,
    ApiResponse,
    ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { MarketDataService } from './market-data.service';
import { IntradaySpotService } from './intraday-spot.service';
import {
    BackfillHistoryQueryDto,
    HistoricCloseQueryDto,
    MarketDataResponseDto,
    ProductResponseDto,
    SpotStatusResponseDto,
    RecalculateOverridesDto,
} from '../../common/dto/dtos';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { getYesterday } from '../../common/utils/date.utils';

@RequiresCapability('pricingWorkbook')
@RequiresPermission('page.dashboard')
@ApiTags('market-data')
@Controller('market-data')
export class MarketDataController {
    constructor(
        private readonly marketDataService: MarketDataService,
        private readonly intraday: IntradaySpotService,
    ) {}

    @ApiOperation({
        summary: "Today's intraday spot prices (the chart's 1D range)",
        description:
            'Every stored point since midnight Dublin time, for each metal, oldest first.',
    })
    @Get('intraday')
    @RequiresAnyPermission('page.dashboard', 'analytics.market')
    async getIntraday() {
        return this.intraday.today();
    }

    @ApiOperation({
        summary: 'Get application market data',
        description:
            'Loads spot prices, historic spot prices (for charting), and products priced against current spot.',
    })
    @ApiResponse({
        status: 200,
        description: 'Market data retrieved successfully',
        type: MarketDataResponseDto,
    })
    @Get()
    async getMarketData(): Promise<MarketDataResponseDto> {
        return this.marketDataService.getMarketData();
    }

    @ApiOperation({
        summary: 'Get the spot-price status (polled by the dashboard)',
        description:
            'When the prices shown were struck (vendor time) and last fetched, and whether ' +
            'auto-refresh is paused. No products or history. Never calls the vendor while ' +
            'the price cron is paused.',
    })
    @ApiResponse({
        status: 200,
        description: 'Spot-price status',
        type: SpotStatusResponseDto,
    })
    @Get('spot-status')
    async getSpotStatus(): Promise<SpotStatusResponseDto> {
        return this.marketDataService.getSpotStatus();
    }

    @ApiOperation({
        summary: 'Recalculate product prices with manual spot overrides',
        description:
            'Lets the UI preview "what if" pricing using user-supplied spot prices ' +
            'for one or more metals. Falls back to live spot prices for any metal not ' +
            'overridden. Does not persist anything.',
    })
    @ApiResponse({
        status: 200,
        description: 'Products recalculated successfully',
        type: [ProductResponseDto],
    })
    @Post('recalculate')
    async recalculate(
        @Body() overrides: RecalculateOverridesDto,
    ): Promise<ProductResponseDto[]> {
        return this.marketDataService.recalculate(overrides);
    }

    @ApiOperation({
        summary: 'Refresh market data',
        description:
            'Fetches latest EUR and GBP metal spot prices, updates cache/database, ' +
            'and returns the refreshed market snapshot.',
    })
    @ApiResponse({
        status: 200,
        description: 'Market data refreshed successfully',
        type: MarketDataResponseDto,
    })
    // Any signed-in user (the desk's Refresh button) - the global JwtAuthGuard
    // already requires a token; this is deliberately not admin-only.
    // Each call spends paid vendor quota, so it is limited far below the global ceiling.
    @Throttle({ default: { limit: 6, ttl: 60_000 } })
    @Post('refresh')
    @ApiBearerAuth()
    async refresh(): Promise<MarketDataResponseDto> {
        return this.marketDataService.refresh();
    }

    @ApiOperation({
        summary: "Debug: fetch one day's historic close",
        description:
            'Fetches and stores the historic close for a single date (defaults to yesterday). For manual/debug use, not the regular seeding flow.',
    })
    @ApiResponse({
        status: 200,
        description: 'Historic close fetched successfully',
    })
    @Get('historic-close/debug')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('admin')
    @ApiBearerAuth()
    async debugHistoricClose(@Query() { date }: HistoricCloseQueryDto) {
        const targetDate = date ?? getYesterday();

        await this.marketDataService.fetchHistoricClose(targetDate);

        return {
            success: true,
            date: targetDate,
        };
    }

    @Post('backfill-history')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOperation({
        summary: 'Backfill historic metal prices (admin)',
        description:
            'Fetches up to 10 years of daily closes from the vendor, a year per window (2 vendor requests each). Windows already in the database are skipped. Returns what happened to each window.',
    })
    @ApiQuery({ name: 'years', required: false, type: Number })
    backfillHistory(@Query() { years }: BackfillHistoryQueryDto) {
        return this.marketDataService.backfillHistory(years);
    }

    @Post('seed-history')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOperation({
        summary: 'Seed historic metal prices',
        description:
            'Fetches the last year of historic metal prices from MetalPriceAPI and stores them in the database.',
    })
    @ApiResponse({
        status: 201,
        description: 'Historic prices seeded successfully',
    })
    async seedHistory(): Promise<void> {
        await this.marketDataService.seedHistoricPrices();
    }
}
