// src/api/ai.api.ts
import { useApiClient } from '@/api/api-client';
import { z } from 'zod';
import { AiStatusSchema, AiUnansweredReportSchema, AskResponseSchema, type AiUnansweredQuery, type AskRequestInput } from '@goldilocks/shared-types';

/** The internal AI assistant. Open to every signed-in user - bounded server-side by the per-user quota, the per-minute limit and the daily spend breaker. */
export function useAiApi() {
    const client = useApiClient();

    return {
        getStatus: () => client.get('/ai/status', AiStatusSchema),
        ask: (body: AskRequestInput) => client.post('/ai/ask', body, AskResponseSchema),
        /** Thumbs up or down on one of your own answers; rating again replaces it. */
        /** Admin only: refused and uncited questions, newest first, with weekly counts. */
        getUnanswered: (query: Pick<AiUnansweredQuery, 'status' | 'page' | 'pageSize'>) => {
            const params = new URLSearchParams({ page: String(query.page), pageSize: String(query.pageSize) });
            if (query.status) params.set('status', query.status);
            return client.get(`/admin/ai/unanswered?${params.toString()}`, AiUnansweredReportSchema);
        },
        rate: (questionId: number, helpful: boolean) => client.post(`/ai/questions/${questionId}/feedback`, { helpful }, z.unknown()),
    };
}
