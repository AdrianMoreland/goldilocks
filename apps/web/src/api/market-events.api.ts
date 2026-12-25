import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { z } from 'zod';
import { MarketEventListSchema, MarketEventSchema, type MarketEventInput } from '@goldilocks/shared-types';
import { useApiClient } from '@/api/api-client';
import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';

const failed = (fallback: string) => (e: unknown) => toast.error(e instanceof Error ? e.message : fallback);

/** Market events typed in by staff: the list, adding one and removing one. */
export function useMarketEvents() {
    const client = useApiClient();
    const cache = useQueryClient();
    const { user } = useAuth();
    const queryKey = queryKeys.analytics(user?.id ?? '', 'market-events', '');
    const reload = () => cache.invalidateQueries({ queryKey });

    const list = useQuery({ queryKey, queryFn: () => client.get('/analytics/market-events', MarketEventListSchema), staleTime: 5 * 60_000 });
    const add = useMutation({
        mutationFn: (body: MarketEventInput) => client.post('/analytics/market-events', body, MarketEventSchema),
        onSuccess: () => {
            toast.success('Event added');
            return reload();
        },
        onError: failed("Couldn't add the event."),
    });
    const remove = useMutation({
        mutationFn: (id: number) => client.del(`/analytics/market-events/${id}`, z.unknown()),
        onSuccess: () => {
            toast.success('Event removed');
            return reload();
        },
        onError: failed("Couldn't remove the event."),
    });
    return { list, add, remove };
}
