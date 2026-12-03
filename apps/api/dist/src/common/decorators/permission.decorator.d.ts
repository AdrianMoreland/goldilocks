import type { PermissionKey } from '@goldilocks/shared-types';
export declare const PERMISSION_KEY = "requiredPermission";
export declare const RequiresPermission: (permission: PermissionKey) => import("@nestjs/common").CustomDecorator<string>;
export declare const ANY_PERMISSION_KEY = "requiredAnyPermission";
export declare const RequiresAnyPermission: (...permissions: PermissionKey[]) => import("@nestjs/common").CustomDecorator<string>;
//# sourceMappingURL=permission.decorator.d.ts.map