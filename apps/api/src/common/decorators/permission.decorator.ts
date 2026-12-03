import { SetMetadata } from '@nestjs/common';
import type { PermissionKey } from '@goldilocks/shared-types';

export const PERMISSION_KEY = 'requiredPermission';

/**
 * Marks a route or whole controller as needing a permission (role preset plus the person's own overrides, see
 * permissions.ts in shared-types). Enforced by PermissionGuard on every request. A controller's key and a route's own
 * key both count, so a route must hold every key set on it and on its class. It adds to @Roles and
 * @RequiresCapability, it does not replace them.
 */
export const RequiresPermission = (permission: PermissionKey) =>
    SetMetadata(PERMISSION_KEY, permission);

export const ANY_PERMISSION_KEY = 'requiredAnyPermission';

/**
 * Marks a route as readable with any one of the given permissions. Unlike @RequiresPermission, the route's group
 * replaces the permissions set on its class (otherwise a class-level key would still have to hold, and nothing could
 * be "either of two"). Permissions set on the route itself with @RequiresPermission still all have to hold.
 */
export const RequiresAnyPermission = (...permissions: PermissionKey[]) =>
    SetMetadata(ANY_PERMISSION_KEY, permissions);
