import { useApiClient } from '@/api/api-client';
import { ApiError } from '@/hooks/useApi';
import { API_URL } from '@/api/base';
import { authorizedFetch } from '@/lib/session';
import {
    BcFollowUpListResponseSchema,
    CertificateImportResponseSchema,
    CertificateLookupResponseSchema,
    DocumentDetectResponseSchema,
    DocumentListResponseSchema,
    InvoiceCorrectionStateSchema,
    RecapImportResponseSchema,
    RecapLookupResponseSchema,
    type CertificateDraft,
    type RecapReady,
    type CorrectionRequest,
    type InvoiceCorrectionState,
} from '@goldilocks/shared-types';

/** A PDF as bytes and the file name the server chose. JSON helpers would read a PDF as text. */
async function pdf(
    path: string,
    fallbackName: string,
    init?: RequestInit,
): Promise<{ blob: Blob; filename: string }> {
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
    return { blob: await res.blob(), filename: named?.[1] ?? fallbackName };
}

/** Sends a PDF as the raw request body and returns the JSON answer. */
async function postPdf(path: string, file: File): Promise<unknown> {
    const res = await authorizedFetch(`${API_URL}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/pdf' },
        body: file,
    });
    const body = (await res.json().catch(() => ({}))) as { message?: unknown };
    if (!res.ok) {
        throw new ApiError(typeof body.message === 'string' ? body.message : `Request failed (${res.status})`, res.status, '');
    }
    return body;
}

async function uploadInvoice(file: File): Promise<InvoiceCorrectionState> {
    return InvoiceCorrectionStateSchema.parse(await postPdf('/documents/invoice-corrections', file));
}

/** Customer documents. Needs the Documents page and the generate permission on the server. */
export function useDocumentsApi() {
    const client = useApiClient();
    return {
        list: () => client.get('/documents', DocumentListResponseSchema),
        lookupCertificate: (invoiceRef: string) =>
            client.post('/documents/certificate/lookup', { invoiceRef }, CertificateLookupResponseSchema),
        detect: async (file: File) => DocumentDetectResponseSchema.parse(await postPdf('/documents/detect', file)),
        importCertificate: async (file: File) =>
            CertificateImportResponseSchema.parse(await postPdf('/documents/certificate/import', file)),
        makeCertificate: (draft: CertificateDraft) =>
            pdf('/documents/certificate', `verification-statement-${draft.invoiceRefs[0] ?? 'document'}.pdf`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(draft),
            }),
        importRecap: async (file: File) => RecapImportResponseSchema.parse(await postPdf('/documents/recap/import', file)),
        lookupRecap: (invoiceRefs: string[]) =>
            client.post('/documents/recap/lookup', { invoiceRefs }, RecapLookupResponseSchema),
        makeRecap: (draft: RecapReady) =>
            pdf(`/documents/recap`, `holdings-recap-${draft.invoiceRefs[0] ?? 'document'}-${(draft.lots[0]?.metal ?? '').toLowerCase()}.pdf`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(draft),
            }),
        download: (id: number) => pdf(`/documents/${id}/download`, 'verification-statement.pdf'),
        // Invoice corrections. These also need documents.correct-invoice.
        uploadInvoice,
        correctionState: (invoiceNo: string) =>
            client.get(`/documents/invoice-corrections/${encodeURIComponent(invoiceNo)}`, InvoiceCorrectionStateSchema),
        applyCorrection: (invoiceNo: string, request: CorrectionRequest) =>
            client.post(
                `/documents/invoice-corrections/${encodeURIComponent(invoiceNo)}/apply`,
                request,
                InvoiceCorrectionStateSchema,
            ),
        downloadVersion: (invoiceNo: string, version: number) =>
            pdf(
                `/documents/invoice-corrections/${encodeURIComponent(invoiceNo)}/versions/${version}/download`,
                `${/^POR-/i.test(invoiceNo) ? 'purchase-order' : /^PPIN-/i.test(invoiceNo) ? 'purchase-invoice' : 'invoice'}-${invoiceNo}-v${version}.pdf`,
            ),
        followUps: () => client.get('/documents/bc-follow-ups', BcFollowUpListResponseSchema),
        markFollowUpDone: (id: number) => client.post(`/documents/bc-follow-ups/${id}/done`, {}, BcFollowUpListResponseSchema),
    };
}
