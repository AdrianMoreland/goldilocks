import { Injectable, NotFoundException } from '@nestjs/common';
import {
    CertificateReadySchema,
    buildCertificateDraft,
    type CertificateLookupResponse,
    type CertificateReady,
    type CertificateSourceLine,
    type DocumentListResponse,
} from '@goldilocks/shared-types';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import { renderCertificate } from './certificate.renderer';

export interface GeneratedDocument {
    bytes: Uint8Array;
    filename: string;
}

/** A Prisma Decimal (or nothing) as a number. */
const toNumber = (
    d: { toString(): string } | null | undefined,
): number | null =>
    d === null || d === undefined ? null : Number(d.toString());

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/** The invoice number as a safe file name part: letters and digits, one hyphen between runs. */
const fileSafe = (s: string) =>
    s.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * Customer documents (F-57). A document returns only what it needs: the review form gets the customer's legal name
 * to check, and the stored record holds ids, invoice numbers and the reviewed fields, never the name. Names are read
 * from the customer record each time a PDF is made, and audit entries carry ids and invoice numbers only.
 */
@Injectable()
export class DocumentsService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditLogService,
    ) {}

    /** First draft for a statement: a Zoho-era invoice by number, else Business Central sale rows with that document number. */
    async lookupCertificate(
        invoiceRef: string,
        today: Date,
    ): Promise<CertificateLookupResponse> {
        const ref = invoiceRef.trim();
        const verificationDate = isoDay(today);

        const zoho = await this.prisma.zohoInvoice.findUnique({
            where: { sourceKey: ref },
            include: {
                customer: { select: { name: true } },
                lines: {
                    include: { salesProduct: true },
                    orderBy: { lineNo: 'asc' },
                },
            },
        });
        if (zoho) {
            if (!zoho.customerId || !zoho.customer)
                throw new NotFoundException(
                    'That invoice has no customer linked',
                );
            const lines: CertificateSourceLine[] = zoho.lines.map((l) => ({
                itemName: l.itemName,
                qty: Number(l.qty ?? 0),
                metal: l.salesProduct?.metal ?? null,
                refinery: l.refinery ?? l.salesProduct?.refinery ?? null,
                weightLabel: l.salesProduct?.weightLabel ?? null,
                purityPermille: toNumber(l.salesProduct?.purityPermille),
            }));
            return this.response(
                buildCertificateDraft({
                    customerId: zoho.customerId,
                    invoiceRefs: [zoho.sourceKey],
                    verificationDate,
                    lines,
                }),
                zoho.customer.name,
                'ZOHO',
            );
        }

        const rows = await this.prisma.bcLedgerEntry.findMany({
            where: { documentNo: ref, entryType: 'Sale' },
            select: {
                itemNo: true,
                quantity: true,
                sourceNo: true,
                serialNo: true,
            },
        });
        if (rows.length === 0)
            throw new NotFoundException('No invoice found with that number');
        const sold = new Map<string, number>();
        for (const r of rows)
            sold.set(r.itemNo, (sold.get(r.itemNo) ?? 0) - Number(r.quantity));
        const items = await this.prisma.bcItem.findMany({
            where: { itemNo: { in: [...sold.keys()] } },
            include: { salesProduct: true },
        });
        const lines: CertificateSourceLine[] = items
            .filter((i) => (sold.get(i.itemNo) ?? 0) > 0)
            .map((i) => ({
                itemName: i.description,
                qty: sold.get(i.itemNo) ?? 0,
                metal: i.salesProduct?.metal ?? null,
                refinery: i.refineryHint ?? i.salesProduct?.refinery ?? null,
                weightLabel: i.salesProduct?.weightLabel ?? null,
                purityPermille: toNumber(i.salesProduct?.purityPermille),
            }));
        const customerNo = rows.find((r) => r.sourceNo)?.sourceNo;
        const customer = customerNo
            ? await this.prisma.customer.findFirst({
                  where: { bcCustomerNo: customerNo },
                  select: { id: true, name: true },
              })
            : null;
        if (!customer)
            throw new NotFoundException('That invoice has no customer linked');
        return this.response(
            buildCertificateDraft({
                customerId: customer.id,
                invoiceRefs: [ref],
                verificationDate,
                lines,
            }),
            customer.name,
            'BC',
        );
    }

    private response(
        draft: CertificateLookupResponse['draft'],
        customerName: string,
        source: CertificateLookupResponse['source'],
    ): CertificateLookupResponse {
        if (draft.products.length === 0)
            throw new NotFoundException(
                'That invoice has no gold or silver items',
            );
        return { draft, customerName, source };
    }

    /** Renders the reviewed statement, keeps a record of it and audits it, all in one transaction. */
    async generateCertificate(
        actor: string,
        draft: CertificateReady,
    ): Promise<GeneratedDocument> {
        const customerName = await this.customerNameFor(draft);
        const bytes = await renderCertificate(draft, customerName);
        await this.prisma.$transaction(async (tx) => {
            const record = await tx.documentRecord.create({
                data: {
                    kind: 'CERTIFICATE',
                    customerId: draft.customerId,
                    invoiceRefs: draft.invoiceRefs,
                    // a linked customer's name is never kept in the record
                    draft:
                        draft.customerId === null
                            ? draft
                            : { ...draft, customerName: undefined },
                    createdBy: actor,
                },
            });
            await this.audit.record(
                actor,
                'documents.generate',
                `CERTIFICATE record ${record.id}, invoice ${draft.invoiceRefs.join(', ')}`,
                tx,
            );
        });
        return {
            bytes,
            filename: `verification-statement-${fileSafe(draft.invoiceRefs[0] ?? 'document')}.pdf`,
        };
    }

    /** A linked customer's name is read from their record now; an imported document's typed name is in its draft. */
    private async customerNameFor(draft: CertificateReady): Promise<string> {
        if (draft.customerId === null) return (draft.customerName ?? '').trim();
        const customer = await this.prisma.customer.findUnique({
            where: { id: draft.customerId },
            select: { name: true },
        });
        if (!customer) throw new NotFoundException('Customer not found');
        return customer.name;
    }

    /** Makes the PDF again from a stored record. The name is read from the customer record at this moment. */
    async download(actor: string, id: number): Promise<GeneratedDocument> {
        const record = await this.prisma.documentRecord.findUnique({
            where: { id },
        });
        if (!record || record.kind !== 'CERTIFICATE')
            throw new NotFoundException('Document not found');
        const draft = CertificateReadySchema.parse(record.draft);
        const customerName = await this.customerNameFor(draft);
        const bytes = await renderCertificate(draft, customerName);
        await this.audit.record(
            actor,
            'documents.download',
            `CERTIFICATE record ${record.id}`,
        );
        return {
            bytes,
            filename: `verification-statement-${fileSafe(draft.invoiceRefs[0] ?? 'document')}.pdf`,
        };
    }

    async list(): Promise<DocumentListResponse> {
        const rows = await this.prisma.documentRecord.findMany({
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: 50,
            select: {
                id: true,
                kind: true,
                invoiceRefs: true,
                createdAt: true,
                createdBy: true,
            },
        });
        return {
            documents: rows.map((r) => ({
                id: r.id,
                kind: r.kind,
                invoiceRefs: r.invoiceRefs,
                createdAt: r.createdAt.toISOString(),
                createdBy: r.createdBy,
            })),
        };
    }
}
