import { useApiClient } from '@/api/api-client';
import { postPdf, requestFile } from '@/api/http-client';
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
            requestFile('/documents/certificate', `verification-statement-${draft.invoiceRefs[0] ?? 'document'}.pdf`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(draft),
            }),
        importRecap: async (file: File) => RecapImportResponseSchema.parse(await postPdf('/documents/recap/import', file)),
        lookupRecap: (invoiceRefs: string[]) =>
            client.post('/documents/recap/lookup', { invoiceRefs }, RecapLookupResponseSchema),
        makeRecap: (draft: RecapReady) =>
            requestFile(`/documents/recap`, `holdings-recap-${draft.invoiceRefs[0] ?? 'document'}-${(draft.lots[0]?.metal ?? '').toLowerCase()}.pdf`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(draft),
            }),
        download: (id: number) => requestFile(`/documents/${id}/download`, 'verification-statement.pdf'),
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
            requestFile(
                `/documents/invoice-corrections/${encodeURIComponent(invoiceNo)}/versions/${version}/download`,
                `${/^POR-/i.test(invoiceNo) ? 'purchase-order' : /^PPIN-/i.test(invoiceNo) ? 'purchase-invoice' : 'invoice'}-${invoiceNo}-v${version}.pdf`,
            ),
        followUps: () => client.get('/documents/bc-follow-ups', BcFollowUpListResponseSchema),
        markFollowUpDone: (id: number) => client.post(`/documents/bc-follow-ups/${id}/done`, {}, BcFollowUpListResponseSchema),
    };
}
