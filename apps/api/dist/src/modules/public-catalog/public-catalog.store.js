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
exports.PublicCatalogStore = exports.PUBLIC_CATALOG_TTL_SECONDS = exports.PUBLIC_CATALOG_CACHE_KEY = void 0;
const common_1 = require("@nestjs/common");
const cache_aside_store_base_1 = require("../../common/cache/cache-aside-store.base");
const redis_service_1 = require("../../infrastructure/redis/redis.service");
const public_catalog_builder_1 = require("./public-catalog.builder");
exports.PUBLIC_CATALOG_CACHE_KEY = 'public:catalog';
exports.PUBLIC_CATALOG_TTL_SECONDS = 30;
let PublicCatalogStore = class PublicCatalogStore extends cache_aside_store_base_1.CacheAsideStore {
    builder;
    constructor(redis, builder) {
        super(redis, exports.PUBLIC_CATALOG_TTL_SECONDS);
        this.builder = builder;
    }
    cacheKey() {
        return exports.PUBLIC_CATALOG_CACHE_KEY;
    }
    fetchFromSource() {
        return this.builder.build();
    }
};
exports.PublicCatalogStore = PublicCatalogStore;
exports.PublicCatalogStore = PublicCatalogStore = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [redis_service_1.RedisService,
        public_catalog_builder_1.PublicCatalogBuilder])
], PublicCatalogStore);
//# sourceMappingURL=public-catalog.store.js.map