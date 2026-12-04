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
exports.AdminActivityController = exports.ActivityController = exports.actorOf = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const jwt_auth_guard_1 = require("../../common/guards/jwt-auth.guard");
const roles_guard_1 = require("../../common/guards/roles.guard");
const roles_decorator_1 = require("../../common/decorators/roles.decorator");
const dtos_1 = require("../../common/dto/dtos");
const activity_service_1 = require("./activity.service");
const actorOf = (req) => req.realUser ?? req.user;
exports.actorOf = actorOf;
let ActivityController = class ActivityController {
    activity;
    constructor(activity) {
        this.activity = activity;
    }
    async record(req, body) {
        await this.activity.record((0, exports.actorOf)(req).id, body);
    }
};
exports.ActivityController = ActivityController;
__decorate([
    (0, common_1.Post)(),
    (0, common_1.HttpCode)(204),
    (0, swagger_1.ApiOperation)({
        summary: 'Record a batch of page views, actions and active seconds for the signed-in person',
    }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, dtos_1.ActivityBatchDto]),
    __metadata("design:returntype", Promise)
], ActivityController.prototype, "record", null);
exports.ActivityController = ActivityController = __decorate([
    (0, swagger_1.ApiTags)('activity'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Controller)('activity'),
    __metadata("design:paramtypes", [activity_service_1.ActivityService])
], ActivityController);
let AdminActivityController = class AdminActivityController {
    activity;
    constructor(activity) {
        this.activity = activity;
    }
    viewer(req) {
        const me = (0, exports.actorOf)(req);
        return { id: me.id, email: me.email };
    }
    overview(req, { preset }) {
        return this.activity.overview(preset, this.viewer(req));
    }
    person(req, id, { preset }) {
        return this.activity.person(id, preset, this.viewer(req));
    }
};
exports.AdminActivityController = AdminActivityController;
__decorate([
    (0, common_1.Get)(),
    (0, swagger_1.ApiOperation)({
        summary: 'Who uses the app, when, where and what they do, for a range',
    }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, dtos_1.AnalyticsQueryDto]),
    __metadata("design:returntype", Promise)
], AdminActivityController.prototype, "overview", null);
__decorate([
    (0, common_1.Get)('people/:id'),
    (0, swagger_1.ApiOperation)({
        summary: "One person's activity for a range, plus their last 12 months",
    }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, dtos_1.AnalyticsQueryDto]),
    __metadata("design:returntype", Promise)
], AdminActivityController.prototype, "person", null);
exports.AdminActivityController = AdminActivityController = __decorate([
    (0, swagger_1.ApiTags)('admin'),
    (0, common_1.Controller)('admin/activity'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)('admin'),
    (0, swagger_1.ApiBearerAuth)(),
    __metadata("design:paramtypes", [activity_service_1.ActivityService])
], AdminActivityController);
//# sourceMappingURL=activity.controller.js.map