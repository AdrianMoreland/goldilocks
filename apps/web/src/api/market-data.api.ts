// src/api/market-data.api.ts
import { useApiClient } from '@/api/api-client';
import { MarketDataResponseSchema, ProductArraySchema, SpotStatusResponseSchema } from '@goldilocks/shared-types';
import type { MetalType } from '../lib/types.ts';
import { z } from 'zod';

export interface IntradaySpot {
    since: string;
    minPoints: number;
    points: { metalType: MetalType; priceEur: number; timestamp: string }[];
}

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
        getMarketData: () => client.get('/market-data', MarketDataResponseSchema),

        /** Today's points since midnight (Dublin): the chart's 1D range. */
        getIntraday: () => client.get('/market-data/intraday', z.custom<IntradaySpot>()),

        /** Light poll: price times and auto-refresh state only. */
        getSpotStatus: () => client.get('/market-data/spot-status', SpotStatusResponseSchema),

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
