import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import type { ManagementFigures } from '@goldilocks/shared-types';
import { useApiClient } from '@/api/api-client';
import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';

/** One month of management figures (admin). Built by the server, so not re-validated here. */
export function useManagementFigures(month: string) {
    const client = useApiClient();
    const { user } = useAuth();
    return useQuery({
        queryKey: [...queryKeys.analyticsAll, user?.id ?? '', 'management', month] as const,
        queryFn: () => client.get(`/analytics/management?month=${month}`, z.custom<ManagementFigures>()),
        staleTime: 60_000,
    });
}
