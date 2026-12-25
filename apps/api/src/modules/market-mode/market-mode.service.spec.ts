import { DEFAULT_ADJUSTMENTS } from '@goldilocks/shared-types';
import { Prisma } from '../../../prisma/generated/client';
import { MarketModeService } from './market-mode.service';

const ACTOR = { firstName: 'Ann', lastName: 'Byrne', email: 'ann@example.com' };

function build(row: Record<string, unknown> | null) {
    const upsert = jest.fn(
        (args: { update: Record<string, unknown> }): Promise<unknown> =>
            Promise.resolve({
                ...args.update,
                updatedAt: new Date('2026-10-01T10:00:00Z'),
            }),
    );
    const prisma = {
        marketModeState: {
            findUnique: jest.fn().mockResolvedValue(row),
            upsert,
        },
    };
    Object.assign(prisma, {
        $transaction: (run: (tx: unknown) => unknown) => run(prisma),
    });
    const audit = { record: jest.fn().mockResolvedValue(undefined) };
    const service = new MarketModeService(prisma as never, audit as never);
    return { service, upsert, audit, prisma };
}

describe('MarketModeService', () => {
    it('is Standard when nobody has ever set a mode', async () => {
        const { service } = build(null);

        await expect(service.get()).resolves.toEqual({
            weekend: false,
            volatile: false,
            shortage: false,
            updatedBy: null,
            updatedAt: null,
        });
    });

    it('reports who last changed it and when', async () => {
        const { service } = build({
            weekend: false,
            volatile: true,
            shortage: false,
            updatedBy: 'Ann Byrne',
            updatedAt: new Date('2026-10-01T09:30:00Z'),
        });

        await expect(service.get()).resolves.toEqual({
            weekend: false,
            volatile: true,
            shortage: false,
            updatedBy: 'Ann Byrne',
            updatedAt: '2026-10-01T09:30:00.000Z',
        });
    });

    it('stores the new mode against the actor and audits the change', async () => {
        const { service, upsert, audit, prisma } = build(null);

        const state = await service.set(
            { weekend: false, volatile: true, shortage: false },
            ACTOR,
        );

        expect(upsert).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { id: 1 },
                update: expect.objectContaining({
                    volatile: true,
                    updatedBy: 'Ann Byrne',
                }),
            }),
        );
        expect(state.volatile).toBe(true);
        expect(state.updatedBy).toBe('Ann Byrne');
        expect(audit.record).toHaveBeenCalledWith(
            'ann@example.com',
            'market-mode',
            'standard → volatile',
            prisma,
        );
    });
});

describe('MarketModeService percentages', () => {
    const goldRow = (over: Partial<Record<string, number>> = {}) => ({
        metalGroup: 'GOLD',
        ...DEFAULT_ADJUSTMENTS.GOLD,
        ...over,
        updatedBy: 'Ann Byrne',
        updatedAt: new Date('2026-10-01T09:30:00Z'),
    });

    function buildAdjustments(rows: unknown[]) {
        const findMany = jest.fn().mockResolvedValue(rows);
        const upsert = jest.fn().mockResolvedValue({});
        const prisma = { marketAdjustment: { findMany, upsert } };
        Object.assign(prisma, {
            $transaction: (run: (tx: unknown) => unknown) => run(prisma),
        });
        const audit = { record: jest.fn().mockResolvedValue(undefined) };
        const service = new MarketModeService(prisma as never, audit as never);
        return { service, upsert, audit, prisma };
    }

    it('gives the starting figures for every group when nothing is stored', async () => {
        const { service } = buildAdjustments([]);

        await expect(service.getAdjustments()).resolves.toEqual({
            groups: DEFAULT_ADJUSTMENTS,
            updatedBy: null,
            updatedAt: null,
        });
    });

    it('reads stored Decimals as numbers and leaves other groups on the defaults', async () => {
        const { service } = buildAdjustments([
            {
                ...goldRow(),
                wkdBuy: new Prisma.Decimal('0.030000'),
            },
        ]);

        const { groups, updatedBy } = await service.getAdjustments();

        expect(groups.GOLD).toEqual({
            ...DEFAULT_ADJUSTMENTS.GOLD,
            wkdBuy: 0.03,
        });
        expect(groups.SILVER).toEqual(DEFAULT_ADJUSTMENTS.SILVER);
        expect(groups.PGM).toEqual(DEFAULT_ADJUSTMENTS.PGM);
        expect(updatedBy).toBe('Ann Byrne');
    });

    it('writes only the changed figure and records who changed it', async () => {
        const { service, upsert, audit, prisma } = buildAdjustments([]);

        await service.setAdjustments(
            { GOLD: { wkdBuy: 0.03, wkdSell: 0.025 } },
            ACTOR,
        );

        expect(upsert).toHaveBeenCalledTimes(1);
        expect(upsert).toHaveBeenCalledWith({
            where: { metalGroup: 'GOLD' },
            create: {
                metalGroup: 'GOLD',
                ...DEFAULT_ADJUSTMENTS.GOLD,
                wkdBuy: 0.03,
                updatedBy: 'Ann Byrne',
            },
            update: { wkdBuy: 0.03, updatedBy: 'Ann Byrne' },
        });
        expect(audit.record).toHaveBeenCalledWith(
            'ann@example.com',
            'market-adjustments',
            'GOLD weekend buyback 2.5% → 3%',
            prisma,
        );
    });

    it('does nothing, and records nothing, when nothing differs', async () => {
        const { service, upsert, audit } = buildAdjustments([goldRow()]);

        await service.setAdjustments({ GOLD: DEFAULT_ADJUSTMENTS.GOLD }, ACTOR);

        expect(upsert).not.toHaveBeenCalled();
        expect(audit.record).not.toHaveBeenCalled();
    });
});
