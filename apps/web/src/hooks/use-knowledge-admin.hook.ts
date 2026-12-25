import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { KbDocument, KbDocumentListResponse, KbStatus, KbVisibility, UpdateKbDocumentRequest } from '@goldilocks/shared-types';
import { useKnowledgeApi } from '@/api/knowledge.api';
import { ApiError } from '@/api/http-client';
import { queryKeys } from '@/lib/query-keys';

/** True when the API refused a save because someone else changed the SOP first (HTTP 409). */
export function isEditConflict(error: unknown): boolean {
    return error instanceof ApiError && error.status === 409;
}

const STATUS_DONE: Record<KbStatus, string> = {
    approved: 'Approved',
    draft: 'Returned to draft',
    retired: 'Retired',
};

/**
 * Admin actions on a SOP: edit its text, and move it through draft → approved.
 * The server enforces every rule (admin-only, no approval while a [TODO]
 * remains, no edit that would break a link); this just calls it and refreshes
 * the library so the reader shows the new state straight away.
 */
export function useKnowledgeAdmin(slug: string) {
    const { updateDocument, setStatus, setVisibility } = useKnowledgeApi();
    const queryClient = useQueryClient();
    const refresh = () => queryClient.invalidateQueries({ queryKey: queryKeys.knowledge.documents });
    /** Fetches the SOPs again and returns this one as it is now, for the "load latest version" step after a conflict. */
    const loadLatest = async (): Promise<KbDocument | undefined> => {
        await queryClient.refetchQueries({ queryKey: queryKeys.knowledge.documents });
        return queryClient
            .getQueryData<KbDocumentListResponse>(queryKeys.knowledge.documents)
            ?.documents.find((doc) => doc.slug === slug);
    };

    const save = useMutation({
        mutationFn: (body: UpdateKbDocumentRequest) => updateDocument(slug, body),
        onSuccess: async (saved) => {
            await refresh();
            toast.success(saved.status === 'draft' ? 'Saved - this procedure needs approving again' : 'Saved');
        },
    });

    const changeStatus = useMutation({
        mutationFn: (status: KbStatus) => setStatus(slug, status),
        onSuccess: async (saved) => {
            await refresh();
            toast.success(`${STATUS_DONE[saved.status]}${saved.status === 'approved' ? ` - now version ${saved.version}` : ''}`);
        },
    });

    const changeVisibility = useMutation({
        mutationFn: (visibility: KbVisibility) => setVisibility(slug, visibility),
        onSuccess: async (saved) => {
            await refresh();
            toast.success(saved.visibility === 'all' ? 'Now visible to UK branches too' : 'Now visible to Irish branches only');
        },
    });

    return { save, changeStatus, changeVisibility, loadLatest };
}
