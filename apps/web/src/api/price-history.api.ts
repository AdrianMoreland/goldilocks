import { z } from 'zod';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { PriceOnDate, ProductPriceHistory } from '@goldilocks/shared-types';
import { useApiClient } from '@/api/api-client';
import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';

/** The daily price record. Shapes come from shared-types; the server builds them, so they are not re-validated here. */
export function usePriceOnDate(date: string) {
    const client = useApiClient();
    const { user } = useAuth();
    return useQuery({
        queryKey: queryKeys.analytics(user?.id ?? '', 'price-on-date', date),
        queryFn: () => client.get(`/analytics/price-history${date ? `?date=${date}` : ''}`, z.custom<PriceOnDate>()),
        placeholderData: keepPreviousData,
        staleTime: 5 * 60_000,
    });
}

export function useProductPriceHistory(productId: number) {
    const client = useApiClient();
    const { user } = useAuth();
    return useQuery({
        queryKey: queryKeys.analytics(user?.id ?? '', 'price-of-product', String(productId)),
        queryFn: () => client.get(`/analytics/price-history/products/${productId}`, z.custom<ProductPriceHistory>()),
        staleTime: 5 * 60_000,
    });
}
