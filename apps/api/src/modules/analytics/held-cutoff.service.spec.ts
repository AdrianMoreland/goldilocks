import { HeldCutoffSchema } from '@goldilocks/shared-types';
import { HeldCutoffService } from './held-cutoff.service';

function setup(stored: unknown = null) {
    const prisma = {
        companySetting: {
            findUnique: jest
                .fn()
                .mockResolvedValue(stored === null ? null : { value: stored }),
            upsert: jest.fn().mockResolvedValue({}),
        },
        $transaction: jest.fn((fn: (tx: unknown) => unknown) => fn(prisma)),
    };
    const audit = { record: jest.fn().mockResolvedValue(undefined) };
    return {
        service: new HeldCutoffService(prisma as never, audit as never),
        prisma,
        audit,
    };
}

describe('HeldCutoffService', () => {
    it('reads the default date when nothing was saved', async () => {
        const { service, prisma } = setup();
        await expect(service.get()).resolves.toEqual({ date: '2026-07-01' });
        expect(prisma.companySetting.findUnique).toHaveBeenCalledWith(
            expect.objectContaining({ where: { key: 'analytics.heldCutoff' } }),
        );
    });

    it('reads a saved date', async () => {
        const { service } = setup({ date: '2026-09-15' });
        await expect(service.get()).resolves.toEqual({ date: '2026-09-15' });
    });

    it('falls back to the default when the stored value no longer parses', async () => {
        const { service } = setup({ date: 'soon' });
        await expect(service.get()).resolves.toEqual({ date: '2026-07-01' });
    });

    it('saves under its key and writes an audit entry in the same transaction', async () => {
        const { service, prisma, audit } = setup();
        await service.save({ date: '2026-10-01' }, 'ann@merrion.ie');
        expect(prisma.companySetting.upsert).toHaveBeenCalledWith({
            where: { key: 'analytics.heldCutoff' },
            create: {
                key: 'analytics.heldCutoff',
                value: { date: '2026-10-01' },
                updatedBy: 'ann@merrion.ie',
            },
            update: {
                value: { date: '2026-10-01' },
                updatedBy: 'ann@merrion.ie',
            },
        });
        expect(audit.record).toHaveBeenCalledWith(
            'ann@merrion.ie',
            'settings',
            expect.stringContaining('2026-10-01'),
            prisma,
        );
    });
});

describe('HeldCutoffSchema', () => {
    it.each(['2026-07-01', '2024-02-29'])('accepts %s', (date) => {
        expect(HeldCutoffSchema.safeParse({ date }).success).toBe(true);
    });
    it.each(['2026-13-01', '2026-02-30', '01/07/2026', '2026-7-1', ''])(
        'rejects %s',
        (date) => {
            expect(HeldCutoffSchema.safeParse({ date }).success).toBe(false);
        },
    );
});
