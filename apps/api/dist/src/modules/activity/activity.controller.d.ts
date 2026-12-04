import type { ActivityOverview, ActivityPersonDetail } from '@goldilocks/shared-types';
import { type RequestWithUser } from '../../common/guards/jwt-auth.guard';
import { ActivityBatchDto, AnalyticsQueryDto } from '../../common/dto/dtos';
import { ActivityService } from './activity.service';
export declare const actorOf: (req: RequestWithUser) => import("../auth/auth.service").AuthenticatedUser;
export declare class ActivityController {
    private readonly activity;
    constructor(activity: ActivityService);
    record(req: RequestWithUser, body: ActivityBatchDto): Promise<void>;
}
export declare class AdminActivityController {
    private readonly activity;
    constructor(activity: ActivityService);
    private viewer;
    overview(req: RequestWithUser, { preset }: AnalyticsQueryDto): Promise<ActivityOverview>;
    person(req: RequestWithUser, id: string, { preset }: AnalyticsQueryDto): Promise<ActivityPersonDetail>;
}
//# sourceMappingURL=activity.controller.d.ts.map