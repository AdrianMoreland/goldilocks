import { BadRequestException } from '@nestjs/common';
import { CollectionsService } from './collections.service';
import type { OrdersService } from './orders.service';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type { AuditLogService } from '../audit-log/audit-log.service';

function setup(lifecycle = 'MATCHED') {
    const collectionCheck = {
        upsert: jest.fn(),
        deleteMany: jest.fn(),
        findMany: jest.fn().mockResolvedValue([
            {
                tradeId: 7,
                item: 'BAGGED',
                by: 'a@b.ie',
                at: new Date('2026-12-24T09:00:00Z'),
            },
        ]),
    };
    const prisma = {
        collectionCheck,
        $transaction: jest.fn((fn: (t: unknown) => unknown) =>
            fn({ collectionCheck }),
        ),
    };
    const audit = { record: jest.fn() };
    const orders = {
        get: jest.fn().mockResolvedValue({
            lifecycle,
            queues: [],
            reference: 'DU-G202612001',
        }),
    };
    const service = new CollectionsService(
        prisma as unknown as PrismaService,
        audit as unknown as AuditLogService,
        orders as unknown as OrdersService,
    );
    return { service, collectionCheck, audit };
}

describe('CollectionsService', () => {
    it('lists only the ticks of orders the tradesheet has not marked collected', async () => {
        const { service, collectionCheck } = setup();
        await expect(service.list()).resolves.toEqual([
            {
                tradeId: 7,
                item: 'BAGGED',
                by: 'a@b.ie',
                at: '2026-12-24T09:00:00.000Z',
            },
        ]);
        expect(collectionCheck.findMany).toHaveBeenCalledWith({
            where: { trade: { collected: false } },
        });
    });

    it('records a tick without overwriting who ticked first, and audits it', async () => {
        const { service, collectionCheck, audit } = setup();
        await service.set(7, { item: 'BAGGED', done: true }, 'a@b.ie');
        expect(collectionCheck.upsert).toHaveBeenCalledWith({
            where: { tradeId_item: { tradeId: 7, item: 'BAGGED' } },
            create: { tradeId: 7, item: 'BAGGED', by: 'a@b.ie' },
            update: {},
        });
        expect(audit.record).toHaveBeenCalledWith(
            'a@b.ie',
            'collection-check',
            'DU-G202612001: Bag is in the customer safe ticked',
            expect.anything(),
        );
    });

    it('removes a tick', async () => {
        const { service, collectionCheck } = setup('ALLOCATED');
        await service.set(7, { item: 'CONTENTS', done: false }, 'a@b.ie');
        expect(collectionCheck.deleteMany).toHaveBeenCalledWith({
            where: { tradeId: 7, item: 'CONTENTS' },
        });
        expect(collectionCheck.upsert).not.toHaveBeenCalled();
    });

    it('refuses an order that is not ready to collect', async () => {
        const { service, collectionCheck } = setup('ORDERED');
        await expect(
            service.set(7, { item: 'BAGGED', done: true }, 'a@b.ie'),
        ).rejects.toThrow(BadRequestException);
        expect(collectionCheck.upsert).not.toHaveBeenCalled();
    });
});
