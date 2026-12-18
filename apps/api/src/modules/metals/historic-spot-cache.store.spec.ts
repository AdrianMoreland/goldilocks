import { HistoricSpotCacheStore } from './historic-spot-cache.store';
import type { RedisService } from '../../infrastructure/redis/redis.service';

const ROW = {
    metalType: 'GOLD',
    priceEur: 1,
    priceGbp: 1,
    timestamp: '2026-01-01T00:00:00.000Z',
};

function build(cached: unknown = null) {
    const redis = {
        get: jest.fn().mockResolvedValue(cached),
        set: jest.fn().mockResolvedValue(undefined),
        del: jest.fn().mockResolvedValue(undefined),
    };
    const store = new HistoricSpotCacheStore(redis as unknown as RedisService);
    return { store, redis };
}

describe('HistoricSpotCacheStore', () => {
    it('loads from the source once, then serves from memory', async () => {
        const { store, redis } = build();
        const load = jest.fn().mockResolvedValue([ROW]);
        await store.getOrLoad(load as never);
        await store.getOrLoad(load as never);
        expect(load).toHaveBeenCalledTimes(1);
        expect(redis.set).toHaveBeenCalledTimes(1);
    });

    it('serves a Redis hit without touching the source', async () => {
        const { store } = build([ROW]);
        const load = jest.fn();
        expect(await store.getOrLoad(load as never)).toEqual([ROW]);
        expect(load).not.toHaveBeenCalled();
    });

    it('falls through to the source when Redis is down (get returns null)', async () => {
        const { store } = build(null);
        const load = jest.fn().mockResolvedValue([ROW]);
        expect(await store.getOrLoad(load as never)).toEqual([ROW]);
        expect(load).toHaveBeenCalledTimes(1);
    });

    it('does not cache an empty series', async () => {
        const { store, redis } = build();
        const load = jest.fn().mockResolvedValue([]);
        await store.getOrLoad(load as never);
        await store.getOrLoad(load as never);
        expect(load).toHaveBeenCalledTimes(2);
        expect(redis.set).not.toHaveBeenCalled();
    });

    it('invalidate clears memory and Redis so the next read reloads', async () => {
        const { store, redis } = build();
        const load = jest.fn().mockResolvedValue([ROW]);
        await store.getOrLoad(load as never);
        await store.invalidate();
        expect(redis.del).toHaveBeenCalledWith('historic-spot:all');
        await store.getOrLoad(load as never);
        expect(load).toHaveBeenCalledTimes(2);
    });
});
