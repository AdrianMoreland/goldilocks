import {
    QUOTE_LINK_DAYS,
    type ManagementFigure,
} from '@goldilocks/shared-types';

export interface Who {
    branch: string;
    product: string;
    person: string;
}

/** Stored tradesheet sums for one branch, product and person in the month. */
export interface FigureRow extends Who {
    trades: number;
    pieces: number;
    sales: number;
    profit: number;
    marginProfit: number;
    marginReceipts: number;
}

/** A quote row or a paid row, in date then sheet order. */
export interface QuoteRow extends Who {
    client: string;
    day: string;
    quote: boolean;
}

export interface Episode extends Who {
    converted: boolean;
    open: boolean;
}

const DAY = 86_400_000;
const at = (day: string) => Date.parse(`${day}T00:00:00Z`);

/**
 * The quote episodes of quoteEpisodes() (analytics.service.ts), each kept with the branch, product and person of the
 * row that started it, so the groups always add up to the app's quote rate. The spec holds the two counts together.
 */
export function ownedEpisodes(
    rows: QuoteRow[],
    from: string,
    to: string,
    today: string,
): Episode[] {
    const byClient = new Map<
        string,
        { quotes: Map<number, QuoteRow>; paid: Map<number, QuoteRow> }
    >();
    for (const r of rows) {
        if (!r.client) continue;
        const c = byClient.get(r.client) ?? {
            quotes: new Map(),
            paid: new Map(),
        };
        const days = r.quote ? c.quotes : c.paid;
        if (!days.has(at(r.day))) days.set(at(r.day), r);
        byClient.set(r.client, c);
    }
    const episodes: Episode[] = [];
    const add = (
        start: number,
        owner: QuoteRow,
        converted: boolean,
        open: boolean,
    ) => {
        const day = new Date(start).toISOString().slice(0, 10);
        if (day < from || day > to) return;
        const { branch, product, person } = owner;
        episodes.push({ branch, product, person, converted, open });
    };
    const now = at(today);
    const span = QUOTE_LINK_DAYS * DAY;
    for (const { quotes, paid } of byClient.values()) {
        const starts = [...quotes.keys()].sort((a, b) => a - b);
        const paidDays = [...paid.keys()].sort((a, b) => a - b);
        const used = new Set<number>();
        let i = 0;
        while (i < starts.length) {
            const start = starts[i];
            let last = start;
            while (i + 1 < starts.length && starts[i + 1] - last <= span)
                last = starts[++i];
            i++;
            const pay = paidDays.find(
                (d) => d >= start && d <= last + span && !used.has(d),
            );
            if (pay !== undefined) used.add(pay);
            add(
                start,
                quotes.get(start)!,
                pay !== undefined,
                pay === undefined && now - last < span,
            );
        }
        for (const d of paidDays)
            if (!used.has(d)) add(d, paid.get(d)!, true, false);
    }
    return episodes;
}

function group(
    rows: FigureRow[],
    episodes: Episode[],
    label: (w: Who) => string,
): ManagementFigure[] {
    const out = new Map<
        string,
        ManagementFigure & { mp: number; mr: number }
    >();
    const of = (name: string) => {
        let f = out.get(name);
        if (!f) {
            f = {
                label: name,
                trades: 0,
                pieces: 0,
                sales: 0,
                profit: 0,
                margin: null,
                quotes: 0,
                converted: 0,
                open: 0,
                mp: 0,
                mr: 0,
            };
            out.set(name, f);
        }
        return f;
    };
    for (const r of rows) {
        const f = of(label(r));
        f.trades += r.trades;
        f.pieces += r.pieces;
        f.sales += r.sales;
        f.profit += r.profit;
        f.mp += r.marginProfit;
        f.mr += r.marginReceipts;
    }
    for (const e of episodes) {
        const f = of(label(e));
        f.quotes += 1;
        if (e.converted) f.converted += 1;
        else if (e.open) f.open += 1;
    }
    return [...out.values()]
        .map(({ mp, mr, ...f }) => ({ ...f, margin: mr > 0 ? mp / mr : null }))
        .sort(
            (a, b) =>
                b.sales - a.sales ||
                b.quotes - a.quotes ||
                a.label.localeCompare(b.label),
        );
}

export function summarise(rows: FigureRow[], episodes: Episode[]) {
    const [total] = group(rows, episodes, () => 'All');
    return {
        total: total ?? {
            label: 'All',
            trades: 0,
            pieces: 0,
            sales: 0,
            profit: 0,
            margin: null,
            quotes: 0,
            converted: 0,
            open: 0,
        },
        byBranch: group(rows, episodes, (w) => w.branch),
        byProduct: group(rows, episodes, (w) => w.product),
        byPerson: group(rows, episodes, (w) => w.person),
    };
}
