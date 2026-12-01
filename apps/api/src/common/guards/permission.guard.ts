import {
    CanActivate,
    ExecutionContext,
    ForbiddenException,
    Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { PermissionKey } from '@goldilocks/shared-types';
import {
    ANY_PERMISSION_KEY,
    PERMISSION_KEY,
} from '../decorators/permission.decorator';
import { PermissionsService } from '../../modules/permissions/permissions.service';
import type { RequestWithUser } from './jwt-auth.guard';

/** Registered globally after JwtAuthGuard, RolesGuard and CapabilityGuard; a route must pass all of them. */
@Injectable()
export class PermissionGuard implements CanActivate {
    constructor(
        private readonly reflector: Reflector,
        private readonly permissions: PermissionsService,
    ) {}

    async canActivate(context: ExecutionContext): Promise<boolean> {
        // A route marked "any of" replaces its class's keys; its own all-of keys still have to hold.
        const anyOf = this.reflector.get<PermissionKey[] | undefined>(
            ANY_PERMISSION_KEY,
            context.getHandler(),
        );
        // Otherwise class and handler both count: a controller's page permission AND a route's own one must be held.
        const required = anyOf?.length
            ? this.reflector.getAllAndMerge<PermissionKey[]>(PERMISSION_KEY, [
                  context.getHandler(),
              ])
            : this.reflector.getAllAndMerge<PermissionKey[]>(PERMISSION_KEY, [
                  context.getHandler(),
                  context.getClass(),
              ]);
        if (!anyOf?.length && (!required || required.length === 0)) return true;

        const { user } = context.switchToHttp().getRequest<RequestWithUser>();
        // A permission on a @Public() route is a mistake; fail closed.
        if (!user) throw new ForbiddenException('Insufficient permissions');
        const held = await this.permissions.forUser(user);
        const allHeld = (required ?? []).every((key) => held.includes(key));
        const anyHeld =
            !anyOf?.length || anyOf.some((key) => held.includes(key));
        if (!allHeld || !anyHeld) {
            throw new ForbiddenException('Insufficient permissions');
        }
        return true;
    }
}
