import { DAY_MS } from './durations';

export function getYesterday(): string {
    const date = new Date();

    date.setUTCDate(date.getUTCDate() - 1);

    return date.toISOString().slice(0, 10);
}

/** Where a window of whole 24-hour days ending at `now` starts. */
export function dayWindowStart(days: number, now: Date = new Date()): Date {
    return new Date(now.getTime() - days * DAY_MS);
}
