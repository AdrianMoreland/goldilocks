"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MarketDataController = void 0;
const permission_decorator_1 = require("../../common/decorators/permission.decorator");
const capability_decorator_1 = require("../../common/decorators/capability.decorator");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const throttler_1 = require("@nestjs/throttler");
const market_data_service_1 = require("./market-data.service");
const intraday_spot_service_1 = require("./intraday-spot.service");
const dtos_1 = require("../../common/dto/dtos");
const jwt_auth_guard_1 = require("../../common/guards/jwt-auth.guard");
const roles_guard_1 = require("../../common/guards/roles.guard");
const roles_decorator_1 = require("../../common/decorators/roles.decorator");
const date_utils_1 = require("../../common/utils/date.utils");
let MarketDataController = class MarketDataController {
    marketDataService;
    intraday;
    constructor(marketDataService, intraday) {
        this.marketDataService = marketDataService;
        this.intraday = intraday;
    }
    async getIntraday() {
        return this.intraday.today();
    }
    async getMarketData() {
        return this.marketDataService.getMarketData();
    }
    async getSpotStatus() {
        return this.marketDataService.getSpotStatus();
    }
    async recalculate(overrides) {
        return this.marketDataService.recalculate(overrides);
    }
    async refresh() {
        return this.marketDataService.refresh();
    }
    async debugHistoricClose({ date }) {
        const targetDate = date ?? (0, date_utils_1.getYesterday)();
        await this.marketDataService.fetchHistoricClose(targetDate);
        return {
            success: true,
            date: targetDate,
        };
    }
    backfillHistory({ years }) {
        return this.marketDataService.backfillHistory(years);
    }
    async seedHistory() {
        await this.marketDataService.seedHistoricPrices();
    }
};
exports.MarketDataController = MarketDataController;
__decorate([
    (0, swagger_1.ApiOperation)({
        summary: "Today's intraday spot prices (the chart's 1D range)",
        description: 'Every stored point since midnight Dublin time, for each metal, oldest first.',
    }),
    (0, common_1.Get)('intraday'),
    (0, permission_decorator_1.RequiresAnyPermission)('page.dashboard', 'analytics.market'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], MarketDataController.prototype, "getIntraday", null);
__decorate([
    (0, swagger_1.ApiOperation)({
        summary: 'Get application market data',
        description: 'Loads spot prices, historic spot prices (for charting), and products priced against current spot.',
    }),
    (0, swagger_1.ApiResponse)({
        status: 200,
        description: 'Market data retrieved successfully',
        type: dtos_1.MarketDataResponseDto,
    }),
    (0, common_1.Get)(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], MarketDataController.prototype, "getMarketData", null);
__decorate([
    (0, swagger_1.ApiOperation)({
        summary: 'Get the spot-price status (polled by the dashboard)',
        description: 'When the prices shown were struck (vendor time) and last fetched, and whether ' +
            'auto-refresh is paused. No products or history. Never calls the vendor while ' +
            'the price cron is paused.',
    }),
    (0, swagger_1.ApiResponse)({
        status: 200,
        description: 'Spot-price status',
        type: dtos_1.SpotStatusResponseDto,
    }),
    (0, common_1.Get)('spot-status'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], MarketDataController.prototype, "getSpotStatus", null);
__decorate([
    (0, swagger_1.ApiOperation)({
        summary: 'Recalculate product prices with manual spot overrides',
        description: 'Lets the UI preview "what if" pricing using user-supplied spot prices ' +
            'for one or more metals. Falls back to live spot prices for any metal not ' +
            'overridden. Does not persist anything.',
    }),
    (0, swagger_1.ApiResponse)({
        status: 200,
        description: 'Products recalculated successfully',
        type: [dtos_1.ProductResponseDto],
    }),
    (0, common_1.Post)('recalculate'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [dtos_1.RecalculateOverridesDto]),
    __metadata("design:returntype", Promise)
], MarketDataController.prototype, "recalculate", null);
__decorate([
    (0, swagger_1.ApiOperation)({
        summary: 'Refresh market data',
        description: 'Fetches latest EUR and GBP metal spot prices, updates cache/database, ' +
            'and returns the refreshed market snapshot.',
    }),
    (0, swagger_1.ApiResponse)({
        status: 200,
        description: 'Market data refreshed successfully',
        type: dtos_1.MarketDataResponseDto,
    }),
    (0, throttler_1.Throttle)({ default: { limit: 6, ttl: 60_000 } }),
    (0, common_1.Post)('refresh'),
    (0, swagger_1.ApiBearerAuth)(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], MarketDataController.prototype, "refresh", null);
__decorate([
    (0, swagger_1.ApiOperation)({
        summary: "Debug: fetch one day's historic close",
        description: 'Fetches and stores the historic close for a single date (defaults to yesterday). For manual/debug use, not the regular seeding flow.',
    }),
    (0, swagger_1.ApiResponse)({
        status: 200,
        description: 'Historic close fetched successfully',
    }),
    (0, common_1.Get)('historic-close/debug'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)('admin'),
    (0, swagger_1.ApiBearerAuth)(),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [dtos_1.HistoricCloseQueryDto]),
    __metadata("design:returntype", Promise)
], MarketDataController.prototype, "debugHistoricClose", null);
__decorate([
    (0, common_1.Post)('backfill-history'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)('admin'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({
        summary: 'Backfill historic metal prices (admin)',
        description: 'Fetches up to 10 years of daily closes from the vendor, a year per window (2 vendor requests each). Windows already in the database are skipped. Returns what happened to each window.',
    }),
    (0, swagger_1.ApiQuery)({ name: 'years', required: false, type: Number }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [dtos_1.BackfillHistoryQueryDto]),
    __metadata("design:returntype", void 0)
], MarketDataController.prototype, "backfillHistory", null);
__decorate([
    (0, common_1.Post)('seed-history'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)('admin'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({
        summary: 'Seed historic metal prices',
        description: 'Fetches the last year of historic metal prices from MetalPriceAPI and stores them in the database.',
    }),
    (0, swagger_1.ApiResponse)({
        status: 201,
        description: 'Historic prices seeded successfully',
    }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], MarketDataController.prototype, "seedHistory", null);
exports.MarketDataController = MarketDataController = __decorate([
    (0, capability_decorator_1.RequiresCapability)('pricingWorkbook'),
    (0, permission_decorator_1.RequiresPermission)('page.dashboard'),
    (0, swagger_1.ApiTags)('market-data'),
    (0, common_1.Controller)('market-data'),
    __metadata("design:paramtypes", [market_data_service_1.MarketDataService,
        intraday_spot_service_1.IntradaySpotService])
], MarketDataController);
//# sourceMappingURL=market-data.controller.js.map