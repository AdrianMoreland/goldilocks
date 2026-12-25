import { NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type { AuditLogService } from '../audit-log/audit-log.service';
import { MarketEventsService } from './market-events.service';

const row = (id: number, date: string) => ({
    id,
    date: new Date(`${date}T00:00:00Z`),
    title: `Event ${id}`,
    note: '',
    createdBy: 'staff@example.com',
});

function setup() {
    const marketEvent = {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        delete: jest.fn(),
    };
    const prisma = {
        marketEvent,
        $transaction: jest.fn((run: (tx: unknown) => unknown) =>
            run({ marketEvent }),
        ),
    };
    const audit = { record: jest.fn() };
    const service = new MarketEventsService(
        prisma as unknown as PrismaService,
        audit as unknown as AuditLogService,
    );
    return { service, marketEvent, audit };
}

describe('MarketEventsService', () => {
    it('lists oldest first, with plain dates', async () => {
        const { service, marketEvent } = setup();
        marketEvent.findMany.mockResolvedValue([
            row(2, '2027-02-01'),
            row(1, '2027-01-01'),
        ]);

        const events = await service.list();

        expect(events.map((e) => [e.id, e.date])).toEqual([
            [1, '2027-01-01'],
            [2, '2027-02-01'],
        ]);
    });

    it('stores the day given and who added it', async () => {
        const { service, marketEvent, audit } = setup();
        marketEvent.create.mockResolvedValue(row(3, '2027-01-27'));

        await service.create(
            { date: '2027-01-27', title: 'Event 3', note: '' },
            'staff@example.com',
        );

        expect(marketEvent.create).toHaveBeenCalledWith({
            data: {
                date: new Date('2027-01-27T00:00:00Z'),
                title: 'Event 3',
                note: '',
                createdBy: 'staff@example.com',
            },
        });
        expect(audit.record).toHaveBeenCalledTimes(1);
    });

    it('writes what was removed to the audit log', async () => {
        const { service, marketEvent, audit } = setup();
        marketEvent.findUnique.mockResolvedValue(row(4, '2027-03-05'));

        await service.remove(4, 'boss@example.com');

        expect(marketEvent.delete).toHaveBeenCalledWith({ where: { id: 4 } });
        expect(audit.record).toHaveBeenCalledWith(
            'boss@example.com',
            'market-event',
            expect.stringContaining('"date":"2027-03-05","title":"Event 4"'),
            expect.anything(),
        );
    });

    it('says so when the event is already gone', async () => {
        const { service, marketEvent } = setup();
        marketEvent.findUnique.mockResolvedValue(null);

        await expect(service.remove(9, 'a@example.com')).rejects.toThrow(
            NotFoundException,
        );
        expect(marketEvent.delete).not.toHaveBeenCalled();
    });
});
