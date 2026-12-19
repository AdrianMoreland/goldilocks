import { SetMetadata } from '@nestjs/common';

/**
 * The only role names RolesGuard understands. Anything else would refuse every request (an admin
 * included), so a typo is caught when the controller is loaded and the app refuses to start.
 */
export const KNOWN_ROLES = ['admin', 'manager'] as const;

export const Roles = (...roles: string[]) => {
    const unknown = roles.filter(
        (role) => !(KNOWN_ROLES as readonly string[]).includes(role),
    );
    if (unknown.length > 0) {
        throw new Error(
            `@Roles: unknown role ${unknown.map((r) => `'${r}'`).join(', ')}. RolesGuard only knows ${KNOWN_ROLES.map((r) => `'${r}'`).join(' and ')}.`,
        );
    }
    return SetMetadata('roles', roles);
};

/**
 * Marks a route as open to every signed-in user. Under deny-by-default a route with no @Roles, no
 * permission and no @Public() is refused, so "any signed-in user" is always a decision someone wrote
 * down. An explicit empty list also overrides a class-level @Roles.
 */
export const AnySignedInUser = () => SetMetadata('roles', []);
