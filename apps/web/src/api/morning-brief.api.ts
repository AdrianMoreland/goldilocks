import { useApiClient } from '@/api/api-client';
import { MorningBriefSchema } from '@goldilocks/shared-types';

export function useMorningBriefApi() {
    const client = useApiClient();

    return {
        get: () => client.get('/morning-brief', MorningBriefSchema),
    };
}
