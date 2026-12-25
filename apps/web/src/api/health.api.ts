import { z } from 'zod';
import { useApiClient } from '@/api/api-client';
import {
    FetchAttemptSchema,
    HealthCheckRecordSchema,
    HealthDiagnosticsSchema,
    HealthSnapshotSchema,
    SettingEntrySchema,
} from '@goldilocks/shared-types';
import type { FetchTrigger } from '@goldilocks/shared-types';

export interface FetchHistoryFilters {
    success?: 'true' | 'false';
    triggeredBy?: FetchTrigger;
    from?: string;
    limit: number;
}

export function fetchHistoryPath({ success, triggeredBy, from, limit }: FetchHistoryFilters): string {
    const query = new URLSearchParams({ limit: String(limit) });
    if (success) query.set('success', success);
    if (triggeredBy) query.set('triggeredBy', triggeredBy);
    if (from) query.set('from', from);
    return `/admin/health/fetch-history?${query.toString()}`;
}

/** Admin health panel (O-03). Read-only and admin-only on the server; none of these calls the price vendor. */
export function useHealthApi() {
    const client = useApiClient();

    return {
        getSnapshot: () => client.get('/admin/health', HealthSnapshotSchema),
        getChecks: (from: string) =>
            client.get(`/admin/health/history?limit=500&from=${encodeURIComponent(from)}`, z.object({ entries: z.array(HealthCheckRecordSchema) })),
        getFetchHistory: (filters: FetchHistoryFilters) =>
            client.get(fetchHistoryPath(filters), z.object({ entries: z.array(FetchAttemptSchema) })),
        getSettings: () => client.get('/admin/health/settings', z.object({ settings: z.array(SettingEntrySchema) })),
        getDiagnostics: () => client.get('/admin/health/diagnostics', HealthDiagnosticsSchema),
    };
}
