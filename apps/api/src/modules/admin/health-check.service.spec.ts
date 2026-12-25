import { HealthCheckService } from './health-check.service';

const HOUR = 60 * 60 * 1000;

const attempt = (success: boolean, ago: number, errorMessage?: string) => ({
    id: 1n,
    attemptedAt: new Date(Date.now() - ago),
    durationMs: 120,
    success,
    errorMessage: errorMessage ?? null,
    metalsResolved: [],
    triggeredBy: 'CRON',
});

function build(env: Record<string, string> = {}) {
    const prisma = {
        $queryRaw: jest.fn().mockResolvedValue([1]),
        fetchAttempt: {
            findFirst: jest.fn().mockResolvedValue(null),
            findMany: jest.fn().mockResolvedValue([]),
            count: jest.fn().mockResolvedValue(7),
        },
        healthCheck: {
            createMany: jest.fn().mockResolvedValue({ count: 3 }),
            findMany: jest.fn().mockResolvedValue([]),
        },
    };
    const metalSpotPrice = { findFirst: jest.fn().mockResolvedValue(null) };
    Object.assign(prisma, { metalSpotPrice });
    const redis = { isHealthy: jest.fn().mockReturnValue(true) };
    const schedule = { isRunning: jest.fn().mockReturnValue(false) };
    const config = { get: (name: string) => env[name] };
    const service = new HealthCheckService(
        prisma as never,
        redis as never,
        schedule as never,
        config as never,
    );
    // Stored calls: the newest one, then the newest successful one.
    const stored = (last: object | null, good: object | null) => {
        prisma.fetchAttempt.findFirst.mockImplementation(
            (args: { where?: object }) =>
                Promise.resolve(args.where ? good : last),
        );
    };
    return { service, prisma, redis, stored, metalSpotPrice };
}

const byName = async (service: HealthCheckService) =>
    Object.fromEntries(
        (await service.snapshot()).dependencies.map((d) => [d.dependency, d]),
    );

describe('HealthCheckService', () => {
    it('reports every dependency, the commit, uptime and quota', async () => {
        const { service } = build({
            RAILWAY_GIT_COMMIT_SHA: 'abc123',
            METAL_PRICE_MONTHLY_LIMIT: '10000',
        });
        const snapshot = await service.snapshot();
        expect(snapshot.commitSha).toBe('abc123');
        expect(snapshot.priceCronRunning).toBe(false);
        expect(snapshot.uptimeSeconds).toBeGreaterThanOrEqual(0);
        expect(snapshot.priceQuota).toMatchObject({ used: 7, limit: 10000 });
        expect(snapshot.dependencies.map((d) => d.status)).toEqual([
            'up',
            'up',
            'unknown',
        ]);
    });

    it('reports each metal from stored rows, with its failed calls', async () => {
        const { service, prisma, metalSpotPrice } = build();
        const at = new Date('2026-12-01T10:00:00.000Z');
        metalSpotPrice.findFirst.mockImplementation(
            (args: { where: { metalType: string } }) =>
                Promise.resolve(
                    args.where.metalType === 'GOLD'
                        ? {
                              timestamp: at,
                              createdAt: at,
                              source: 'metalpriceapi',
                          }
                        : null,
                ),
        );
        prisma.fetchAttempt.findMany.mockResolvedValue([
            { metalsResolved: ['GOLD'] },
            { metalsResolved: [] },
        ]);
        const { metals } = await service.snapshot();
        expect(metals?.[0]).toEqual({
            metal: 'GOLD',
            priceAt: at.toISOString(),
            receivedAt: at.toISOString(),
            source: 'metalpriceapi',
            failures24h: 1,
        });
        expect(metals?.[1]).toMatchObject({
            metal: 'SILVER',
            priceAt: null,
            failures24h: 2,
        });
    });

    it('leaves commit and plan limit empty when they are not known', async () => {
        const { service } = build();
        const snapshot = await service.snapshot();
        expect(snapshot.commitSha).toBeNull();
        expect(snapshot.priceQuota?.limit).toBeNull();
    });

    it.each([
        ['up', attempt(true, HOUR), attempt(true, HOUR)],
        ['degraded', attempt(false, HOUR), attempt(true, 2 * HOUR)],
        ['down', attempt(false, HOUR), attempt(true, 30 * HOUR)],
        ['down', attempt(false, HOUR), null],
    ])('judges the price vendor %s from stored calls', async (status, l, g) => {
        const { service, stored } = build();
        stored(l, g);
        expect((await byName(service)).metalsVendor.status).toBe(status);
    });

    it('reports outages without passing on the error text', async () => {
        const { service, prisma, redis } = build();
        prisma.$queryRaw.mockRejectedValue(new Error('postgres://u:pw@host'));
        prisma.fetchAttempt.findFirst.mockRejectedValue(new Error('pw'));
        prisma.fetchAttempt.count.mockRejectedValue(new Error('pw'));
        prisma.fetchAttempt.findMany.mockRejectedValue(new Error('pw'));
        redis.isHealthy.mockReturnValue(false);
        const snapshot = await service.snapshot();
        expect(snapshot.dependencies.map((d) => d.status)).toEqual([
            'down',
            'down',
            'unknown',
        ]);
        expect(snapshot.priceQuota).toBeNull();
        expect(snapshot.metals).toBeNull();
        expect(JSON.stringify(snapshot)).not.toContain('pw');
    });

    it('stores one row per dependency and survives a failed write', async () => {
        const { service, prisma } = build();
        await service.record();
        expect(
            prisma.healthCheck.createMany.mock.calls[0][0].data,
        ).toHaveLength(3);
        prisma.healthCheck.createMany.mockRejectedValue(new Error('no table'));
        await expect(service.record()).resolves.toBeUndefined();
    });

    it('filters the fetch history and removes keys from error messages', async () => {
        const { service, prisma } = build({ METALPRICE_API_KEY: 'sekret-1' });
        prisma.fetchAttempt.findMany.mockResolvedValue([
            attempt(false, HOUR, 'GET /live?api_key=zzz9 refused (sekret-1)'),
        ]);
        const [row] = await service.fetchHistory({
            success: 'false',
            triggeredBy: 'CRON',
            from: '2026-12-01T00:00:00.000Z',
            limit: 50,
        });
        expect(row.errorMessage).toBe('GET /live?api_key=*** refused (***)');
        expect(prisma.fetchAttempt.findMany).toHaveBeenCalledWith({
            where: {
                success: false,
                triggeredBy: 'CRON',
                attemptedAt: { gte: new Date('2026-12-01T00:00:00.000Z') },
            },
            orderBy: { attemptedAt: 'desc' },
            take: 50,
        });
    });

    it('never sends a secret value, in settings or diagnostics', async () => {
        const { service } = build({
            NODE_ENV: 'test',
            DATABASE_URL: 'postgres://sekret-db',
            METALPRICE_API_KEY: 'sekret-key',
            UNLISTED: 'sekret-other',
        });
        expect(service.settings()).toEqual(
            expect.arrayContaining([
                { name: 'NODE_ENV', secret: false, set: true, value: 'test' },
                {
                    name: 'DATABASE_URL',
                    secret: true,
                    set: true,
                    value: null,
                },
            ]),
        );
        expect(JSON.stringify(await service.diagnostics())).not.toContain(
            'sekret',
        );
    });
});
