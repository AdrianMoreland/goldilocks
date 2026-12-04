import { Logger, NotFoundException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type { RedisService } from '../../infrastructure/redis/redis.service';
import { ActivityService } from './activity.service';

const NOW = new Date('2026-12-04T10:20:00Z');
const PEOPLE = [
    {
        id: 'a',
        firstName: 'Adrian',
        lastName: 'M',
        role: 'ADMIN',
        email: 'Owner@Example.com',
        branch: null,
    },
    {
        id: 'g',
        firstName: 'Gavan',
        lastName: 'B',
        role: 'SALES',
        email: 'gavan@example.com',
        branch: { name: 'GL' },
    },
];

function build(privateEmails = 'owner@example.com') {
    const createMany = jest.fn(async () => ({ count: 0 }));
    const create = jest.fn(async () => ({}));
    const executeRaw = jest.fn(async () => 1);
    const queryRaw = jest.fn(async () => []);
    const deleteMany = jest.fn(async () => ({ count: 3 }));
    const prisma = {
        userActivity: { createMany, create, deleteMany },
        userActiveHour: { deleteMany },
        user: { findMany: jest.fn(async () => PEOPLE) },
        $executeRaw: executeRaw,
        $queryRaw: queryRaw,
    } as unknown as PrismaService;
    const redis = {
        get: jest.fn(async () => null),
        set: jest.fn(async () => undefined),
    } as unknown as RedisService;
    const config = { get: () => privateEmails } as unknown as ConfigService;
    return {
        service: new ActivityService(prisma, redis, config),
        createMany,
        create,
        executeRaw,
        deleteMany,
    };
}

describe('ActivityService.record', () => {
    it('keeps a recent browser time and stamps old or future times with now', async () => {
        const { service, createMany } = build();
        await service.record(
            'g',
            {
                events: [
                    {
                        kind: 'view',
                        area: 'orders',
                        at: '2026-12-04T10:15:00Z',
                    },
                    {
                        kind: 'view',
                        area: 'orders',
                        at: '2026-12-04T09:00:00Z',
                    },
                    {
                        kind: 'action',
                        area: 'dashboard',
                        action: 'price.copy',
                        detail: '1oz Gold · WhatsApp',
                        at: '2026-12-04T11:00:00Z',
                    },
                ],
                activeSeconds: 0,
            },
            NOW,
        );
        const rows = (
            createMany.mock.calls[0] as unknown as [
                { data: { at: Date; action: string | null }[] },
            ]
        )[0].data;
        expect(rows.map((r) => r.at.toISOString())).toEqual([
            '2026-12-04T10:15:00.000Z',
            NOW.toISOString(),
            NOW.toISOString(),
        ]);
        expect(rows.map((r) => r.action)).toEqual([null, null, 'price.copy']);
    });

    it('adds active seconds to the current hour and writes no events when there are none', async () => {
        const { service, createMany, executeRaw } = build();
        await service.record('g', { events: [], activeSeconds: 60 }, NOW);
        expect(createMany).not.toHaveBeenCalled();
        expect(executeRaw).toHaveBeenCalledTimes(1);
        const values = executeRaw.mock.calls[0] as unknown[];
        expect(values).toContainEqual(new Date('2026-12-04T10:00:00Z'));
        expect(values).toContain(60);
    });
});

describe('ActivityService.recordAction', () => {
    it('never throws when the write fails', async () => {
        const { service, create } = build();
        const warn = jest
            .spyOn(Logger.prototype, 'warn')
            .mockImplementation(() => undefined);
        create.mockRejectedValueOnce(new Error('db down'));
        expect(() =>
            service.recordAction('g', 'orders', 'order.update', '#4'),
        ).not.toThrow();
        await new Promise((r) => setImmediate(r));
        expect(warn).toHaveBeenCalled();
        warn.mockRestore();
    });
});

describe('ActivityService private accounts', () => {
    it('hides a private account from other admins', async () => {
        const { service } = build();
        const result = await service.overview('30d', {
            id: 'x',
            email: 'other@example.com',
        });
        expect(result.people.map((p) => p.id)).toEqual(['g']);
        await expect(
            service.person('a', '30d', { id: 'x', email: 'other@example.com' }),
        ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('shows the private account to that person themselves', async () => {
        const { service } = build();
        const result = await service.overview('30d', {
            id: 'a',
            email: 'owner@example.com',
        });
        expect(result.people.map((p) => p.id).sort()).toEqual(['a', 'g']);
        const me = await service.person('a', '30d', {
            id: 'a',
            email: 'owner@example.com',
        });
        expect(me.person.name).toBe('Adrian M');
        expect(me.year).toHaveLength(365);
    });

    it('hides nobody when no private emails are set', async () => {
        const { service } = build('');
        const result = await service.overview('30d', {
            id: 'x',
            email: 'other@example.com',
        });
        expect(result.people).toHaveLength(2);
    });
});

describe('ActivityService.purge', () => {
    it('deletes rows older than 13 months', async () => {
        const { service, deleteMany } = build();
        jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
        await service.purge(NOW);
        const cutoff = new Date(NOW.getTime() - 396 * 86_400_000);
        expect(deleteMany).toHaveBeenCalledWith({
            where: { at: { lt: cutoff } },
        });
        expect(deleteMany).toHaveBeenCalledWith({
            where: { hour: { lt: cutoff } },
        });
    });
});
