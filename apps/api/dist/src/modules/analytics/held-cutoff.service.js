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
exports.HeldCutoffService = void 0;
const common_1 = require("@nestjs/common");
const shared_types_1 = require("@goldilocks/shared-types");
const prisma_service_1 = require("../../infrastructure/prisma/prisma.service");
const audit_log_service_1 = require("../audit-log/audit-log.service");
let HeldCutoffService = class HeldCutoffService {
    prisma;
    audit;
    constructor(prisma, audit) {
        this.prisma = prisma;
        this.audit = audit;
    }
    async get() {
        const row = await this.prisma.companySetting.findUnique({
            where: { key: shared_types_1.HELD_CUTOFF_SETTING_KEY },
            select: { value: true },
        });
        const parsed = shared_types_1.HeldCutoffSchema.safeParse(row?.value);
        return parsed.success ? parsed.data : { date: shared_types_1.DEFAULT_HELD_CUTOFF };
    }
    async save(cutoff, actor) {
        await this.prisma.$transaction(async (tx) => {
            await tx.companySetting.upsert({
                where: { key: shared_types_1.HELD_CUTOFF_SETTING_KEY },
                create: {
                    key: shared_types_1.HELD_CUTOFF_SETTING_KEY,
                    value: cutoff,
                    updatedBy: actor,
                },
                update: { value: cutoff, updatedBy: actor },
            });
            await this.audit.record(actor, 'settings', `analytics held cut-off set to ${cutoff.date}`, tx);
        });
        return cutoff;
    }
};
exports.HeldCutoffService = HeldCutoffService;
exports.HeldCutoffService = HeldCutoffService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        audit_log_service_1.AuditLogService])
], HeldCutoffService);
//# sourceMappingURL=held-cutoff.service.js.map