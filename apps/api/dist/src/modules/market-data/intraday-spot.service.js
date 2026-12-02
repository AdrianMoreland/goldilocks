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
exports.IntradaySpotService = exports.INTRADAY_MIN_POINTS = void 0;
exports.dublinMidnight = dublinMidnight;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../infrastructure/prisma/prisma.service");
exports.INTRADAY_MIN_POINTS = 12;
const DUBLIN = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Dublin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
});
function dublinWallClockMs(instant) {
    const parts = DUBLIN.formatToParts(instant);
    const get = (t) => Number(parts.find((p) => p.type === t)?.value);
    return Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
}
function dublinMidnight(now) {
    const wall = new Date(dublinWallClockMs(now));
    const midnightAsUtc = Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate());
    const offsetAt = (instant) => dublinWallClockMs(new Date(instant)) -
        Math.floor(instant / 1000) * 1000;
    const first = midnightAsUtc - offsetAt(midnightAsUtc);
    return new Date(midnightAsUtc - offsetAt(first));
}
let IntradaySpotService = class IntradaySpotService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async lastDay(now = new Date()) {
        const rows = await this.prisma.metalSpotPrice.findMany({
            where: {
                timestamp: {
                    gte: new Date(now.getTime() - 86_400_000),
                    lte: now,
                },
            },
            orderBy: { timestamp: 'asc' },
            select: { metalType: true, priceEur: true },
        });
        const byMetal = new Map();
        for (const r of rows) {
            const list = byMetal.get(r.metalType) ?? [];
            list.push(Number(r.priceEur));
            byMetal.set(r.metalType, list);
        }
        return byMetal;
    }
    async today(now = new Date()) {
        const since = dublinMidnight(now);
        const rows = await this.prisma.metalSpotPrice.findMany({
            where: { timestamp: { gte: since } },
            orderBy: { timestamp: 'asc' },
            select: { metalType: true, priceEur: true, timestamp: true },
        });
        return {
            since: since.toISOString(),
            minPoints: exports.INTRADAY_MIN_POINTS,
            points: rows.map((r) => ({
                metalType: r.metalType,
                priceEur: Number(r.priceEur),
                timestamp: r.timestamp.toISOString(),
            })),
        };
    }
};
exports.IntradaySpotService = IntradaySpotService;
exports.IntradaySpotService = IntradaySpotService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], IntradaySpotService);
//# sourceMappingURL=intraday-spot.service.js.map