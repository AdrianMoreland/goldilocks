import { ConfigService } from '@nestjs/config';
import { type ActivityArea, type ActivityBatch, type ActivityOverview, type ActivityPersonDetail, type AnalyticsPreset } from '@goldilocks/shared-types';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { RedisService } from '../../infrastructure/redis/redis.service';
export declare const ACTIVITY_RETENTION_DAYS = 396;
export interface ActivityViewer {
    id: string;
    email: string;
}
export declare class ActivityService {
    private readonly prisma;
    private readonly redis;
    private readonly config;
    private readonly logger;
    constructor(prisma: PrismaService, redis: RedisService, config: ConfigService);
    record(userId: string, batch: ActivityBatch, now?: Date): Promise<{
        saved: number;
    }>;
    recordAction(userId: string, area: ActivityArea, action: string, detail?: string): void;
    purge(now?: Date): Promise<void>;
    private privateEmails;
    private visiblePeople;
    overview(preset: AnalyticsPreset, viewer: ActivityViewer): Promise<ActivityOverview>;
    person(id: string, preset: AnalyticsPreset, viewer: ActivityViewer): Promise<ActivityPersonDetail>;
    private totals;
    private personRows;
    private feed;
    private heat;
    private ranked;
    private buildOverview;
    private buildPerson;
}
//# sourceMappingURL=activity.service.d.ts.map