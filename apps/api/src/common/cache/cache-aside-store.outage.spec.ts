import { EventEmitter } from 'node:events';
import { ConfigService } from '@nestjs/config';
import { RedisService } from '../../infrastructure/redis/redis.service';
import { CacheAsideStore } from './cache-aside-store.base';

type FakeClient = EventEmitter & {
    get: jest.Mock;
    set: jest.Mock;
    quit: jest.Mock;
};

const clients: FakeClient[] = [];

jest.mock('ioredis', () => ({
    __esModule: true,
    default: jest.fn().mockImplementation(() => {
        const client = Object.assign(new EventEmitter(), {
            get: jest.fn().mockResolvedValue(null),
            set: jest.fn().mockResolvedValue('OK'),
            quit: jest.fn().mockResolvedValue('OK'),
        });
        clients.push(client);
        return client;
    }),
}));

class TestStore extends CacheAsideStore<
    string,
    { id: string; usable?: boolean }
> {
    constructor(redis: RedisService) {
        super(redis, 60);
    }

    fetch = jest.fn();

    protected cacheKey(key: string): string {
        return `test:${key}`;
    }

    protected fetchFromSource(key: string) {
        return this.fetch(key);
    }

    protected isUsable(value: { usable?: boolean }): boolean {
        return value.usable !== false;
    }
}

function buildRedis(url: string | undefined): RedisService {
    const config = {
        get: jest.fn().mockReturnValue(url),
    } as unknown as ConfigService;
    const redis = new RedisService(config);
    redis.onModuleInit();
    return redis;
}

/** Brings the fake ioredis client to the "ready" state, as on a healthy start. */
function connect(): FakeClient {
    const client = clients[clients.length - 1];
    client.emit('ready');
    return client;
}

describe('CacheAsideStore during a Redis outage', () => {
    const ROW = { id: 'row-1' };

    beforeEach(() => {
        clients.length = 0;
    });

    it('falls through to the source when REDIS_URL is not configured', async () => {
        const redis = buildRedis(undefined);
        const store = new TestStore(redis);
        store.fetch.mockResolvedValue(ROW);

        await expect(store.get('a')).resolves.toEqual(ROW);
        await expect(store.get('a')).resolves.toEqual(ROW);
        expect(store.fetch).toHaveBeenCalledTimes(2);
        expect(clients).toHaveLength(0);
    });

    it('falls through to the source when the connection is down before the first ready', async () => {
        const redis = buildRedis('redis://example:6379');
        const client = clients[0];
        const store = new TestStore(redis);
        store.fetch.mockResolvedValue(ROW);

        await expect(store.get('a')).resolves.toEqual(ROW);
        expect(client.get).not.toHaveBeenCalled();
        expect(client.set).not.toHaveBeenCalled();
    });

    it('falls through to the source when the connection drops, without calling Redis', async () => {
        const redis = buildRedis('redis://example:6379');
        const client = connect();
        const store = new TestStore(redis);
        store.fetch.mockResolvedValue(ROW);

        client.emit('close');

        await expect(store.get('a')).resolves.toEqual(ROW);
        expect(client.get).not.toHaveBeenCalled();
        expect(store.fetch).toHaveBeenCalledWith('a');
    });

    it('falls through to the source when a GET fails mid-flight', async () => {
        const redis = buildRedis('redis://example:6379');
        const client = connect();
        client.get.mockRejectedValue(new Error('ECONNRESET'));
        const store = new TestStore(redis);
        store.fetch.mockResolvedValue(ROW);

        await expect(store.get('a')).resolves.toEqual(ROW);
        expect(client.get).toHaveBeenCalledWith('test:a');
        expect(store.fetch).toHaveBeenCalledTimes(1);
    });

    it('still returns the fresh value when the GET and the write-back both fail', async () => {
        const redis = buildRedis('redis://example:6379');
        const client = connect();
        client.get.mockRejectedValue(new Error('timeout'));
        client.set.mockRejectedValue(new Error('timeout'));
        const store = new TestStore(redis);
        store.fetch.mockResolvedValue(ROW);

        await expect(store.get('a')).resolves.toEqual(ROW);
        expect(client.set).toHaveBeenCalledTimes(1);
    });

    it('returns null when the source has nothing and Redis is down', async () => {
        const redis = buildRedis('redis://example:6379');
        const client = connect();
        client.get.mockRejectedValue(new Error('ECONNREFUSED'));
        const store = new TestStore(redis);
        store.fetch.mockResolvedValue(null);

        await expect(store.get('missing')).resolves.toBeNull();
        expect(client.set).not.toHaveBeenCalled();
    });

    it('queries the source on every read while Redis is down (no stale memory)', async () => {
        const redis = buildRedis('redis://example:6379');
        const client = connect();
        client.get.mockRejectedValue(new Error('ECONNREFUSED'));
        const store = new TestStore(redis);
        store.fetch
            .mockResolvedValueOnce({ id: 'v1' })
            .mockResolvedValueOnce({ id: 'v2' });

        await expect(store.get('a')).resolves.toEqual({ id: 'v1' });
        await expect(store.get('a')).resolves.toEqual({ id: 'v2' });
        expect(store.fetch).toHaveBeenCalledTimes(2);
    });

    it('does not cache an unusable fresh value during an outage', async () => {
        const redis = buildRedis('redis://example:6379');
        const client = connect();
        client.get.mockRejectedValue(new Error('ECONNREFUSED'));
        const store = new TestStore(redis);
        store.fetch.mockResolvedValue({ id: 'bad', usable: false });

        await expect(store.get('a')).resolves.toEqual({
            id: 'bad',
            usable: false,
        });
        expect(client.set).not.toHaveBeenCalled();
    });

    it('lets a source error surface instead of hiding it behind the outage fallback', async () => {
        const redis = buildRedis(undefined);
        const store = new TestStore(redis);
        store.fetch.mockRejectedValue(new Error('database unavailable'));

        await expect(store.get('a')).rejects.toThrow('database unavailable');
    });
});
