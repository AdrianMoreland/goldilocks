import { quoteEpisodes } from './analytics.service';
import {
    ownedEpisodes,
    summarise,
    type FigureRow,
    type QuoteRow,
} from './management-figures.shape';

const row = (
    client: string,
    day: string,
    quote: boolean,
    person = 'AB',
): QuoteRow => ({
    client,
    day,
    quote,
    person,
    branch: 'Dublin',
    product: '1oz Coin',
});

const figures = (over: Partial<FigureRow>): FigureRow => ({
    branch: 'Dublin',
    product: '1oz Coin',
    person: 'AB',
    trades: 1,
    pieces: 1,
    sales: 100,
    profit: 10,
    marginProfit: 10,
    marginReceipts: 100,
    ...over,
});

describe('management figures', () => {
    // Re-quotes, a walk-in sale, a lost quote, an open one, a chain across the month edge and a row with no client.
    const rows = [
        row('ann', '2026-03-02', true),
        row('ann', '2026-03-05', true, 'CD'),
        row('ann', '2026-03-09', false, 'CD'),
        row('bob', '2026-03-10', false, 'CD'),
        row('cat', '2026-03-11', true),
        row('dan', '2026-03-30', true),
        row('eve', '2026-02-27', true),
        row('eve', '2026-03-03', false),
        row('', '2026-03-12', true),
    ];
    const args = ['2026-03-01', '2026-03-31', '2026-04-01'] as const;

    it("counts the same quotes as the app's quote rate", () => {
        const [app] = quoteEpisodes(rows, ...args);
        const mine = ownedEpisodes(rows, ...args);
        expect({
            month: '2026-03',
            quotes: mine.length,
            converted: mine.filter((e) => e.converted).length,
            open: mine.filter((e) => e.open).length,
        }).toEqual(app);
    });

    it('credits a quote to the person who first quoted it', () => {
        const { byPerson, total } = summarise([], ownedEpisodes(rows, ...args));
        const of = (label: string) => byPerson.find((p) => p.label === label);
        expect(of('AB')).toMatchObject({ quotes: 3, converted: 1, open: 1 });
        expect(of('CD')).toMatchObject({ quotes: 1, converted: 1 });
        expect(total).toMatchObject({ quotes: 4, converted: 2, open: 1 });
    });

    it('takes margin over the trades that have a stored profit, per group and in total', () => {
        const { byPerson, total } = summarise(
            [
                figures({}),
                figures({
                    person: 'CD',
                    sales: 300,
                    profit: 0,
                    marginProfit: 0,
                    marginReceipts: 0,
                }),
            ],
            [],
        );
        expect(byPerson.map((p) => [p.label, p.margin])).toEqual([
            ['CD', null],
            ['AB', 0.1],
        ]);
        expect(total).toMatchObject({ sales: 400, profit: 10, margin: 0.1 });
    });

    it('answers zeros for a month with nothing in it', () => {
        expect(summarise([], [])).toMatchObject({
            total: { trades: 0, quotes: 0, margin: null },
            byBranch: [],
        });
    });
});
