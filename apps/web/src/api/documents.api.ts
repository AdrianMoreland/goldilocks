import { useApiClient } from '@/api/api-client';
import { ApiError } from '@/hooks/useApi';
import { API_URL } from '@/api/base';
import { authorizedFetch } from '@/lib/session';
import {
    CertificateLookupResponseSchema,
    DocumentListResponseSchema,
    type CertificateDraft,
} from '@goldilocks/shared-types';

/** A PDF as bytes and the file name the server chose. JSON helpers would read a PDF as text. */
async function pdf(path: string, init?: RequestInit): Promise<{ blob: Blob; filename: string }> {
    const res = await authorizedFetch(`${API_URL}${path}`, init);
    if (!res.ok) {
        let message = `Request failed (${res.status})`;
        try {
            const body = (await res.json()) as { message?: unknown };
            if (typeof body.message === 'string') message = body.message;
        } catch {
            /* keep the status line */
        }
        throw new ApiError(message, res.status, '');
    }
    const named = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '');
    return { blob: await res.blob(), filename: named?.[1] ?? 'document.pdf' };
}

/** Customer documents. Needs the Documents page and the generate permission on the server. */
export function useDocumentsApi() {
    const client = useApiClient();
    return {
        list: () => client.get('/documents', DocumentListResponseSchema),
        lookupCertificate: (invoiceRef: string) =>
            client.post('/documents/certificate/lookup', { invoiceRef }, CertificateLookupResponseSchema),
        makeCertificate: (draft: CertificateDraft) =>
            pdf('/documents/certificate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(draft),
            }),
        download: (id: number) => pdf(`/documents/${id}/download`),
    };
}
