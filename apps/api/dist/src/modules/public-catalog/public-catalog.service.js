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
var PublicCatalogService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.PublicCatalogService = exports.PUBLIC_REFRESH_COOLDOWN_SECONDS = exports.PUBLIC_REFRESH_LOCK_KEY = void 0;
const common_1 = require("@nestjs/common");
const redis_service_1 = require("../../infrastructure/redis/redis.service");
const market_data_service_1 = require("../market-data/market-data.service");
const public_catalog_builder_1 = require("./public-catalog.builder");
const public_catalog_store_1 = require("./public-catalog.store");
exports.PUBLIC_REFRESH_LOCK_KEY = 'public:catalog:refresh-lock';
exports.PUBLIC_REFRESH_COOLDOWN_SECONDS = 10 * 60;
let PublicCatalogService = PublicCatalogService_1 = class PublicCatalogService {
    store;
    builder;
    marketData;
    redis;
    logger = new common_1.Logger(PublicCatalogService_1.name);
    constructor(store, builder, marketData, redis) {
        this.store = store;
        this.builder = builder;
        this.marketData = marketData;
        this.redis = redis;
    }
    inFlight = null;
    refreshing = null;
    getCatalog() {
        if (this.inFlight)
            return this.inFlight;
        this.inFlight = (async () => (await this.store.get('all')) ?? this.builder.build())().finally(() => {
            this.inFlight = null;
        });
        return this.inFlight;
    }
    refresh() {
        if (this.refreshing)
            return this.refreshing;
        this.refreshing = this.refreshOnce().finally(() => {
            this.refreshing = null;
        });
        return this.refreshing;
    }
    async refreshOnce() {
        const current = await this.getCatalog();
        if (!current.stale)
            return current;
        const turn = await this.redis.increment(exports.PUBLIC_REFRESH_LOCK_KEY, exports.PUBLIC_REFRESH_COOLDOWN_SECONDS);
        if (turn !== 1)
            return current;
        try {
            await this.marketData.refresh();
        }
        catch (err) {
            this.logger.warn(`Shop price refresh failed: ${err instanceof Error ? err.message : String(err)}`);
            return current;
        }
        const fresh = await this.builder.build();
        await this.store.set('all', fresh);
        this.logger.log(`Shop price refresh: fetched live prices (stale=${fresh.stale})`);
        return fresh;
    }
};
exports.PublicCatalogService = PublicCatalogService;
exports.PublicCatalogService = PublicCatalogService = PublicCatalogService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [public_catalog_store_1.PublicCatalogStore,
        public_catalog_builder_1.PublicCatalogBuilder,
        market_data_service_1.MarketDataService,
        redis_service_1.RedisService])
], PublicCatalogService);
//# sourceMappingURL=public-catalog.service.js.map