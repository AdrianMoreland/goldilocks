import {
    type CallHandler,
    type ExecutionContext,
    Injectable,
    type NestInterceptor,
} from '@nestjs/common';
import { type Observable, tap } from 'rxjs';
import type { RequestWithUser } from '../../common/guards/jwt-auth.guard';
import { ActivityService } from './activity.service';
import { actionForRoute, detailFromParams } from './activity-routes';

/**
 * Records a staff action after each successful write that means something to a person (see activity-routes.ts).
 * Runs after the handler succeeds, never delays the response and never fails it.
 */
@Injectable()
export class ActivityInterceptor implements NestInterceptor {
    constructor(private readonly activity: ActivityService) {}

    intercept(
        context: ExecutionContext,
        next: CallHandler,
    ): Observable<unknown> {
        if (context.getType() !== 'http') return next.handle();
        const req = context.switchToHttp().getRequest<RequestWithUser>();
        return next.handle().pipe(
            tap(() => {
                const actor = req.realUser ?? req.user;
                // Express types `route` as any; the matched template is its `path`.
                const route = req.route as { path?: unknown } | undefined;
                if (!actor?.id || typeof route?.path !== 'string') return;
                const found = actionForRoute(
                    req.method,
                    `${req.baseUrl}${route.path}`,
                );
                if (found)
                    this.activity.recordAction(
                        actor.id,
                        found.area,
                        found.action,
                        detailFromParams(req.params),
                    );
            }),
        );
    }
}
