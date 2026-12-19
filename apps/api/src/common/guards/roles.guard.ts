import {
    Injectable,
    CanActivate,
    ExecutionContext,
    ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import {
    ANY_PERMISSION_KEY,
    PERMISSION_KEY,
} from '../decorators/permission.decorator';
import type { RequestWithUser } from './jwt-auth.guard';

/**
 * Checks the User row JwtAuthGuard already attached to the request -
 * previously this queried a Supabase `profiles` table that doesn't exist in
 * this schema (this app's role/admin fields live on Prisma's own `users`
 * table), so every admin-gated route was unconditionally forbidden. Must
 * run after JwtAuthGuard.
 */
@Injectable()
export class RolesGuard implements CanActivate {
    constructor(private reflector: Reflector) {}

    canActivate(context: ExecutionContext): boolean {
        // Handler first, then class: a @Roles('admin') on a whole controller must protect every
        // route in it. Reading only the handler silently left class-level roles unenforced.
        const requiredRoles = this.reflector.getAllAndOverride<string[]>(
            'roles',
            [context.getHandler(), context.getClass()],
        );
        const targets = [context.getHandler(), context.getClass()];
        // Public routes are decided by JwtAuthGuard (and their own credential check).
        if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets))
            return true;
        if (!requiredRoles) {
            // Deny by default: a route that states no role must at least be gated by a named permission. A route
            // for any signed-in user says so with @AnySignedInUser().
            const gatedByPermission =
                this.reflector.getAllAndMerge<unknown[]>(
                    PERMISSION_KEY,
                    targets,
                ).length > 0 ||
                (this.reflector.get<unknown[] | undefined>(
                    ANY_PERMISSION_KEY,
                    context.getHandler(),
                )?.length ?? 0) > 0;
            if (gatedByPermission) return true;
            throw new ForbiddenException(
                'This route does not declare who may use it',
            );
        }
        if (requiredRoles.length === 0) return true;

        const { user } = context.switchToHttp().getRequest<RequestWithUser>();
        if (!user) throw new ForbiddenException('No user found on request');

        // Any listed role is enough. The admin flag satisfies 'admin' and also 'manager', so an admin
        // is never locked out of something a manager may do.
        const isAdmin = user.admin === true;
        const isManager = isAdmin || user.role === 'MANAGER';
        const allowed =
            (requiredRoles.includes('admin') && isAdmin) ||
            (requiredRoles.includes('manager') && isManager);
        if (!allowed) throw new ForbiddenException('Insufficient permissions');

        return true;
    }
}
