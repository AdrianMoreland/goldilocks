import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Readable } from 'node:stream';
import { PERMISSION_KEYS, type PermissionKey } from '@goldilocks/shared-types';
import { PermissionGuard } from '../../common/guards/permission.guard';
import { DocumentsController } from './documents.controller';

function context(handler: keyof DocumentsController) {
    return {
        getClass: () => DocumentsController,
        getHandler: () => DocumentsController.prototype[handler],
        switchToHttp: () => ({ getRequest: () => ({ user: { id: 'u1' } }) }),
    } as unknown as ExecutionContext;
}

const guardHolding = (held: PermissionKey[]) =>
    new PermissionGuard(new Reflector(), {
        forUser: jest.fn().mockResolvedValue(held),
    } as never);

describe('DocumentsController permissions', () => {
    const routes: (keyof DocumentsController)[] = [
        'list',
        'lookup',
        'certificate',
        'recapLookup',
        'recap',
        'importRecap',
        'importCertificate',
        'detect',
        'download',
    ];

    it.each(routes)('%s needs documents.generate', async (route) => {
        await expect(
            guardHolding(['page.documents']).canActivate(context(route)),
        ).rejects.toThrow(ForbiddenException);
    });

    it.each(routes)('%s needs the Documents page too', async (route) => {
        await expect(
            guardHolding(['documents.generate']).canActivate(context(route)),
        ).rejects.toThrow(ForbiddenException);
    });

    it.each(routes)('%s lets in a person holding both', async (route) => {
        await expect(
            guardHolding(['page.documents', 'documents.generate']).canActivate(
                context(route),
            ),
        ).resolves.toBe(true);
    });

    it('turns away someone holding every other key', async () => {
        const others = PERMISSION_KEYS.filter(
            (k) => k !== 'page.documents' && k !== 'documents.generate',
        );
        await expect(
            guardHolding(others).canActivate(context('certificate')),
        ).rejects.toThrow(ForbiddenException);
    });
});

describe('DocumentsController routes', () => {
    const doc = {
        bytes: new Uint8Array([37, 80, 68, 70]),
        filename: 'verification-statement-INV-TEST-1.pdf',
    };

    it('passes the signed-in email to the service as actor and sends a PDF download', async () => {
        const generateCertificate = jest.fn().mockResolvedValue(doc);
        const controller = new DocumentsController(
            { generateCertificate } as never,
            {} as never,
            {} as never,
            {} as never,
        );
        const res = { set: jest.fn() };
        const draft = { invoiceRefs: ['INV-TEST-1'] } as never;
        const out = await controller.certificate(
            draft,
            { user: { email: 'staff@example.test' } } as never,
            res as never,
        );
        expect(generateCertificate).toHaveBeenCalledWith(
            'staff@example.test',
            draft,
        );
        expect(res.set).toHaveBeenCalledWith(
            expect.objectContaining({
                'Content-Type': 'application/pdf',
                'Content-Disposition':
                    'attachment; filename="verification-statement-INV-TEST-1.pdf"',
            }),
        );
        expect(out).toBeDefined();
    });

    it('parses the record id as a number on download', () => {
        const pipes = Reflect.getMetadata(
            '__routeArguments__',
            DocumentsController,
            'download',
        ) as Record<string, { data: string; pipes: unknown[] }>;
        const param = Object.values(pipes).find((a) => a.data === 'id');
        expect(param?.pipes).toHaveLength(1);
    });
});

describe('DocumentsController recap routes', () => {
    it('looks up lots by invoice numbers', async () => {
        const lookupRecap = jest.fn().mockResolvedValue({ lots: [] });
        const controller = new DocumentsController(
            { lookupRecap } as never,
            {} as never,
            {} as never,
            {} as never,
        );
        const body = { invoiceRefs: ['INV-TEST-1'] } as never;
        await controller.recapLookup(body);
        expect(lookupRecap).toHaveBeenCalledWith(body);
    });

    it('passes the signed-in email as actor and sends the recap PDF', async () => {
        const generateRecap = jest.fn().mockResolvedValue({
            bytes: new Uint8Array([37, 80, 68, 70]),
            filename: 'holdings-recap-INV-TEST-1.pdf',
        });
        const controller = new DocumentsController(
            { generateRecap } as never,
            {} as never,
            {} as never,
            {} as never,
        );
        const res = { set: jest.fn() };
        const draft = { invoiceRefs: ['INV-TEST-1'] } as never;
        await controller.recap(
            draft,
            { user: { email: 'staff@example.test' } } as never,
            res as never,
        );
        expect(generateRecap).toHaveBeenCalledWith('staff@example.test', draft);
        expect(res.set).toHaveBeenCalledWith(
            expect.objectContaining({
                'Content-Disposition':
                    'attachment; filename="holdings-recap-INV-TEST-1.pdf"',
            }),
        );
    });

    it('reads an uploaded PDF into a recap draft for the signed-in user', async () => {
        const importRecap = jest.fn().mockResolvedValue({ lots: [] });
        const controller = new DocumentsController(
            {} as never,
            {} as never,
            { importRecap } as never,
            {} as never,
        );
        const req = Object.assign(
            Readable.from([Buffer.from('%PDF-1.4 test')]),
            {
                user: { email: 'staff@example.test' },
                is: () => 'application/pdf',
            },
        );
        await controller.importRecap(req as never);
        expect(importRecap).toHaveBeenCalledWith(
            'staff@example.test',
            expect.any(Uint8Array),
        );
    });
});
