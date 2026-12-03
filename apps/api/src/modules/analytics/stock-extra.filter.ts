import type {
    PermissionKey,
    StockExtraAnalytics,
} from '@goldilocks/shared-types';

/**
 * Stock & orders extras are read by three tabs, so the route accepts any of their keys. Each part goes only to the
 * key whose tab shows it: live stock lines to Stock, goods held and trade states to Trade, premium charged to Market.
 */
export function stockExtraFor(
    data: StockExtraAnalytics,
    held: readonly PermissionKey[],
): StockExtraAnalytics {
    const has = (key: PermissionKey) => held.includes(key);
    return {
        ...data,
        lines: has('analytics.stock') ? data.lines : [],
        held: has('analytics.trade') ? data.held : [],
        statesByMonth: has('analytics.trade') ? data.statesByMonth : [],
        premiumCharged: has('analytics.market') ? data.premiumCharged : [],
    };
}
