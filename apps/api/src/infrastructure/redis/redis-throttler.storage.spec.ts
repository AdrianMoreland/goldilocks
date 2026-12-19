import { RedisThrottlerStorage } from './redis-throttler.storage';
import type { RedisService } from './redis.service';

describe('RedisThrottlerStorage', () => {
    const hitWindow = jest.fn();
    let storage: RedisThrottlerStorage;

    beforeEach(() => {
        hitWindow.mockReset();
        storage = new RedisThrottlerStorage({
            hitWindow,
        } as unknown as RedisService);
    });

    afterEach(() => storage.onApplicationShutdown());

    it('maps a Redis window hit to a throttler record', async () => {
        hitWindow.mockResolvedValue({ count: 4, ttlMs: 2500 });
        const record = await storage.increment(
            'user:1',
            60_000,
            300,
            0,
            'default',
        );
        expect(hitWindow).toHaveBeenCalledWith(
            'throttle:default:user:1',
            60_000,
        );
        expect(record).toEqual({
            totalHits: 4,
            timeToExpire: 3,
            isBlocked: false,
            timeToBlockExpire: 0,
        });
    });

    it('counts in memory instead of failing when Redis is unavailable', async () => {
        hitWindow.mockResolvedValue(null);
        const first = await storage.increment('ip:1', 60_000, 5, 0, 'default');
        const second = await storage.increment('ip:1', 60_000, 5, 0, 'default');
        expect(first.totalHits).toBe(1);
        expect(second.totalHits).toBe(2);
    });

    it('uses the in-memory store for throttlers with a blockDuration', async () => {
        const record = await storage.increment(
            'ip:2',
            60_000,
            1,
            1000,
            'default',
        );
        expect(hitWindow).not.toHaveBeenCalled();
        expect(record.totalHits).toBe(1);
    });
});
