import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useApiClient } from '@/api/api-client';
import { queryKeys } from '@/lib/query-keys';
import {
    HeldCutoffSchema,
    type AnalyticsPreset,
    type HeldCutoff,
    ChatbotAnalytics,
    CustomersAnalytics,
    InventoryAnalytics,
    MoneyAnalytics,
    StockExtraAnalytics,
    TokenAnalytics,
    OpsAnalytics,
    OrdersAnalytics,
    PricingAnalytics,
    SalesAnalytics,
    SpotHistoryAnalytics,
} from '@goldilocks/shared-types';

/** The Analytics tabs. Shapes come from shared-types; the server builds them, so they are not re-validated here. */
export function useAnalyticsApi() {
    const client = useApiClient();
    const get = <T,>(path: string, preset: AnalyticsPreset) => client.get(`/analytics/${path}?preset=${preset}`, z.custom<T>());

    return {
        pricing: (preset: AnalyticsPreset) => get<PricingAnalytics>('spot', preset),
        sales: (preset: AnalyticsPreset) => get<SalesAnalytics>('sales', preset),
        orders: (preset: AnalyticsPreset) => get<OrdersAnalytics>('orders', preset),
        inventory: (preset: AnalyticsPreset) => get<InventoryAnalytics>('inventory', preset),
        customers: (preset: AnalyticsPreset) => get<CustomersAnalytics>('customers', preset),
        chatbot: (preset: AnalyticsPreset) => get<ChatbotAnalytics>('ai', preset),
        ratings: (preset: AnalyticsPreset) => get<ChatbotAnalytics['feedback']>('ai-ratings', preset),
        ops: (preset: AnalyticsPreset) => get<OpsAnalytics>('ops', preset),
        money: (preset: AnalyticsPreset) => get<MoneyAnalytics>('money', preset),
        stockExtra: (preset: AnalyticsPreset) => get<StockExtraAnalytics>('stock-extra', preset),
        tokens: (preset: AnalyticsPreset) => get<TokenAnalytics>('tokens', preset),
    };
}

function useHeldCutoffApi() {
    const client = useApiClient();
    return {
        get: () => client.get('/analytics/held-cutoff', HeldCutoffSchema),
        save: (body: HeldCutoff) => client.put('/analytics/held-cutoff', body, HeldCutoffSchema),
    };
}

/** The date from which held stock is counted (readable with the trade permission), and the admin-only save. */
export function useHeldCutoff() {
    const api = useHeldCutoffApi();
    const client = useQueryClient();
    const query = useQuery({ queryKey: queryKeys.analyticsHeldCutoff, queryFn: api.get, staleTime: 5 * 60_000 });
    const save = useMutation({
        mutationFn: (body: HeldCutoff) => api.save(body),
        onSuccess: () => {
            toast.success('Held cut-off saved.');
            // Every analytics figure that counts held stock changes with the date.
            return Promise.all([
                client.invalidateQueries({ queryKey: queryKeys.analyticsHeldCutoff }),
                client.invalidateQueries({ queryKey: queryKeys.analyticsAll }),
            ]);
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't save the cut-off."),
    });
    return { cutoff: query.data, loading: query.isPending, save: save.mutate, saving: save.isPending };
}

/** Every stored daily close, for the Market tab's "Max" range. Loaded only once something asks for Max. */
export function useSpotHistory(enabled: boolean) {
    const client = useApiClient();
    return useQuery({
        queryKey: queryKeys.analyticsSpotHistory,
        queryFn: () => client.get('/analytics/spot-history', z.custom<SpotHistoryAnalytics>()),
        staleTime: 5 * 60_000,
        enabled,
    });
}
