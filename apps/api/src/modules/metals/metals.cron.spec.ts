import { SchedulerRegistry } from '@nestjs/schedule';
import { MetalsCron } from './metals.cron';
import type { MetalsProvider } from './metals.provider';
import type { HistoricSpotService } from './historic-spot.service';

const DAY_MS = 24 * 60 * 60 * 1000;

function build(overrides: Partial<Record<string, jest.Mock>> = {}) {
    const provider = {
        getLatestHistoricDate: jest.fn().mockResolvedValue(null),
        seedHistoricPrices: jest.fn().mockResolvedValue(undefined),
        refreshAll: jest
            .fn()
            .mockResolvedValue({ prices: [], degradedMetals: [] }),
        fetchAndStoreHistoricClose: jest.fn(),
        ...overrides,
    };
    // Backfill calls live on HistoricSpotService; refreshAll on MetalsProvider.
    const historic = provider as unknown as HistoricSpotService;
    const job = { isActive: true, start: jest.fn(), stop: jest.fn() };
    const registry = {
        getCronJob: jest.fn().mockReturnValue(job),
    } as unknown as SchedulerRegistry;
    const cron = new MetalsCron(
        provider as unknown as MetalsProvider,
        historic,
        registry,
    );
    return { cron, provider, job };
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

describe('MetalsCron startup backfill', () => {
    it('does not block startup while the backfill is still running', () => {
        const { cron } = build({
            seedHistoricPrices: jest.fn(() => new Promise(() => undefined)),
        });
        // Returns synchronously even though the seed call never settles.
        expect(cron.onModuleInit()).toBeUndefined();
    });

    it('does not throw out of the lifecycle hook when the vendor call fails', async () => {
        const { cron, provider } = build({
            seedHistoricPrices: jest
                .fn()
                .mockRejectedValue(new Error('quota exceeded')),
        });
        expect(() => cron.onModuleInit()).not.toThrow();
        await flush();
        expect(provider.seedHistoricPrices).toHaveBeenCalledTimes(1);
    });

    it('does not throw when even the staleness lookup fails', async () => {
        const { cron } = build({
            getLatestHistoricDate: jest
                .fn()
                .mockRejectedValue(new Error('db down')),
        });
        expect(() => cron.onModuleInit()).not.toThrow();
        await flush();
    });

    it('seeds when there is no history or it is stale, and skips when it is fresh', async () => {
        const empty = build();
        empty.cron.onModuleInit();
        await flush();
        expect(empty.provider.seedHistoricPrices).toHaveBeenCalledTimes(1);

        const stale = build({
            getLatestHistoricDate: jest
                .fn()
                .mockResolvedValue(new Date(Date.now() - 3 * DAY_MS)),
        });
        stale.cron.onModuleInit();
        await flush();
        expect(stale.provider.seedHistoricPrices).toHaveBeenCalledTimes(1);

        const fresh = build({
            getLatestHistoricDate: jest
                .fn()
                .mockResolvedValue(new Date(Date.now() - DAY_MS / 2)),
        });
        fresh.cron.onModuleInit();
        await flush();
        expect(fresh.provider.seedHistoricPrices).not.toHaveBeenCalled();
    });
});

describe('MetalsCron pause/resume', () => {
    it('waits for job.stop() to finish before reporting the new state', async () => {
        const { cron, job } = build();
        let resolveStop!: () => void;
        job.stop.mockImplementation(
            () =>
                new Promise<void>((resolve) => {
                    resolveStop = () => {
                        job.isActive = false;
                        resolve();
                    };
                }),
        );

        const pending = cron.setPriceCronEnabled(false);
        let settled = false;
        void pending.then(() => (settled = true));
        await flush();
        expect(settled).toBe(false);

        resolveStop();
        await expect(pending).resolves.toBe(false);
    });

    it('starts the job when enabled', async () => {
        const { cron, job } = build();
        await cron.setPriceCronEnabled(true);
        expect(job.start).toHaveBeenCalled();
    });
});

describe('MetalsCron schedule', () => {
    // The options the @Cron decorator registered for the price job.
    const priceJobOptions = () => {
        const handler = Object.getOwnPropertyDescriptor(
            MetalsCron.prototype,
            'updateMetals',
        )?.value as object;
        return Reflect.getMetadataKeys(handler)
            .map((key) => Reflect.getMetadata(key, handler) as unknown)
            .find(
                (value): value is { name: string } =>
                    (value as { name?: string } | undefined)?.name ===
                    'updateMetals',
            );
    };

    it('fetches every 5 minutes', () => {
        expect(priceJobOptions()).toMatchObject({
            cronTime: '0 */5 * * * *',
        });
    });

    it('starts paused after every start-up, so a deploy never spends quota on its own', () => {
        expect(priceJobOptions()).toMatchObject({ disabled: true });
    });
});

describe('MetalsCron.updateMetals', () => {
    // These tests are about what a tick does, so pin the clock to an open weekday; otherwise they fail
    // whenever CI runs inside the closed window (Friday 22:00 to Sunday 23:00 London).
    beforeEach(() => {
        jest.useFakeTimers().setSystemTime(new Date('2026-12-16T12:00:00Z'));
    });
    afterEach(() => jest.useRealTimers());

    it('refreshes with the CRON trigger', async () => {
        const { cron, provider } = build();
        await cron.updateMetals();
        expect(provider.refreshAll).toHaveBeenCalledWith('CRON');
    });

    it('does not throw when the refresh fails, so the next tick still runs', async () => {
        const { cron } = build({
            refreshAll: jest
                .fn()
                .mockRejectedValue(new Error('unique constraint')),
        });
        await expect(cron.updateMetals()).resolves.toBeUndefined();
    });
});

describe('MetalsCron.updateMetals market-closed gate', () => {
    afterEach(() => jest.useRealTimers());

    // Dec 2026 is GMT, so London time equals UTC (no DST ambiguity).
    const run = async (iso: string) => {
        jest.useFakeTimers().setSystemTime(new Date(iso));
        const { cron, provider } = build();
        await cron.updateMetals();
        return provider.refreshAll;
    };

    it('fetches on an open weekday', async () => {
        const refresh = await run('2026-12-16T12:00:00Z');
        expect(refresh).toHaveBeenCalledWith('CRON');
    });

    it('fetches on the last tick before Friday close', async () => {
        expect(await run('2026-12-18T21:55:00Z')).toHaveBeenCalledTimes(1);
    });

    it('skips from the Friday 22:00 close', async () => {
        expect(await run('2026-12-18T22:00:00Z')).not.toHaveBeenCalled();
    });

    it('skips on Saturday', async () => {
        expect(await run('2026-12-19T12:00:00Z')).not.toHaveBeenCalled();
    });

    it('skips just before Sunday 23:00 and fetches at the reopen tick', async () => {
        expect(await run('2026-12-20T22:55:00Z')).not.toHaveBeenCalled();
        expect(await run('2026-12-20T23:00:00Z')).toHaveBeenCalledTimes(1);
    });

    it('uses London time in summer (Fri 21:00 UTC = 22:00 BST is closed)', async () => {
        expect(await run('2026-07-10T20:55:00Z')).toHaveBeenCalledTimes(1);
        expect(await run('2026-07-10T21:00:00Z')).not.toHaveBeenCalled();
    });
});
