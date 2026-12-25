// src/api/market-data.api.ts
import { useApiClient } from '@/api/api-client';
import { IntradaySpotResponseSchema, MarketDataResponseSchema, ProductArraySchema, SpotStatusResponseSchema } from '@goldilocks/shared-types';
import type { MetalType } from '../lib/types.ts';

export type SpotOverrideRequest = Partial<Record<MetalType, number>>;

/**
 * The single source of truth for the dashboard: spot prices, historic
 * spot prices, and products are always fetched together so the priced
 * products on screen are guaranteed to match the spot prices shown next
 * to them - never two independently-stale snapshots.
 */
export function useMarketDataApi() {
    const client = useApiClient();

    return {
        getMarketData: (options?: { quiet?: boolean; silentShape?: boolean }) => client.get('/market-data', MarketDataResponseSchema, options),

        /** Today's points since midnight (Dublin): the chart's 1D range. */
        getIntraday: () => client.get('/market-data/intraday', IntradaySpotResponseSchema),

        /** Light poll: price times and auto-refresh state only. Quiet: the feed indicator shows a failure. */
        getSpotStatus: (options?: { silentShape?: boolean }) => client.get('/market-data/spot-status', SpotStatusResponseSchema, { ...options, quiet: true }),

        recalculate: (overrides: SpotOverrideRequest) =>
            client.post('/market-data/recalculate', overrides, ProductArraySchema),

        refreshMarketData: () =>
            client.post(
                '/market-data/refresh',
                undefined,
                MarketDataResponseSchema
            ),
    };
}
