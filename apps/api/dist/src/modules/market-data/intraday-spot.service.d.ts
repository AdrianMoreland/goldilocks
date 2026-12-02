import { PrismaService } from '../../infrastructure/prisma/prisma.service';
export declare const INTRADAY_MIN_POINTS = 12;
export interface IntradaySpotResponse {
    since: string;
    minPoints: number;
    points: {
        metalType: string;
        priceEur: number;
        timestamp: string;
    }[];
}
export declare function dublinMidnight(now: Date): Date;
export declare class IntradaySpotService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    lastDay(now?: Date): Promise<Map<string, number[]>>;
    today(now?: Date): Promise<IntradaySpotResponse>;
}
//# sourceMappingURL=intraday-spot.service.d.ts.map