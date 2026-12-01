import type {
    PermissionKey,
    StockExtraAnalytics,
} from '@goldilocks/shared-types';
import { stockExtraFor } from './stock-extra.filter';

const data: StockExtraAnalytics = {
    period: {
        preset: 'ytd',
        current: { from: '2026-01-01', to: '2026-12-01' },
        previous: { from: '2025-01-01', to: '2025-12-01' },
    },
    kpis: [],
    notes: [],
    held: [{ day: '2026-11-01', trades: 2, receipts: 5000 }],
    statesByMonth: [{ month: '2026-11', state: 'PAID', trades: 3 }],
    lines: [
        {
            metal: 'GOLD',
            kind: 'BAR',
            family: 'Valcambi',
            variant: '1oz',
            qty: 4,
        },
    ],
    premiumCharged: [
        { week: '2026-11-02', metal: 'GOLD', median: 0.05, trades: 4 },
    ],
    today: '2026-12-01',
};

const parts = (held: PermissionKey[]) => {
    const out = stockExtraFor(data, held);
    return {
        lines: out.lines.length,
        held: out.held.length,
        states: out.statesByMonth.length,
        premium: out.premiumCharged.length,
    };
};

describe('stockExtraFor', () => {
    it('gives Market holders only the premium charged', () => {
        expect(parts(['page.analytics', 'analytics.market'])).toEqual({
            lines: 0,
            held: 0,
            states: 0,
            premium: 1,
        });
    });

    it('gives Stock holders only the stock lines', () => {
        expect(parts(['page.analytics', 'analytics.stock'])).toEqual({
            lines: 1,
            held: 0,
            states: 0,
            premium: 0,
        });
    });

    it('gives Trade holders goods held and trade states', () => {
        expect(parts(['page.analytics', 'analytics.trade'])).toEqual({
            lines: 0,
            held: 1,
            states: 1,
            premium: 0,
        });
    });

    it('gives someone with all three keys everything', () => {
        expect(
            parts(['analytics.market', 'analytics.trade', 'analytics.stock']),
        ).toEqual({ lines: 1, held: 1, states: 1, premium: 1 });
    });
});
