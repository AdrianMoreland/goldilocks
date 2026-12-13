import { NotFoundException } from '@nestjs/common';
import { BranchesService } from './branches.service';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type { AuditLogService } from '../audit-log/audit-log.service';

describe('BranchesService.create', () => {
    it('writes the branch and its audit entry in one transaction', async () => {
        const tx = {
            branch: {
                create: jest.fn().mockResolvedValue({
                    id: 3,
                    name: 'Cork',
                    address: null,
                    region: 'IE',
                    currency: 'EUR',
                    createdAt: new Date('2026-10-25T10:00:00Z'),
                }),
            },
        };
        const prisma = {
            $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
        };
        const audit = { record: jest.fn().mockResolvedValue(undefined) };
        const service = new BranchesService(
            prisma as unknown as PrismaService,
            audit as unknown as AuditLogService,
        );

        const branch = await service.create(
            { name: 'Cork', region: 'IE', currency: 'EUR' },
            'admin@merrion.ie',
        );

        expect(branch.id).toBe(3);
        expect(audit.record).toHaveBeenCalledWith(
            'admin@merrion.ie',
            'branch-create',
            'Cork (IE, EUR)',
            tx,
        );
    });

    it('does not return a branch when the audit entry cannot be written', async () => {
        const tx = {
            branch: {
                create: jest.fn().mockResolvedValue({
                    name: 'Cork',
                    region: 'IE',
                    currency: 'EUR',
                }),
            },
        };
        const prisma = {
            $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
        };
        const audit = {
            record: jest.fn().mockRejectedValue(new Error('db down')),
        };
        const service = new BranchesService(
            prisma as unknown as PrismaService,
            audit as unknown as AuditLogService,
        );

        await expect(
            service.create(
                { name: 'Cork', region: 'IE', currency: 'EUR' },
                'a@b.ie',
            ),
        ).rejects.toThrow('db down');
    });
});

describe('BranchesService.update', () => {
    const row = {
        id: 2,
        name: 'Blanchardstown',
        address: null,
        phone: '01 555 0100',
        openingHours: 'Mon-Sat 10-5',
        email: 'info@example.ie',
        whatsapp: '085 000 0000',
        region: 'IE',
        currency: 'EUR',
        createdAt: new Date('2026-10-25T10:00:00Z'),
    };

    function build(existing: unknown) {
        const tx = {
            branch: {
                findUnique: jest.fn().mockResolvedValue(existing),
                update: jest.fn().mockResolvedValue(row),
            },
        };
        const prisma = {
            $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
        };
        const audit = { record: jest.fn().mockResolvedValue(undefined) };
        const service = new BranchesService(
            prisma as unknown as PrismaService,
            audit as unknown as AuditLogService,
        );
        return { tx, audit, service };
    }

    it('updates email and whatsapp and clears them with null', async () => {
        const { tx, service } = build(row);

        const branch = await service.update(
            2,
            { email: 'info@example.ie', whatsapp: null },
            'admin@merrion.ie',
        );

        expect(tx.branch.update).toHaveBeenCalledWith({
            where: { id: 2 },
            data: { email: 'info@example.ie', whatsapp: null },
        });
        expect(branch.email).toBe('info@example.ie');
    });

    it('updates only the fields sent and records an audit entry', async () => {
        const { tx, audit, service } = build(row);

        const branch = await service.update(
            2,
            { phone: '01 555 0100', openingHours: 'Mon-Sat 10-5' },
            'admin@merrion.ie',
        );

        expect(tx.branch.update).toHaveBeenCalledWith({
            where: { id: 2 },
            data: { phone: '01 555 0100', openingHours: 'Mon-Sat 10-5' },
        });
        expect(branch.phone).toBe('01 555 0100');
        expect(branch.createdAt).toBe('2026-10-25T10:00:00.000Z');
        expect(audit.record).toHaveBeenCalledWith(
            'admin@merrion.ie',
            'branch-update',
            'Blanchardstown: phone, openingHours',
            tx,
        );
    });

    it('passes null through to clear a field', async () => {
        const { tx, service } = build(row);

        await service.update(2, { phone: null }, 'a@b.ie');

        expect(tx.branch.update).toHaveBeenCalledWith({
            where: { id: 2 },
            data: { phone: null },
        });
    });

    it('throws NotFound for an unknown branch without writing', async () => {
        const { tx, audit, service } = build(null);

        await expect(
            service.update(99, { phone: '1' }, 'a@b.ie'),
        ).rejects.toBeInstanceOf(NotFoundException);
        expect(tx.branch.update).not.toHaveBeenCalled();
        expect(audit.record).not.toHaveBeenCalled();
    });
});
