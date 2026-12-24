import { dayWindowStart } from './date.utils';
import {
    DAY_MS,
    DAY_SECONDS,
    HOUR_MS,
    HOUR_SECONDS,
    MINUTE_MS,
} from './durations';

describe('dayWindowStart', () => {
    const now = new Date('2026-03-30T12:34:56.789Z');

    it('goes back whole 24-hour days, across a clock change', () => {
        expect(dayWindowStart(1, now).toISOString()).toBe(
            '2026-03-29T12:34:56.789Z',
        );
        expect(dayWindowStart(7, now).toISOString()).toBe(
            '2026-03-23T12:34:56.789Z',
        );
    });

    it('counts from the present when no time is given', () => {
        jest.useFakeTimers({ now });
        expect(dayWindowStart(0)).toEqual(now);
        jest.useRealTimers();
    });
});

describe('durations', () => {
    it('are the lengths their names say', () => {
        expect([MINUTE_MS, HOUR_MS, DAY_MS]).toEqual([
            60_000, 3_600_000, 86_400_000,
        ]);
        expect([HOUR_SECONDS, DAY_SECONDS]).toEqual([3600, 86400]);
    });
});
