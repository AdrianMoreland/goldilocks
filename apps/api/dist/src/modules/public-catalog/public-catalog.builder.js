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
Object.defineProperty(exports, "__esModule", { value: true });
exports.PublicCatalogBuilder = void 0;
const common_1 = require("@nestjs/common");
const shared_types_1 = require("@goldilocks/shared-types");
const live_stock_service_1 = require("../live-stock/live-stock.service");
const intraday_spot_service_1 = require("../market-data/intraday-spot.service");
const market_data_service_1 = require("../market-data/market-data.service");
const METAL_ORDER = ['GOLD', 'SILVER', 'PLATINUM', 'PALLADIUM'];
function round2(value) {
    return Math.round((value + Number.EPSILON) * 100) / 100;
}
function round4(value) {
    return Math.round((value + Number.EPSILON) * 10000) / 10000;
}
let PublicCatalogBuilder = class PublicCatalogBuilder {
    marketData;
    liveStock;
    intraday;
    constructor(marketData, liveStock, intraday) {
        this.marketData = marketData;
        this.liveStock = liveStock;
        this.intraday = intraday;
    }
    async build(now = new Date()) {
        const [quote, levels, history] = await Promise.all([
            this.marketData.getPublicQuote(),
            this.liveStock.productLevels(),
            this.intraday.lastDay(now),
        ]);
        const levelOf = new Map(levels.map((l) => [l.productId, l]));
        const freshness = (0, shared_types_1.spotFreshness)({
            snapshotAt: quote.snapshotAt,
            lastFetchAt: quote.lastFetchAt,
            now,
        });
        const stale = quote.degradedMetals.length > 0 ||
            quote.hasFallback ||
            freshness.state === 'stale' ||
            freshness.state === 'unknown';
        const buybackPerGram = new Map();
        const heaviest = new Map();
        for (const p of quote.products) {
            if (!p.isActive || p.weight <= 0 || p.priceBuy <= 0)
                continue;
            if (p.weight > (heaviest.get(p.metalType) ?? 0)) {
                heaviest.set(p.metalType, p.weight);
                buybackPerGram.set(p.metalType, round4(p.priceBuy / p.weight));
            }
        }
        const spot = METAL_ORDER.flatMap((metal) => {
            const s = quote.spots.find((x) => x.metalType === metal);
            return s
                ? [
                    {
                        metal,
                        eurPerOz: round2(s.priceEur),
                        changePct: s.changePercent,
                        buybackPerGram: buybackPerGram.get(metal) ?? null,
                        history24h: stale
                            ? []
                            : (0, shared_types_1.downsampleSeries)(history.get(metal) ?? []),
                    },
                ]
                : [];
        });
        const products = quote.products
            .filter((p) => p.isActive)
            .map((p) => {
            const sellPrice = p.priceSell;
            const level = levelOf.get(p.id);
            const branches = (0, shared_types_1.publicBranches)(level?.branches);
            const availability = level
                ? branches.length > 0
                    ? 'in-stock'
                    : 'supplier-order'
                : (0, shared_types_1.publicAvailability)(p.stock);
            return {
                id: p.id,
                slug: (0, shared_types_1.publicSlug)(p.sku),
                sku: p.sku,
                name: p.name,
                metal: p.metalType,
                category: (0, shared_types_1.publicCategory)(p.category, p.sku),
                weightGrams: p.weight,
                mint: (0, shared_types_1.publicMint)(p.name),
                availability,
                branches,
                lowStock: branches.length > 0 && level?.state === 'LOW',
                sellPrice,
                buybackPrice: p.priceBuy > 0 ? p.priceBuy : null,
                pricePerGram: sellPrice !== null && p.weight > 0
                    ? round2(sellPrice / p.weight)
                    : null,
            };
        });
        return shared_types_1.publicCatalogSchema.parse({
            asOf: quote.snapshotAt ?? now.toISOString(),
            stale,
            spot,
            products,
        });
    }
};
exports.PublicCatalogBuilder = PublicCatalogBuilder;
exports.PublicCatalogBuilder = PublicCatalogBuilder = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [market_data_service_1.MarketDataService,
        live_stock_service_1.LiveStockService,
        intraday_spot_service_1.IntradaySpotService])
], PublicCatalogBuilder);
//# sourceMappingURL=public-catalog.builder.js.map