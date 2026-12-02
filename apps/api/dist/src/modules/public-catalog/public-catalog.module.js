"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PublicCatalogModule = void 0;
const common_1 = require("@nestjs/common");
const live_stock_module_1 = require("../live-stock/live-stock.module");
const market_data_module_1 = require("../market-data/market-data.module");
const redis_module_1 = require("../../infrastructure/redis/redis.module");
const public_catalog_builder_1 = require("./public-catalog.builder");
const public_catalog_controller_1 = require("./public-catalog.controller");
const public_catalog_service_1 = require("./public-catalog.service");
const public_catalog_store_1 = require("./public-catalog.store");
let PublicCatalogModule = class PublicCatalogModule {
};
exports.PublicCatalogModule = PublicCatalogModule;
exports.PublicCatalogModule = PublicCatalogModule = __decorate([
    (0, common_1.Module)({
        imports: [market_data_module_1.MarketDataModule, live_stock_module_1.LiveStockModule, redis_module_1.RedisModule],
        controllers: [public_catalog_controller_1.PublicCatalogController],
        providers: [public_catalog_builder_1.PublicCatalogBuilder, public_catalog_store_1.PublicCatalogStore, public_catalog_service_1.PublicCatalogService],
    })
], PublicCatalogModule);
//# sourceMappingURL=public-catalog.module.js.map