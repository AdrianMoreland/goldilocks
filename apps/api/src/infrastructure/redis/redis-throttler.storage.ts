import { Injectable, Logger } from '@nestjs/common';
import { ThrottlerStorage, ThrottlerStorageService } from '@nestjs/throttler';
import { RedisService } from './redis.service';

/**
 * Rate-limit counters in Redis, so limits survive a restart and are shared by every API instance.
 *
 * Failure policy: if Redis is down or errors, the hit is counted in this process's memory instead.
 * Requests are never rejected with a 500 because the limiter's store is unavailable, and limits
 * still apply per instance until Redis returns. Throttlers that set `blockDuration` also use the
 * in-memory store, because this adapter implements a plain fixed window only (none are configured today).
 */
type ThrottlerStorageRecord = Awaited<
    ReturnType<ThrottlerStorage['increment']>
>;

@Injectable()
export class RedisThrottlerStorage implements ThrottlerStorage {
    private readonly logger = new Logger(RedisThrottlerStorage.name);
    private degraded = false;
    private readonly fallback = new ThrottlerStorageService();

    constructor(private readonly redis: RedisService) {}

    async increment(
        key: string,
        ttl: number,
        limit: number,
        blockDuration: number,
        throttlerName: string,
    ): Promise<ThrottlerStorageRecord> {
        if (blockDuration > 0) {
            return this.fallback.increment(
                key,
                ttl,
                limit,
                blockDuration,
                throttlerName,
            );
        }

        const hit = await this.redis.hitWindow(
            `throttle:${throttlerName}:${key}`,
            ttl,
        );
        if (!hit) {
            if (!this.degraded) {
                this.degraded = true;
                this.logger.warn('Redis unavailable, rate limiting in memory');
            }
            return this.fallback.increment(
                key,
                ttl,
                limit,
                blockDuration,
                throttlerName,
            );
        }

        this.degraded = false;
        return {
            totalHits: hit.count,
            timeToExpire: Math.ceil(hit.ttlMs / 1000),
            isBlocked: false,
            timeToBlockExpire: 0,
        };
    }

    onApplicationShutdown() {
        this.fallback.onApplicationShutdown();
    }
}
