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
