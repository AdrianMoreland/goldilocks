import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { PriceAlertListSchema, PriceAlertSchema, type CreatePriceAlert } from '@goldilocks/shared-types';
import { useApiClient } from '@/api/api-client';
import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';

/** My price alerts, with add and remove. */
export function usePriceAlerts() {
    const client = useApiClient();
    const { user } = useAuth();
    const queries = useQueryClient();
    const key = queryKeys.priceAlerts(user?.id ?? '');
    const list = useQuery({ queryKey: key, queryFn: () => client.get('/price-alerts', PriceAlertListSchema), enabled: !!user });
    const done = () => queries.invalidateQueries({ queryKey: key });
    const failed = (e: unknown) => toast.error(e instanceof Error ? e.message : "Couldn't save that alert.");
    const add = useMutation({ mutationFn: (body: CreatePriceAlert) => client.post('/price-alerts', body, PriceAlertSchema), onSuccess: done, onError: failed });
    const remove = useMutation({ mutationFn: (id: number) => client.del(`/price-alerts/${id}`, z.unknown()), onSuccess: done, onError: failed });
    return { list, add, remove };
}
