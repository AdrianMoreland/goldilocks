import {
    INTRADAY_MIN_POINTS,
    IntradaySpotService,
    dublinMidnight,
} from './intraday-spot.service';

describe('dublinMidnight', () => {
    it('is local midnight in summer (UTC+1)', () => {
        expect(
            dublinMidnight(new Date('2026-07-10T12:30:15Z')).toISOString(),
        ).toBe('2026-07-09T23:00:00.000Z');
    });
    it('is local midnight in winter (UTC+0)', () => {
        expect(
            dublinMidnight(new Date('2026-12-01T09:00:00Z')).toISOString(),
        ).toBe('2026-12-01T00:00:00.000Z');
    });

    describe('on the day the clocks go forward (last Sunday of March, 2026-03-29)', () => {
        // 23-hour day: midnight is still GMT; the clocks jump from 01:00 to 02:00 local.
        it.each([
            ['before the change', '2026-03-29T00:30:00Z'],
            ['just after the change', '2026-03-29T01:10:00Z'],
            ['in the afternoon', '2026-03-29T15:00:00Z'],
            ['late in the evening', '2026-03-29T22:30:00Z'],
        ])('starts at 00:00 GMT %s', (_label, now) => {
            expect(dublinMidnight(new Date(now)).toISOString()).toBe(
                '2026-03-29T00:00:00.000Z',
            );
        });
        it('starts the next day at 00:00 BST, an hour before UTC midnight', () => {
            expect(
                dublinMidnight(new Date('2026-03-29T23:30:00Z')).toISOString(),
            ).toBe('2026-03-29T23:00:00.000Z');
        });
        it('starts the day before at plain GMT midnight', () => {
            expect(
                dublinMidnight(new Date('2026-03-28T18:00:00Z')).toISOString(),
            ).toBe('2026-03-28T00:00:00.000Z');
        });
    });

    describe('on the day the clocks go back (last Sunday of October, 2026-10-25)', () => {
        // 25-hour day: midnight is still BST; the clocks fall from 02:00 to 01:00 local.
        it.each([
            ['before the change', '2026-10-25T00:30:00Z'],
            ['just after the change', '2026-10-25T01:10:00Z'],
            ['in the afternoon', '2026-10-25T15:00:00Z'],
            ['late in the evening', '2026-10-25T23:30:00Z'],
        ])('starts at 00:00 BST %s', (_label, now) => {
            expect(dublinMidnight(new Date(now)).toISOString()).toBe(
                '2026-10-24T23:00:00.000Z',
            );
        });
        it('starts the next day at 00:00 GMT', () => {
            expect(
                dublinMidnight(new Date('2026-10-26T00:00:00Z')).toISOString(),
            ).toBe('2026-10-26T00:00:00.000Z');
        });
        it('starts the day before at BST midnight', () => {
            expect(
                dublinMidnight(new Date('2026-10-24T12:00:00Z')).toISOString(),
            ).toBe('2026-10-23T23:00:00.000Z');
        });
    });
});

describe('IntradaySpotService', () => {
    it("returns today's points oldest first as plain numbers", async () => {
        const findMany = jest.fn().mockResolvedValue([
            {
                metalType: 'GOLD',
                priceEur: { toString: () => '2000.5' },
                timestamp: new Date('2026-12-01T08:00:00Z'),
            },
        ]);
        const service = new IntradaySpotService({
            metalSpotPrice: { findMany },
        } as never);
        const out = await service.today(new Date('2026-12-01T09:00:00Z'));
        expect(findMany).toHaveBeenCalledWith(
            expect.objectContaining({ orderBy: { timestamp: 'asc' } }),
        );
        expect(out).toEqual({
            since: '2026-12-01T00:00:00.000Z',
            minPoints: INTRADAY_MIN_POINTS,
            points: [
                {
                    metalType: 'GOLD',
                    priceEur: 2000.5,
                    timestamp: '2026-12-01T08:00:00.000Z',
                },
            ],
        });
    });
});
