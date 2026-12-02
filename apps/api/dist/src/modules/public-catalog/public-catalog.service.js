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
exports.PublicCatalogService = void 0;
const common_1 = require("@nestjs/common");
const public_catalog_builder_1 = require("./public-catalog.builder");
const public_catalog_store_1 = require("./public-catalog.store");
let PublicCatalogService = class PublicCatalogService {
    store;
    builder;
    constructor(store, builder) {
        this.store = store;
        this.builder = builder;
    }
    inFlight = null;
    getCatalog() {
        if (this.inFlight)
            return this.inFlight;
        this.inFlight = (async () => (await this.store.get('all')) ?? this.builder.build())().finally(() => {
            this.inFlight = null;
        });
        return this.inFlight;
    }
};
exports.PublicCatalogService = PublicCatalogService;
exports.PublicCatalogService = PublicCatalogService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [public_catalog_store_1.PublicCatalogStore,
        public_catalog_builder_1.PublicCatalogBuilder])
], PublicCatalogService);
//# sourceMappingURL=public-catalog.service.js.map