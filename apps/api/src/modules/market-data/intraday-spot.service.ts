import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

/** The chart's 1D range needs at least this many points per metal; fewer and the range is offered greyed out. */
export const INTRADAY_MIN_POINTS = 12;

export interface IntradaySpotResponse {
    /** Midnight in Dublin, as an ISO instant: the start of "today". */
    since: string;
    minPoints: number;
    points: { metalType: string; priceEur: number; timestamp: string }[];
}

/** Midnight of the current day in Europe/Dublin, as a Date. */
export function dublinMidnight(now: Date): Date {
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Dublin',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
    }).formatToParts(now);
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    const sinceMidnightMs =
        ((get('hour') * 60 + get('minute')) * 60 + get('second')) * 1000 +
        now.getMilliseconds();
    return new Date(now.getTime() - sinceMidnightMs);
}

@Injectable()
export class IntradaySpotService {
    constructor(private readonly prisma: PrismaService) {}

    async today(now = new Date()): Promise<IntradaySpotResponse> {
        const since = dublinMidnight(now);
        const rows = await this.prisma.metalSpotPrice.findMany({
            where: { timestamp: { gte: since } },
            orderBy: { timestamp: 'asc' },
            select: { metalType: true, priceEur: true, timestamp: true },
        });
        return {
            since: since.toISOString(),
            minPoints: INTRADAY_MIN_POINTS,
            points: rows.map((r) => ({
                metalType: r.metalType,
                priceEur: Number(r.priceEur),
                timestamp: r.timestamp.toISOString(),
            })),
        };
    }
}
