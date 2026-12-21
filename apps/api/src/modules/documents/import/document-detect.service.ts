import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import {
    documentKindOf,
    type DocumentDetectResponse,
} from '@goldilocks/shared-types';
import { AuditLogService } from '../../audit-log/audit-log.service';
import { openPdf } from '../correction/pdf-doc';
import { readInvoice } from '../correction/invoice-reader';
import { ImportRefused, PdfTextReader } from './pdf-text';
import { readDocument } from './read-document';

/**
 * Says what an uploaded PDF is, so staff can choose what to make with it. The file is read in memory and
 * dropped: the correction tool stores what it is given, so it must not be the one that looks first.
 */
@Injectable()
export class DocumentDetectService {
    constructor(
        private readonly audit: AuditLogService,
        private readonly reader: PdfTextReader,
    ) {}

    async detect(
        actor: string,
        bytes: Uint8Array,
    ): Promise<DocumentDetectResponse> {
        // the wording tool reads some files the importers refuse, so it is asked as well
        const issued = await openPdf(bytes)
            .then((pdf) => readInvoice(pdf).model)
            .catch(() => null);
        const found = await this.describe(bytes, issued);
        const documentNo = found.documentNo.slice(0, 60);
        await this.audit.record(
            actor,
            'documents.generate',
            `DETECT ${found.documentKind} ${documentNo}`,
        );
        return { ...found, documentNo, correctable: issued !== null };
    }

    private async describe(
        bytes: Uint8Array,
        issued: ReturnType<typeof readInvoice>['model'] | null,
    ): Promise<Omit<DocumentDetectResponse, 'correctable'>> {
        try {
            const doc = await readDocument(this.reader, bytes);
            return {
                documentNo: doc.documentNo,
                documentKind: doc.kind,
                customerName: doc.customerName,
                lineCount: doc.lines.length,
            };
        } catch (e) {
            if (!(e instanceof ImportRefused)) throw e;
            if (!issued) throw new UnprocessableEntityException(e.message);
            return {
                documentNo: issued.invoiceNo,
                documentKind: documentKindOf(issued.invoiceNo) ?? 'INVOICE',
                customerName: issued.customerBlock.split('\n')[0] ?? '',
                lineCount: issued.lines.length,
            };
        }
    }
}
