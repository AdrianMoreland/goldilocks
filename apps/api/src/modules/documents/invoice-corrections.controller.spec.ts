import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { PermissionKey } from '@goldilocks/shared-types';
import { PermissionGuard } from '../../common/guards/permission.guard';
import {
    BcFollowUpsController,
    InvoiceCorrectionsController,
} from './invoice-corrections.controller';

type Cls = typeof InvoiceCorrectionsController | typeof BcFollowUpsController;

function context(cls: Cls, handler: string) {
    return {
        getClass: () => cls,
        getHandler: () =>
            (cls.prototype as unknown as Record<string, () => void>)[handler],
        switchToHttp: () => ({ getRequest: () => ({ user: { id: 'u1' } }) }),
    } as unknown as ExecutionContext;
}

const guardHolding = (held: PermissionKey[]) =>
    new PermissionGuard(new Reflector(), {
        forUser: jest.fn().mockResolvedValue(held),
    } as never);

const routes: [Cls, string][] = [
    [InvoiceCorrectionsController, 'upload'],
    [InvoiceCorrectionsController, 'state'],
    [InvoiceCorrectionsController, 'apply'],
    [InvoiceCorrectionsController, 'download'],
    [BcFollowUpsController, 'list'],
    [BcFollowUpsController, 'done'],
];

describe('invoice correction routes', () => {
    it.each(routes)(
        '%p %s needs documents.correct-invoice',
        async (cls, route) => {
            await expect(
                guardHolding([
                    'page.documents',
                    'documents.generate',
                ]).canActivate(context(cls, route)),
            ).rejects.toThrow(ForbiddenException);
        },
    );

    it.each(routes)(
        '%p %s needs the Documents page too',
        async (cls, route) => {
            await expect(
                guardHolding(['documents.correct-invoice']).canActivate(
                    context(cls, route),
                ),
            ).rejects.toThrow(ForbiddenException);
        },
    );

    it.each(routes)(
        '%p %s lets in a person holding both',
        async (cls, route) => {
            await expect(
                guardHolding([
                    'page.documents',
                    'documents.correct-invoice',
                ]).canActivate(context(cls, route)),
            ).resolves.toBe(true);
        },
    );
});
