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
exports.AnalyticsController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const capability_decorator_1 = require("../../common/decorators/capability.decorator");
const roles_decorator_1 = require("../../common/decorators/roles.decorator");
const permission_decorator_1 = require("../../common/decorators/permission.decorator");
const dtos_1 = require("../../common/dto/dtos");
const analytics_service_1 = require("./analytics.service");
const stock_extra_filter_1 = require("./stock-extra.filter");
const permissions_service_1 = require("../permissions/permissions.service");
const held_cutoff_service_1 = require("./held-cutoff.service");
let AnalyticsController = class AnalyticsController {
    analytics;
    heldCutoff;
    permissions;
    constructor(analytics, heldCutoff, permissions) {
        this.analytics = analytics;
        this.heldCutoff = heldCutoff;
        this.permissions = permissions;
    }
    spot({ preset }) {
        return this.analytics.pricing(preset);
    }
    sales({ preset }) {
        return this.analytics.sales(preset);
    }
    orders({ preset }) {
        return this.analytics.orders(preset);
    }
    inventory({ preset }) {
        return this.analytics.inventory(preset);
    }
    customers({ preset }) {
        return this.analytics.customers(preset);
    }
    ai({ preset }) {
        return this.analytics.chatbot(preset);
    }
    ops({ preset }) {
        return this.analytics.ops(preset);
    }
    money({ preset }) {
        return this.analytics.money(preset);
    }
    async stockExtra({ preset }, req) {
        const [data, held] = await Promise.all([
            this.analytics.stockExtra(preset),
            this.permissions.forUser(req.user),
        ]);
        return (0, stock_extra_filter_1.stockExtraFor)(data, held);
    }
    tokens({ preset }) {
        return this.analytics.tokens(preset);
    }
    getHeldCutoff() {
        return this.heldCutoff.get();
    }
    saveHeldCutoff(req, body) {
        return this.heldCutoff.save(body, req.user.email);
    }
};
exports.AnalyticsController = AnalyticsController;
__decorate([
    (0, common_1.Get)('spot'),
    (0, permission_decorator_1.RequiresPermission)('analytics.market'),
    (0, swagger_1.ApiOperation)({ summary: 'Pricing tab: spot, premiums, market modes' }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [dtos_1.AnalyticsQueryDto]),
    __metadata("design:returntype", Promise)
], AnalyticsController.prototype, "spot", null);
__decorate([
    (0, common_1.Get)('sales'),
    (0, permission_decorator_1.RequiresPermission)('analytics.trade'),
    (0, swagger_1.ApiOperation)({
        summary: 'Sales & margin tab: profit, margin, products, branches',
    }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [dtos_1.AnalyticsQueryDto]),
    __metadata("design:returntype", Promise)
], AnalyticsController.prototype, "sales", null);
__decorate([
    (0, common_1.Get)('orders'),
    (0, permission_decorator_1.RequiresPermission)('analytics.trade'),
    (0, swagger_1.ApiOperation)({
        summary: 'Orders tab: conversion, step times, waiting orders',
    }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [dtos_1.AnalyticsQueryDto]),
    __metadata("design:returntype", Promise)
], AnalyticsController.prototype, "orders", null);
__decorate([
    (0, common_1.Get)('inventory'),
    (0, permission_decorator_1.RequiresPermission)('analytics.stock'),
    (0, swagger_1.ApiOperation)({
        summary: 'Inventory tab: pieces by branch, low lines, movements',
    }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [dtos_1.AnalyticsQueryDto]),
    __metadata("design:returntype", Promise)
], AnalyticsController.prototype, "inventory", null);
__decorate([
    (0, common_1.Get)('customers'),
    (0, permission_decorator_1.RequiresPermission)('analytics.trade'),
    (0, swagger_1.ApiOperation)({ summary: 'Customers & invoices tab' }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [dtos_1.AnalyticsQueryDto]),
    __metadata("design:returntype", Promise)
], AnalyticsController.prototype, "customers", null);
__decorate([
    (0, common_1.Get)('ai'),
    (0, permission_decorator_1.RequiresPermission)('assistant.usage'),
    (0, swagger_1.ApiOperation)({
        summary: 'Chatbot tab: questions, outcomes, cost, feedback',
    }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [dtos_1.AnalyticsQueryDto]),
    __metadata("design:returntype", Promise)
], AnalyticsController.prototype, "ai", null);
__decorate([
    (0, common_1.Get)('ops'),
    (0, roles_decorator_1.Roles)('admin'),
    (0, swagger_1.ApiOperation)({ summary: 'Price feed and imports (admin)' }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [dtos_1.AnalyticsQueryDto]),
    __metadata("design:returntype", Promise)
], AnalyticsController.prototype, "ops", null);
__decorate([
    (0, common_1.Get)('money'),
    (0, permission_decorator_1.RequiresPermission)('analytics.trade'),
    (0, swagger_1.ApiOperation)({
        summary: 'Money: tradesheet money, flow, quotes, sheet against the books',
    }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [dtos_1.AnalyticsQueryDto]),
    __metadata("design:returntype", Promise)
], AnalyticsController.prototype, "money", null);
__decorate([
    (0, common_1.Get)('stock-extra'),
    (0, permission_decorator_1.RequiresPermission)('page.analytics'),
    (0, permission_decorator_1.RequiresAnyPermission)('analytics.trade', 'analytics.market', 'analytics.stock'),
    (0, swagger_1.ApiOperation)({
        summary: 'Stock & orders: goods held for customers, states per month',
    }),
    __param(0, (0, common_1.Query)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [dtos_1.AnalyticsQueryDto, Object]),
    __metadata("design:returntype", Promise)
], AnalyticsController.prototype, "stockExtra", null);
__decorate([
    (0, common_1.Get)('tokens'),
    (0, permission_decorator_1.RequiresPermission)('assistant.usage'),
    (0, swagger_1.ApiOperation)({ summary: 'Assistant usage: tokens and cost per day' }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [dtos_1.AnalyticsQueryDto]),
    __metadata("design:returntype", Promise)
], AnalyticsController.prototype, "tokens", null);
__decorate([
    (0, common_1.Get)('held-cutoff'),
    (0, permission_decorator_1.RequiresPermission)('analytics.trade'),
    (0, swagger_1.ApiOperation)({ summary: 'The date from which held stock is counted' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AnalyticsController.prototype, "getHeldCutoff", null);
__decorate([
    (0, common_1.Put)('held-cutoff'),
    (0, roles_decorator_1.Roles)('admin'),
    (0, swagger_1.ApiOperation)({ summary: 'Change the held cut-off date (admin)' }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, dtos_1.HeldCutoffDto]),
    __metadata("design:returntype", Promise)
], AnalyticsController.prototype, "saveHeldCutoff", null);
exports.AnalyticsController = AnalyticsController = __decorate([
    (0, swagger_1.ApiTags)('analytics'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, capability_decorator_1.RequiresCapability)('pricingWorkbook'),
    (0, permission_decorator_1.RequiresPermission)('page.analytics'),
    (0, common_1.Controller)('analytics'),
    __metadata("design:paramtypes", [analytics_service_1.AnalyticsService,
        held_cutoff_service_1.HeldCutoffService,
        permissions_service_1.PermissionsService])
], AnalyticsController);
//# sourceMappingURL=analytics.controller.js.map