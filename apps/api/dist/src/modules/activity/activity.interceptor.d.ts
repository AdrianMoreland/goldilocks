import { type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common';
import { type Observable } from 'rxjs';
import { ActivityService } from './activity.service';
export declare class ActivityInterceptor implements NestInterceptor {
    private readonly activity;
    constructor(activity: ActivityService);
    intercept(context: ExecutionContext, next: CallHandler): Observable<unknown>;
}
//# sourceMappingURL=activity.interceptor.d.ts.map