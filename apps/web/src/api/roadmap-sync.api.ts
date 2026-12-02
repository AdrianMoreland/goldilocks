import { useApiClient } from '@/api/api-client';
import {
    RoadmapInboxItemSchema,
    RoadmapInboxRefreshSchema,
    RoadmapInboxSchema,
    type RoadmapInboxPromote,
} from '@goldilocks/shared-types';

/** The roadmap inbox calls (admin only on the server too). */
export function useRoadmapSyncApi() {
    const client = useApiClient();

    return {
        getInbox: () => client.get('/roadmap/inbox', RoadmapInboxSchema),
        refreshInbox: () => client.post('/roadmap/inbox/refresh', {}, RoadmapInboxRefreshSchema),
        promoteInboxItem: (id: number, body: RoadmapInboxPromote) => client.post(`/roadmap/inbox/${id}/promote`, body, RoadmapInboxItemSchema),
        dismissInboxItem: (id: number) => client.post(`/roadmap/inbox/${id}/dismiss`, {}, RoadmapInboxItemSchema),
    };
}
