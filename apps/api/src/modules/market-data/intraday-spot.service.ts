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

/** Dublin's wall clock at an instant, read as if it were UTC. */
function dublinWallClockMs(instant: Date): number {
    const parts = DUBLIN.formatToParts(instant);
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    return Date.UTC(
        get('year'),
        get('month') - 1,
        get('day'),
        get('hour'),
        get('minute'),
        get('second'),
    );
}

/**
 * Midnight of the current day in Europe/Dublin, as a Date. Takes the Dublin calendar date, then finds the instant at
 * which Dublin's clock reads 00:00 on it, so a 23-hour or 25-hour day (the last Sundays of March and October) still
 * starts at its own midnight.
 */
export function dublinMidnight(now: Date): Date {
    const wall = new Date(dublinWallClockMs(now));
    const midnightAsUtc = Date.UTC(
        wall.getUTCFullYear(),
        wall.getUTCMonth(),
        wall.getUTCDate(),
    );
    // Dublin is UTC+0 or UTC+1. Take the offset in force near that midnight, then once more at the result, which
    // settles it when the clocks change a few hours after midnight.
    const offsetAt = (instant: number) =>
        dublinWallClockMs(new Date(instant)) -
        Math.floor(instant / 1000) * 1000;
    const first = midnightAsUtc - offsetAt(midnightAsUtc);
    return new Date(midnightAsUtc - offsetAt(first));
}

@Injectable()
export class IntradaySpotService {
    constructor(private readonly prisma: PrismaService) {}

    /** Euro prices per metal over the 24 hours before `now`, oldest first. For the public site's ticker sparklines. */
    async lastDay(now = new Date()): Promise<Map<string, number[]>> {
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
        const byMetal = new Map<string, number[]>();
        for (const r of rows) {
            const list = byMetal.get(r.metalType) ?? [];
            list.push(Number(r.priceEur));
            byMetal.set(r.metalType, list);
        }
        return byMetal;
    }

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
