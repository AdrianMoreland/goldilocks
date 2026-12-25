import { Body, Controller, Get, Put, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
    ChatbotAnalytics,
    HeldCutoff,
    MoneyAnalytics,
    StockExtraAnalytics,
    TokenAnalytics,
    CustomersAnalytics,
    InventoryAnalytics,
    OpsAnalytics,
    OrdersAnalytics,
    PricingAnalytics,
    SalesAnalytics,
    SpotHistoryAnalytics,
} from '@goldilocks/shared-types';
import { RequiresCapability } from '../../common/decorators/capability.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import {
    RequiresAnyPermission,
    RequiresPermission,
} from '../../common/decorators/permission.decorator';
import type { RequestWithUser } from '../../common/guards/jwt-auth.guard';
import { AnalyticsQueryDto, HeldCutoffDto } from '../../common/dto/dtos';
import { AnalyticsService } from './analytics.service';
import { stockExtraFor } from './stock-extra.filter';
import { PermissionsService } from '../permissions/permissions.service';
import { HeldCutoffService } from './held-cutoff.service';

/** One route per Analytics tab, each behind that tab's permission. Read-only; cached 5 minutes. */
@ApiTags('analytics')
@ApiBearerAuth()
@RequiresCapability('pricingWorkbook')
@RequiresPermission('page.analytics')
@Controller('analytics')
export class AnalyticsController {
    constructor(
        private readonly analytics: AnalyticsService,
        private readonly heldCutoff: HeldCutoffService,
        private readonly permissions: PermissionsService,
    ) {}

    @Get('spot')
    @RequiresPermission('analytics.market')
    @ApiOperation({ summary: 'Pricing tab: spot, premiums, market modes' })
    spot(@Query() { preset }: AnalyticsQueryDto): Promise<PricingAnalytics> {
        return this.analytics.pricing(preset);
    }

    @Get('spot-history')
    @RequiresPermission('analytics.market')
    @ApiOperation({
        summary: 'Market tab, Max range: every stored daily close',
    })
    spotHistory(): Promise<SpotHistoryAnalytics> {
        return this.analytics.spotHistory();
    }

    @Get('sales')
    @RequiresPermission('analytics.trade')
    @ApiOperation({
        summary: 'Sales & margin tab: profit, margin, products, branches',
    })
    sales(@Query() { preset }: AnalyticsQueryDto): Promise<SalesAnalytics> {
        return this.analytics.sales(preset);
    }

    @Get('orders')
    @RequiresPermission('analytics.trade')
    @ApiOperation({
        summary: 'Orders tab: conversion, step times, waiting orders',
    })
    orders(@Query() { preset }: AnalyticsQueryDto): Promise<OrdersAnalytics> {
        return this.analytics.orders(preset);
    }

    @Get('inventory')
    @RequiresPermission('analytics.stock')
    @ApiOperation({
        summary: 'Inventory tab: pieces by branch, low lines, movements',
    })
    inventory(
        @Query() { preset }: AnalyticsQueryDto,
    ): Promise<InventoryAnalytics> {
        return this.analytics.inventory(preset);
    }

    @Get('customers')
    @RequiresPermission('analytics.trade')
    @ApiOperation({ summary: 'Customers & invoices tab' })
    customers(
        @Query() { preset }: AnalyticsQueryDto,
    ): Promise<CustomersAnalytics> {
        return this.analytics.customers(preset);
    }

    @Get('ai')
    @RequiresPermission('assistant.usage')
    @ApiOperation({
        summary: 'Chatbot tab: questions, outcomes, cost, feedback',
    })
    ai(@Query() { preset }: AnalyticsQueryDto): Promise<ChatbotAnalytics> {
        return this.analytics.chatbot(preset);
    }

    @Get('ai-ratings')
    @RequiresPermission('assistant.usage')
    @ApiOperation({ summary: 'Assistant answer ratings: counts only' })
    aiRatings(
        @Query() { preset }: AnalyticsQueryDto,
    ): Promise<ChatbotAnalytics['feedback']> {
        return this.analytics.ratings(preset);
    }

    @Get('ops')
    @Roles('admin')
    @ApiOperation({ summary: 'Price feed and imports (admin)' })
    ops(@Query() { preset }: AnalyticsQueryDto): Promise<OpsAnalytics> {
        return this.analytics.ops(preset);
    }

    @Get('money')
    @RequiresPermission('analytics.trade')
    @ApiOperation({
        summary:
            'Money: tradesheet money, flow, quotes, sheet against the books',
    })
    money(@Query() { preset }: AnalyticsQueryDto): Promise<MoneyAnalytics> {
        return this.analytics.money(preset);
    }

    @Get('stock-extra')
    // The Market, Trade and Stock tabs all read it. "Any of" replaces the class's page key, so it is set again here.
    @RequiresPermission('page.analytics')
    @RequiresAnyPermission(
        'analytics.trade',
        'analytics.market',
        'analytics.stock',
    )
    @ApiOperation({
        summary: 'Stock & orders: goods held for customers, states per month',
    })
    async stockExtra(
        @Query() { preset }: AnalyticsQueryDto,
        @Req() req: RequestWithUser,
    ): Promise<StockExtraAnalytics> {
        const [data, held] = await Promise.all([
            this.analytics.stockExtra(preset),
            this.permissions.forUser(req.user),
        ]);
        return stockExtraFor(data, held);
    }

    @Get('tokens')
    @RequiresPermission('assistant.usage')
    @ApiOperation({ summary: 'Assistant usage: tokens and cost per day' })
    tokens(@Query() { preset }: AnalyticsQueryDto): Promise<TokenAnalytics> {
        return this.analytics.tokens(preset);
    }

    @Get('held-cutoff')
    @RequiresPermission('analytics.trade')
    @ApiOperation({ summary: 'The date from which held stock is counted' })
    getHeldCutoff(): Promise<HeldCutoff> {
        return this.heldCutoff.get();
    }

    @Put('held-cutoff')
    @Roles('admin')
    @ApiOperation({ summary: 'Change the held cut-off date (admin)' })
    saveHeldCutoff(
        @Req() req: RequestWithUser,
        @Body() body: HeldCutoffDto,
    ): Promise<HeldCutoff> {
        return this.heldCutoff.save(body, req.user.email);
    }
}
