import { useApiClient } from '@/api/api-client';
import { NewsListSchema } from '@goldilocks/shared-types';

export function useNewsApi() {
    const client = useApiClient();

    return {
        list: () => client.get('/news', NewsListSchema),
    };
}
