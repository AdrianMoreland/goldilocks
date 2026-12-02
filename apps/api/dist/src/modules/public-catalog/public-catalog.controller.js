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
exports.PublicCatalogController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const throttler_1 = require("@nestjs/throttler");
const public_decorator_1 = require("../../common/decorators/public.decorator");
const public_catalog_service_1 = require("./public-catalog.service");
let PublicCatalogController = class PublicCatalogController {
    service;
    constructor(service) {
        this.service = service;
    }
    getCatalog() {
        return this.service.getCatalog();
    }
    refreshCatalog() {
        return this.service.refresh();
    }
};
exports.PublicCatalogController = PublicCatalogController;
__decorate([
    (0, swagger_1.ApiOperation)({
        summary: 'Public shop catalogue',
        description: 'Active products with indicative sell prices and spot, for the public site. No login. Prices are null while the spot feed is stale.',
    }),
    (0, public_decorator_1.Public)(),
    (0, throttler_1.Throttle)({ default: { limit: 60, ttl: 60_000 } }),
    (0, common_1.Header)('Cache-Control', 'public, max-age=15'),
    (0, common_1.Get)('catalog'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], PublicCatalogController.prototype, "getCatalog", null);
__decorate([
    (0, swagger_1.ApiOperation)({
        summary: 'Refresh shop prices',
        description: 'For the shop while the price refresh job is paused. Fetches live prices only when they are stale and no shop refresh ran in the last 10 minutes; otherwise returns the current catalogue.',
    }),
    (0, public_decorator_1.Public)(),
    (0, throttler_1.Throttle)({ default: { limit: 3, ttl: 60_000 } }),
    (0, common_1.HttpCode)(200),
    (0, common_1.Post)('catalog/refresh'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], PublicCatalogController.prototype, "refreshCatalog", null);
exports.PublicCatalogController = PublicCatalogController = __decorate([
    (0, swagger_1.ApiTags)('public'),
    (0, common_1.Controller)('public'),
    __metadata("design:paramtypes", [public_catalog_service_1.PublicCatalogService])
], PublicCatalogController);
//# sourceMappingURL=public-catalog.controller.js.map