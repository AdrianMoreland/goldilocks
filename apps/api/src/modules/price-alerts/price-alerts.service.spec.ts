import { crossed, PriceAlertsService } from './price-alerts.service';

const at = (iso: string) => new Date(iso);
const price = (priceEur: number, iso = '2026-12-24T10:05:00Z') => ({
    metalType: 'GOLD' as const,
    priceEur,
    timestamp: at(iso),
});

function alert(over: Record<string, unknown> = {}) {
    return {
        id: 1,
        userId: 'u1',
        metalType: 'GOLD',
        direction: 'above',
        priceEur: 3000,
        lastPriceEur: 2990,
        lastSeenAt: at('2026-12-24T10:00:00Z'),
        lastNotifiedAt: null,
        createdAt: at('2026-12-24T09:00:00Z'),
        user: { id: 'u1', role: 'SALES', admin: false, isActive: true },
        ...over,
    };
}

function build(rows: unknown[], held = ['page.analytics', 'analytics.market']) {
    const prisma = {
        priceAlert: {
            findMany: jest.fn().mockResolvedValue(rows),
            updateMany: jest.fn().mockResolvedValue({ count: 1 }),
            count: jest.fn().mockResolvedValue(0),
            create: jest.fn(),
            deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
        },
        metalSpotPrice: { findFirst: jest.fn() },
    };
    const notifications = { notifyUser: jest.fn().mockResolvedValue('sent') };
    const permissions = { forUser: jest.fn().mockResolvedValue(held) };
    const service = new PriceAlertsService(
        prisma as never,
        permissions as never,
        notifications as never,
    );
    return { service, prisma, notifications, permissions };
}

describe('crossed', () => {
    it.each([
        ['above', 2999, 3000, true],
        ['above', 3000, 3001, false],
        ['above', 2990, 2999, false],
        ['below', 3001, 3000, true],
        ['below', 3000, 2999, false],
        ['below', 3010, 3001, false],
    ] as const)('%s 3000: %d to %d is %s', (dir, prev, next, expected) => {
        expect(crossed(dir, 3000, prev, next)).toBe(expected);
    });
});

describe('PriceAlertsService.check', () => {
    it('tells the owner once a stored price crosses the level', async () => {
        const { service, notifications, prisma } = build([alert()]);
        await service.check([price(3010)]);
        expect(notifications.notifyUser).toHaveBeenCalledWith(
            'u1',
            expect.objectContaining({
                kind: 'price_alert',
                title: 'Gold is at or above €3,000.00',
                body: 'Gold spot is now €3,010.00 an ounce.',
            }),
        );
        expect(prisma.priceAlert.updateMany).toHaveBeenCalledTimes(1);
        expect(prisma.priceAlert.updateMany).toHaveBeenCalledWith({
            where: { id: 1, lastSeenAt: at('2026-12-24T10:00:00Z') },
            data: {
                lastPriceEur: 3010,
                lastSeenAt: price(3010).timestamp,
                lastNotifiedAt: price(3010).timestamp,
            },
        });
    });

    it.each([
        ['no crossing', {}, 2995, undefined],
        ['no earlier price', { lastPriceEur: null }, 3010, undefined],
        ['the same price stored again', {}, 3010, '2026-12-24T10:00:00Z'],
        [
            'told less than an hour ago',
            { lastNotifiedAt: at('2026-12-24T09:30:00Z') },
            3010,
            undefined,
        ],
        [
            'an inactive person',
            {
                user: {
                    id: 'u1',
                    role: 'SALES',
                    admin: false,
                    isActive: false,
                },
            },
            3010,
            undefined,
        ],
    ])('stays quiet for %s', async (_, over, next, iso) => {
        const { service, notifications } = build([alert(over)]);
        await service.check([price(next, iso)]);
        expect(notifications.notifyUser).not.toHaveBeenCalled();
    });

    it.each([['page.analytics'], ['analytics.market'], []])(
        'stays quiet for someone who now holds only %s',
        async (...held) => {
            const { service, notifications } = build(
                [alert()],
                held.filter(Boolean),
            );
            await service.check([price(3010)]);
            expect(notifications.notifyUser).not.toHaveBeenCalled();
        },
    );

    it('stays quiet for a branch without the pricing workbook', async () => {
        const user = {
            id: 'u1',
            role: 'SALES',
            admin: false,
            isActive: true,
            branch: { region: 'UK' },
        };
        const { service, notifications } = build([alert({ user })]);
        await service.check([price(3010)]);
        expect(notifications.notifyUser).not.toHaveBeenCalled();
    });

    it('gives the crossing back when the notification cannot be written', async () => {
        const { service, prisma, notifications } = build([alert()]);
        notifications.notifyUser.mockResolvedValue('failed');
        await service.check([price(3010)]);
        expect(prisma.priceAlert.updateMany).toHaveBeenLastCalledWith({
            where: { id: 1, lastSeenAt: price(3010).timestamp },
            data: {
                lastPriceEur: 2990,
                lastSeenAt: at('2026-12-24T10:00:00Z'),
                lastNotifiedAt: null,
            },
        });
    });

    it('leaves a failed alert unclaimed and still checks the next one', async () => {
        const { service, prisma, notifications, permissions } = build([
            alert(),
            alert({ id: 2, userId: 'u2' }),
        ]);
        permissions.forUser.mockRejectedValueOnce(new Error('down'));
        await service.check([price(3010)]);
        expect(prisma.priceAlert.updateMany).toHaveBeenCalledTimes(1);
        expect(prisma.priceAlert.updateMany.mock.calls[0][0].where.id).toBe(2);
        expect(notifications.notifyUser).toHaveBeenCalledWith(
            'u2',
            expect.anything(),
        );
    });

    it('stays quiet when another check claimed the price first', async () => {
        const { service, prisma, notifications } = build([alert()]);
        prisma.priceAlert.updateMany.mockResolvedValue({ count: 0 });
        await service.check([price(3010)]);
        expect(notifications.notifyUser).not.toHaveBeenCalled();
    });

    it('never throws', async () => {
        const { service, prisma } = build([]);
        prisma.priceAlert.findMany.mockRejectedValue(new Error('down'));
        await expect(service.check([price(3010)])).resolves.toBeUndefined();
    });
});

describe('PriceAlertsService own alerts', () => {
    it('starts a new alert from the newest stored price', async () => {
        const { service, prisma } = build([]);
        const seen = at('2026-12-24T10:00:00Z');
        prisma.metalSpotPrice.findFirst.mockResolvedValue({
            priceEur: 2990,
            timestamp: seen,
        });
        prisma.priceAlert.create.mockResolvedValue(alert());
        await service.create('u1', {
            metalType: 'GOLD',
            direction: 'above',
            priceEur: 3000,
        });
        expect(prisma.priceAlert.create).toHaveBeenCalledWith({
            data: {
                userId: 'u1',
                metalType: 'GOLD',
                direction: 'above',
                priceEur: 3000,
                lastPriceEur: 2990,
                lastSeenAt: seen,
            },
        });
    });

    it('refuses an eleventh alert', async () => {
        const { service, prisma } = build([]);
        prisma.priceAlert.count.mockResolvedValue(10);
        await expect(
            service.create('u1', {
                metalType: 'GOLD',
                direction: 'above',
                priceEur: 1,
            }),
        ).rejects.toThrow('up to 10');
    });

    it('removes only the caller’s own alert', async () => {
        const { service, prisma } = build([]);
        await expect(service.remove('u1', 7)).rejects.toThrow('not found');
        expect(prisma.priceAlert.deleteMany).toHaveBeenCalledWith({
            where: { id: 7, userId: 'u1' },
        });
    });
});
