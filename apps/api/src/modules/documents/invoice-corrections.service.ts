import { createHash } from 'node:crypto';
import {
    BadRequestException,
    ConflictException,
    Injectable,
    NotFoundException,
    UnprocessableEntityException,
} from '@nestjs/common';
import type {
    BcFollowUpListResponse,
    CorrectionRequest,
    InvoiceCorrectionState,
} from '@goldilocks/shared-types';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import { applyEdits } from './correction/invoice-editor';
import { readInvoice } from './correction/invoice-reader';
import { CorrectionRefused, openPdf } from './correction/pdf-doc';

export interface CorrectionFile {
    bytes: Uint8Array;
    filename: string;
}

const INVOICE_NO = /^[A-Za-z0-9._-]{1,60}$/;
const MONTHS = [
    'jan',
    'feb',
    'mar',
    'apr',
    'may',
    'jun',
    'jul',
    'aug',
    'sep',
    'oct',
    'nov',
    'dec',
];

/** "10 Dec 2026" plus six years, as a date. Null when the invoice date is not in that form. */
function retainUntil(invoiceDate: string): Date | null {
    const m = invoiceDate.match(/^(\d{1,2}) ([A-Za-z]{3})[a-z]* (\d{4})$/);
    const month = MONTHS.indexOf((m?.[2] ?? '').toLowerCase());
    if (!m || month < 0) return null;
    return new Date(Date.UTC(Number(m[3]) + 6, month, Number(m[1])));
}

const sha256 = (bytes: Uint8Array): string =>
    createHash('sha256').update(bytes).digest('hex');

const isUniqueViolation = (e: unknown): boolean =>
    typeof e === 'object' &&
    e !== null &&
    (e as { code?: string }).code === 'P2002';

/** The file-name prefix for a document number: POR- is a purchase order, PPIN- a purchase invoice. */
const kindOf = (no: string): string =>
    /^POR-/i.test(no)
        ? 'purchase-order'
        : /^PPIN-/i.test(no)
          ? 'purchase-invoice'
          : 'invoice';

/**
 * Corrections to issued invoices (F-57 S2). Wording only: the product name, a serial and a comment under a line.
 * Version 0 is the invoice as uploaded and is never changed. Audit entries and logs carry the invoice number,
 * record id and version, never the customer, the reason or the edited text.
 */
@Injectable()
export class InvoiceCorrectionsService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditLogService,
    ) {}

    private refuse(e: unknown): never {
        if (e instanceof CorrectionRefused) {
            throw new UnprocessableEntityException(e.message);
        }
        throw e;
    }

    /** Stores an uploaded invoice as version 0 when its number is new, and returns where the invoice stands. */
    async upload(
        actor: string,
        bytes: Uint8Array,
    ): Promise<InvoiceCorrectionState> {
        let invoiceNo: string;
        let invoiceDate: string;
        try {
            const { model } = readInvoice(await openPdf(bytes));
            invoiceNo = model.invoiceNo;
            invoiceDate = model.invoiceDate;
        } catch (e) {
            this.refuse(e);
        }
        if (!INVOICE_NO.test(invoiceNo)) {
            throw new UnprocessableEntityException(
                'The invoice number could not be read safely from this file.',
            );
        }
        const digest = sha256(bytes);
        const existing = await this.prisma.invoiceCorrection.findUnique({
            where: { invoiceNo_version: { invoiceNo, version: 0 } },
        });
        if (!existing) {
            try {
                await this.prisma.$transaction(async (tx) => {
                    const record = await tx.documentRecord.create({
                        data: {
                            kind: 'INVOICE_CORRECTION',
                            invoiceRefs: [invoiceNo],
                            draft: { version: 0 },
                            createdBy: actor,
                            retainUntil: retainUntil(invoiceDate),
                        },
                    });
                    await tx.documentFile.create({
                        data: {
                            recordId: record.id,
                            content: Buffer.from(bytes),
                            sha256: digest,
                            byteSize: bytes.length,
                        },
                    });
                    await tx.invoiceCorrection.create({
                        data: {
                            invoiceNo,
                            version: 0,
                            recordId: record.id,
                            reason: 'Original as issued',
                            edits: [],
                            sha256: digest,
                            createdBy: actor,
                        },
                    });
                    await this.audit.record(
                        actor,
                        'documents.invoice-upload',
                        `INVOICE_CORRECTION record ${record.id}, invoice ${invoiceNo}, version 0`,
                        tx,
                    );
                });
            } catch (e) {
                if (!isUniqueViolation(e)) throw e;
            }
        }
        const state = await this.state(invoiceNo);
        const original = await this.prisma.invoiceCorrection.findUnique({
            where: { invoiceNo_version: { invoiceNo, version: 0 } },
            select: { sha256: true },
        });
        return { ...state, sameAsOriginal: original?.sha256 === digest };
    }

    private async latest(invoiceNo: string) {
        if (!INVOICE_NO.test(invoiceNo)) {
            throw new BadRequestException('Invalid invoice number');
        }
        const row = await this.prisma.invoiceCorrection.findFirst({
            where: { invoiceNo },
            orderBy: { version: 'desc' },
            include: { record: { include: { file: true } } },
        });
        if (!row?.record.file) throw new NotFoundException('Invoice not found');
        return {
            version: row.version,
            bytes: new Uint8Array(row.record.file.content),
        };
    }

    async state(invoiceNo: string): Promise<InvoiceCorrectionState> {
        const latest = await this.latest(invoiceNo);
        let lines: InvoiceCorrectionState['lines'];
        try {
            const { model } = readInvoice(await openPdf(latest.bytes));
            lines = model.lines.map((l) => ({
                productName: l.productName,
                serial: l.serial,
                comment: l.comment,
            }));
        } catch (e) {
            this.refuse(e);
        }
        const versions = await this.prisma.invoiceCorrection.findMany({
            where: { invoiceNo },
            orderBy: { version: 'asc' },
            select: {
                version: true,
                createdAt: true,
                createdBy: true,
                reason: true,
            },
        });
        return {
            invoiceNo,
            version: latest.version,
            sameAsOriginal: true,
            lines,
            versions: versions.map((v) => ({
                version: v.version,
                createdAt: v.createdAt.toISOString(),
                createdBy: v.createdBy,
                reason: v.reason,
            })),
        };
    }

    async apply(
        actor: string,
        invoiceNo: string,
        request: CorrectionRequest,
    ): Promise<InvoiceCorrectionState> {
        const latest = await this.latest(invoiceNo);
        if (request.baseVersion !== latest.version) {
            throw new ConflictException(
                `This invoice is now at version ${latest.version}. Reload it and try again.`,
            );
        }
        let result: Awaited<ReturnType<typeof applyEdits>>;
        try {
            result = await applyEdits(latest.bytes, request.edits);
        } catch (e) {
            this.refuse(e);
        }
        if (result.after.invoiceNo !== invoiceNo) {
            throw new UnprocessableEntityException(
                'The invoice number changed, which is not allowed.',
            );
        }
        const version = latest.version + 1;
        const digest = sha256(result.bytes);
        try {
            await this.prisma.$transaction(async (tx) => {
                const record = await tx.documentRecord.create({
                    data: {
                        kind: 'INVOICE_CORRECTION',
                        invoiceRefs: [invoiceNo],
                        draft: { version },
                        createdBy: actor,
                        retainUntil: retainUntil(result.after.invoiceDate),
                    },
                });
                await tx.documentFile.create({
                    data: {
                        recordId: record.id,
                        content: new Uint8Array(result.bytes),
                        sha256: digest,
                        byteSize: result.bytes.length,
                    },
                });
                const correction = await tx.invoiceCorrection.create({
                    data: {
                        invoiceNo,
                        version,
                        recordId: record.id,
                        reason: request.reason,
                        edits: request.edits,
                        sha256: digest,
                        createdBy: actor,
                    },
                });
                await tx.bcFollowUp.create({
                    data: { correctionId: correction.id },
                });
                await this.audit.record(
                    actor,
                    'documents.correct-invoice',
                    `INVOICE_CORRECTION record ${record.id}, invoice ${invoiceNo}, version ${version}`,
                    tx,
                );
            });
        } catch (e) {
            if (isUniqueViolation(e)) {
                throw new ConflictException(
                    'Someone else corrected this invoice first. Reload it and try again.',
                );
            }
            throw e;
        }
        return this.state(invoiceNo);
    }

    async download(
        actor: string,
        invoiceNo: string,
        version: number,
    ): Promise<CorrectionFile> {
        if (!INVOICE_NO.test(invoiceNo)) {
            throw new BadRequestException('Invalid invoice number');
        }
        const row = await this.prisma.invoiceCorrection.findUnique({
            where: { invoiceNo_version: { invoiceNo, version } },
            include: { record: { include: { file: true } } },
        });
        if (!row?.record.file) throw new NotFoundException('Version not found');
        await this.audit.record(
            actor,
            'documents.download',
            `INVOICE_CORRECTION record ${row.recordId}, invoice ${invoiceNo}, version ${version}`,
        );
        return {
            bytes: new Uint8Array(row.record.file.content),
            filename: `${kindOf(invoiceNo)}-${invoiceNo}-v${version}.pdf`,
        };
    }

    async followUps(): Promise<BcFollowUpListResponse> {
        const rows = await this.prisma.bcFollowUp.findMany({
            orderBy: [{ state: 'asc' }, { createdAt: 'desc' }],
            take: 100,
            include: {
                correction: {
                    select: { invoiceNo: true, version: true, createdBy: true },
                },
            },
        });
        return {
            items: rows.map((r) => ({
                id: r.id,
                invoiceNo: r.correction.invoiceNo,
                version: r.correction.version,
                state: r.state,
                createdAt: r.createdAt.toISOString(),
                createdBy: r.correction.createdBy,
                doneBy: r.doneBy,
                doneAt: r.doneAt?.toISOString() ?? null,
            })),
        };
    }

    async markDone(actor: string, id: number): Promise<BcFollowUpListResponse> {
        const row = await this.prisma.bcFollowUp.findUnique({
            where: { id },
            include: {
                correction: { select: { invoiceNo: true, version: true } },
            },
        });
        if (!row) throw new NotFoundException('Follow-up not found');
        if (row.state !== 'BC_DONE') {
            await this.prisma.$transaction(async (tx) => {
                await tx.bcFollowUp.update({
                    where: { id },
                    data: {
                        state: 'BC_DONE',
                        doneBy: actor,
                        doneAt: new Date(),
                    },
                });
                await this.audit.record(
                    actor,
                    'documents.bc-follow-up',
                    `INVOICE_CORRECTION invoice ${row.correction.invoiceNo}, version ${row.correction.version}, done in BC`,
                    tx,
                );
            });
        }
        return this.followUps();
    }
}
