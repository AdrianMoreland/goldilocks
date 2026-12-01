import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { PermissionKey } from '@goldilocks/shared-types';
import {
    RequiresAnyPermission,
    RequiresPermission,
} from '../decorators/permission.decorator';
import { PermissionGuard } from './permission.guard';

@RequiresPermission('analytics.stock')
class OpsController {
    summary() {
        return [];
    }
}

class MixedController {
    open() {
        return [];
    }

    @RequiresPermission('analytics.market')
    pricing() {
        return [];
    }
}

@RequiresPermission('page.dashboard')
class EitherController {
    @RequiresAnyPermission('page.dashboard', 'analytics.market')
    intraday() {
        return [];
    }

    @RequiresAnyPermission('page.dashboard', 'analytics.market')
    @RequiresPermission('analytics.stock')
    both() {
        return [];
    }

    plain() {
        return [];
    }
}

function contextFor(
    controller: new () => object,
    method: string,
    user: { id: string } | undefined,
): ExecutionContext {
    return {
        getClass: () => controller,
        getHandler: () =>
            (controller.prototype as Record<string, () => unknown>)[method],
        switchToHttp: () => ({ getRequest: () => ({ user }) }),
    } as unknown as ExecutionContext;
}

function guardHolding(held: PermissionKey[]) {
    const permissions = { forUser: jest.fn().mockResolvedValue(held) };
    return {
        guard: new PermissionGuard(new Reflector(), permissions as never),
        permissions,
    };
}

describe('PermissionGuard', () => {
    it('lets a route without @RequiresPermission through without looking anything up', async () => {
        const { guard, permissions } = guardHolding([]);
        await expect(
            guard.canActivate(
                contextFor(MixedController, 'open', { id: 'u1' }),
            ),
        ).resolves.toBe(true);
        expect(permissions.forUser).not.toHaveBeenCalled();
    });

    it('allows a person who holds the permission on the handler', async () => {
        const { guard } = guardHolding(['analytics.market']);
        await expect(
            guard.canActivate(
                contextFor(MixedController, 'pricing', { id: 'u1' }),
            ),
        ).resolves.toBe(true);
    });

    it('refuses a person without it, with the generic message', async () => {
        const { guard } = guardHolding(['analytics.market']);
        await expect(
            guard.canActivate(
                contextFor(OpsController, 'summary', { id: 'u1' }),
            ),
        ).rejects.toThrow(new ForbiddenException('Insufficient permissions'));
    });

    it('applies a class-level permission to every route in the controller', async () => {
        const { guard } = guardHolding(['analytics.stock']);
        await expect(
            guard.canActivate(
                contextFor(OpsController, 'summary', { id: 'u1' }),
            ),
        ).resolves.toBe(true);
    });

    it('fails closed when there is no signed-in user', async () => {
        const { guard } = guardHolding(['analytics.stock']);
        await expect(
            guard.canActivate(contextFor(OpsController, 'summary', undefined)),
        ).rejects.toThrow(ForbiddenException);
    });

    describe('any-of routes', () => {
        const run = (held: PermissionKey[], method: string) =>
            guardHolding(held).guard.canActivate(
                contextFor(EitherController, method, { id: 'u1' }),
            );

        it('lets in someone who holds only the first key', async () => {
            await expect(run(['page.dashboard'], 'intraday')).resolves.toBe(
                true,
            );
        });

        it('lets in someone who holds only the second key, despite the class-level key', async () => {
            await expect(run(['analytics.market'], 'intraday')).resolves.toBe(
                true,
            );
        });

        it('refuses someone who holds neither', async () => {
            await expect(run(['analytics.trade'], 'intraday')).rejects.toThrow(
                new ForbiddenException('Insufficient permissions'),
            );
            await expect(run([], 'intraday')).rejects.toThrow(
                ForbiddenException,
            );
        });

        it('still requires the route’s own all-of keys', async () => {
            await expect(run(['analytics.market'], 'both')).rejects.toThrow(
                ForbiddenException,
            );
            await expect(
                run(['analytics.market', 'analytics.stock'], 'both'),
            ).resolves.toBe(true);
        });

        it('keeps the class-level key for routes that are not any-of', async () => {
            await expect(run(['analytics.market'], 'plain')).rejects.toThrow(
                ForbiddenException,
            );
            await expect(run(['page.dashboard'], 'plain')).resolves.toBe(true);
        });
    });
});
