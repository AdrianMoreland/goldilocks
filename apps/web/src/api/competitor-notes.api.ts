import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CompetitorNoteListSchema, CompetitorNoteSchema, type CreateCompetitorNote } from '@goldilocks/shared-types';
import { useApiClient } from '@/api/api-client';
import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';

/** Noted competitor prices, with add and remove. Keyed by person: who may remove a note differs. */
export function useCompetitorNotes() {
    const client = useApiClient();
    const { user } = useAuth();
    const queries = useQueryClient();
    const key = queryKeys.analytics(user?.id ?? '', 'competitor-notes', '');
    const list = useQuery({ queryKey: key, queryFn: () => client.get('/analytics/competitor-notes', CompetitorNoteListSchema), enabled: !!user });
    const done = () => queries.invalidateQueries({ queryKey: key });
    const failed = (e: unknown) => toast.error(e instanceof Error ? e.message : "Couldn't save that note.");
    const add = useMutation({ mutationFn: (body: CreateCompetitorNote) => client.post('/analytics/competitor-notes', body, CompetitorNoteSchema), onSuccess: done, onError: failed });
    const remove = useMutation({ mutationFn: (id: number) => client.del(`/analytics/competitor-notes/${id}`, z.unknown()), onSuccess: done, onError: failed });
    return { list, add, remove };
}
