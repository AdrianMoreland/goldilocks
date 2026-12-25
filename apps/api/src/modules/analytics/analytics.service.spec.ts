import { AnalyticsService, quoteEpisodes } from './analytics.service';

function setup(rows: unknown[][]) {
    const queue = [...rows];
    const prisma = {
        $queryRaw: jest.fn(() => Promise.resolve(queue.shift() ?? [])),
    };
    const redis = {
        get: jest.fn().mockResolvedValue(null),
        set: jest.fn().mockResolvedValue(undefined),
    };
    return {
        service: new AnalyticsService(prisma as never, redis as never),
        prisma,
        redis,
    };
}

const figures = {
    profit: 100,
    invoiced: 400,
    receipts: 500,
    costs: 400,
    vat: 10,
    hedging: 0,
    notCosted: 0,
    marginProfit: 100,
    marginReceipts: 500,
};

describe('AnalyticsService.money', () => {
    it('returns the typed shape and merges sheet and books by month', async () => {
        const { service, redis } = setup([
            [{ month: '2026-10', branch: 'Dublin', metal: 'GOLD', ...figures }],
            [],
            [{ day: '2026-10-02', profit: 5, invoiced: 7 }],
            [],
            [],
            [
                {
                    month: '2026-10',
                    matched: 300,
                    sheetOnly: 100,
                    matchedRows: 3,
                    sheetOnlyRows: 1,
                },
            ],
            [{ month: '2026-10', amount: 40, docs: 2 }],
            [{ month: '2026-10', amount: 10, docs: 1 }],
            [{ label: 'Acme', value: 500 }],
            [{ label: 'Paid', value: 4 }],
            [{ until: new Date('2026-11-20T00:00:00Z') }],
            [{ branch: 'Dublin' }],
            [{ ...figures, trades: 5 }],
            [{ ...figures, profit: 50, trades: 2 }],
        ]);
        const out = await service.money('90d');
        expect(out.months).toHaveLength(1);
        expect(out.books).toEqual([
            {
                month: '2026-10',
                matched: 300,
                sheetOnly: 100,
                booksOnly: 50,
                matchedRows: 3,
                sheetOnlyRows: 1,
                booksOnlyDocs: 3,
            },
        ]);
        expect(out.branches).toEqual(['Dublin']);
        expect(out.invoicesUntil).toBe('2026-11-20');
        expect(out.kpis.map((k) => k.key)).toEqual([
            'profit',
            'receipts',
            'margin',
            'trades',
        ]);
        expect(out.kpis[0]).toMatchObject({ value: 100, previous: 50 });
        expect(out.kpis[2].value).toBeCloseTo(0.2);
        expect(redis.set).toHaveBeenCalledWith(
            expect.stringContaining('analytics:money:90d:'),
            out,
            300,
        );
    });

    it('serves a cached result without querying', async () => {
        const { service, prisma, redis } = setup([]);
        redis.get.mockResolvedValue({ cached: true });
        await expect(service.money('30d')).resolves.toEqual({ cached: true });
        expect(prisma.$queryRaw).not.toHaveBeenCalled();
    });

    it('has a null margin when nothing was paid', async () => {
        const { service } = setup([
            [],
            [],
            [],
            [],
            [],
            [],
            [],
            [],
            [],
            [],
            [],
            [],
            [{ ...figures, marginReceipts: 0, marginProfit: 0, trades: 0 }],
            [],
        ]);
        const out = await service.money('month');
        expect(out.kpis[2].value).toBeNull();
        expect(out.invoicesUntil).toBeNull();
        expect(out.notes).toEqual([]);
    });
});

describe('AnalyticsService.stockExtra', () => {
    it('returns held, states, lines and premium with today', async () => {
        const { service, redis } = setup([
            [{ day: '2026-09-01', trades: 2, receipts: 900 }],
            [{ month: '2026-10', state: 'INVOICED', trades: 4 }],
            [
                {
                    metal: 'GOLD',
                    kind: 'COIN',
                    family: 'Maple',
                    variant: '1oz',
                    qty: 3,
                },
            ],
            [{ week: '2026-10-05', metal: 'GOLD', median: 0.04, trades: 5 }],
        ]);
        const out = await service.stockExtra('12m');
        expect(out.held).toHaveLength(1);
        expect(out.statesByMonth[0].state).toBe('INVOICED');
        expect(out.lines[0].qty).toBe(3);
        expect(out.premiumCharged[0].median).toBe(0.04);
        expect(out.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(redis.set).toHaveBeenCalledWith(
            expect.stringContaining('analytics:stockx:12m:'),
            out,
            300,
        );
    });
});

describe('AnalyticsService.tokens', () => {
    it('totals cost and tokens over the days', async () => {
        const { service } = setup([
            [
                {
                    day: '2026-11-01',
                    input: 100,
                    cachedInput: 50,
                    output: 20,
                    costUsd: 0.5,
                },
                {
                    day: '2026-11-02',
                    input: 10,
                    cachedInput: 0,
                    output: 5,
                    costUsd: 0.25,
                },
            ],
            [{ n: 7 }],
        ]);
        const out = await service.tokens('ytd');
        expect(out.costUsd).toBeCloseTo(0.75);
        expect(out.questions).toBe(7);
        // Cached input is part of input, so it is not counted twice: 100 + 20 + 10 + 5.
        expect(out.kpis[0]).toMatchObject({ key: 'tokens', value: 135 });
    });

    it('is zero when nobody asked anything', async () => {
        const { service } = setup([[], []]);
        const out = await service.tokens('ytd');
        expect(out).toMatchObject({ byDay: [], costUsd: 0, questions: 0 });
    });
});

describe('quoteEpisodes', () => {
    const run = (rows: { client: string; day: string; quote: boolean }[]) =>
        quoteEpisodes(rows, '2026-10-01', '2026-10-31', '2026-12-01');

    it('counts a quote followed by a payment as converted', () => {
        expect(
            run([
                { client: 'a', day: '2026-10-02', quote: true },
                { client: 'a', day: '2026-10-05', quote: false },
            ]),
        ).toEqual([{ month: '2026-10', quotes: 1, converted: 1, open: 0 }]);
    });

    it('merges re-quotes within the link window into one quote', () => {
        expect(
            run([
                { client: 'a', day: '2026-10-02', quote: true },
                { client: 'a', day: '2026-10-07', quote: true },
            ]),
        ).toEqual([{ month: '2026-10', quotes: 1, converted: 0, open: 0 }]);
    });

    it('counts a payment no quote covers as converted the same day', () => {
        expect(run([{ client: 'a', day: '2026-10-10', quote: false }])).toEqual(
            [{ month: '2026-10', quotes: 1, converted: 1, open: 0 }],
        );
    });

    it('marks a recent unpaid quote as open', () => {
        expect(
            quoteEpisodes(
                [{ client: 'a', day: '2026-10-29', quote: true }],
                '2026-10-01',
                '2026-10-31',
                '2026-11-01',
            ),
        ).toEqual([{ month: '2026-10', quotes: 1, converted: 0, open: 1 }]);
    });

    it('ignores quotes starting outside the period and blank clients', () => {
        expect(
            run([
                { client: 'a', day: '2026-09-25', quote: true },
                { client: '', day: '2026-10-03', quote: true },
            ]),
        ).toEqual([]);
    });
});

describe('AnalyticsService.ratings', () => {
    it('returns the counts and first rating day, and nothing else', async () => {
        const { service, prisma, redis } = setup([
            [
                {
                    helpful: 9,
                    notHelpful: 3,
                    since: new Date('2026-12-05T10:00:00Z'),
                },
            ],
        ]);
        await expect(service.ratings('90d')).resolves.toEqual({
            helpful: 9,
            notHelpful: 3,
            since: '2026-12-05',
        });
        // One query, of the ratings alone: no question log is read.
        expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
        expect(redis.set).toHaveBeenCalledWith(
            expect.stringContaining('analytics:ratings:90d:'),
            expect.anything(),
            300,
        );
    });

    it('is zero with no date before the first rating', async () => {
        const { service } = setup([[]]);
        await expect(service.ratings('90d')).resolves.toEqual({
            helpful: 0,
            notHelpful: 0,
            since: null,
        });
    });
});

describe('AnalyticsService.spotHistory', () => {
    it('returns one row per day from all stored closes, gaps as null', async () => {
        const { service, redis } = setup([
            [
                { day: new Date('2019-03-01'), metal: 'GOLD', close: 1100 },
                { day: new Date('2026-12-23'), metal: 'GOLD', close: 3500 },
                { day: new Date('2026-12-23'), metal: 'SILVER', close: 40 },
            ],
        ]);
        const out = await service.spotHistory();
        expect(out.spot).toEqual([
            {
                day: '2019-03-01',
                GOLD: 1100,
                SILVER: null,
                PLATINUM: null,
                PALLADIUM: null,
            },
            {
                day: '2026-12-23',
                GOLD: 3500,
                SILVER: 40,
                PLATINUM: null,
                PALLADIUM: null,
            },
        ]);
        expect(redis.set).toHaveBeenCalled();
    });
});
