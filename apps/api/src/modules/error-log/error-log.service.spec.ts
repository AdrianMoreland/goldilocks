import type { ClientErrorReport } from '@goldilocks/shared-types';
import { ErrorLogService } from './error-log.service';
import type { RedisService } from '../../infrastructure/redis/redis.service';

// Redis unavailable: the service falls back to its in-memory lists.
const redis = {
    listRange: async () => null,
    pushCapped: async () => undefined,
    del: async () => undefined,
} as unknown as RedisService;

const report = (i: number): ClientErrorReport => ({
    reference: `REF-${i}`,
    occurredAt: new Date().toISOString(),
    severity: 'error',
    kind: 'network',
    message: 'boom',
});

describe('ErrorLogService', () => {
    it('keeps every server entry when client reports exceed the cap', async () => {
        const log = new ErrorLogService(redis);
        const reference = await log.record({ kind: 'database', message: 'db' });
        await log.recordClientReports(
            Array.from({ length: 600 }, (_, i) => report(i)),
            null,
            null,
        );
        const { entries } = await log.getRecent(500);
        expect(entries.map((e) => e.reference)).toContain(reference);
        expect(entries.filter((e) => e.source === 'client')).toHaveLength(200);
    });

    it('marks client references so they cannot match a server reference', async () => {
        const log = new ErrorLogService(redis);
        await log.recordClientReports([report(1)], null, null);
        const { entries } = await log.getRecent(10);
        expect(entries[0]?.reference).toBe('C-REF-1');
    });
});
