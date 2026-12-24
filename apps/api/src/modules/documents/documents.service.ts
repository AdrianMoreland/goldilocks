import {
    BadRequestException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import {
    CertificateReadySchema,
    RecapReadySchema,
    type RecapReady,
    buildCertificateDraft,
    draftRecapLots,
    type RecapLookupRequest,
    type RecapLookupResponse,
    type RecapSourceLine,
    type CertificateLookupResponse,
    type CertificateReady,
    type CertificateSourceLine,
    type DocumentListResponse,
} from '@goldilocks/shared-types';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import { renderCertificate } from './certificate.renderer';
import { assumedGoldNote, printedMetal } from './import/detect';
import { splitVat, VAT_INCLUDED_NOTE } from './line-vat';
import { renderRecap } from './recap.renderer';

export interface GeneratedDocument {
    bytes: Uint8Array;
    filename: string;
}

/** A Prisma Decimal (or nothing) as a number. */
const toNumber = (
    d: { toString(): string } | null | undefined,
): number | null =>
    d === null || d === undefined ? null : Number(d.toString());

/** The metal of a Zoho line: its product's, else the one its text names. */
const metalOf = (l: {
    itemName: string;
    itemDesc: string | null;
    salesProduct: { metal: string } | null;
}): string | null =>
    l.salesProduct?.metal ?? printedMetal(l.itemName, l.itemDesc ?? '').metal;

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/** The invoice number as a safe file name part: letters and digits, one hyphen between runs. */
const fileSafe = (s: string) =>
    s.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');

const recapFilename = (d: RecapReady) =>
    `holdings-recap-${fileSafe(d.invoiceRefs[0] ?? 'document')}-${(d.lots[0]?.metal ?? '').toLowerCase()}.pdf`;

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

    /** Purchase lines for a holdings recap: the invoices (Zoho-era or Business Central) of one customer, each gold or silver line offered for approval. */
    async lookupRecap(req: RecapLookupRequest): Promise<RecapLookupResponse> {
        const lines: RecapSourceLine[] = [];
        let customer: { id: number; name: string } | null = null;
        const notes = new Set<string>();
        for (const ref of [...new Set(req.invoiceRefs.map((r) => r.trim()))]) {
            const found = await this.recapInvoice(ref);
            if (customer && customer.id !== found.customer.id)
                throw new BadRequestException(
                    'Those invoices belong to different customers',
                );
            customer = found.customer;
            lines.push(...found.lines);
            found.notes.forEach((n) => notes.add(n));
        }
        if (!customer)
            throw new NotFoundException('No invoice found with that number');
        const drafted = draftRecapLots(lines);
        return {
            customerId: customer.id,
            customerName: customer.name,
            currency: 'EUR',
            lots: drafted.lots,
            notes: [...notes, ...drafted.notes],
        };
    }

    private async recapInvoice(ref: string): Promise<{
        customer: { id: number; name: string };
        lines: RecapSourceLine[];
        notes: string[];
    }> {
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
            // Zoho keeps no VAT per line: it is whatever the invoice total has on top of the lines.
            const nets = zoho.lines.map((l) => ({
                net: Math.round((toNumber(l.lineTotal) ?? 0) * 100),
                kind:
                    metalOf(l) === 'GOLD'
                        ? ('gold' as const)
                        : metalOf(l) === 'SILVER'
                          ? ('silver' as const)
                          : ('other' as const),
            }));
            const total = toNumber(zoho.total);
            const extra =
                total === null
                    ? 0
                    : Math.round(total * 100) -
                      nets.reduce((a, l) => a + l.net, 0);
            const split = splitVat(nets, extra, null, 23);
            const vat = Array.isArray(split) ? split : [];
            const notes =
                split === null
                    ? [
                          `${ref}: the invoice total is above its lines and the difference is not VAT at 23%, so the costs are before VAT. Check them.`,
                      ]
                    : vat.some((v) => v > 0)
                      ? [VAT_INCLUDED_NOTE]
                      : [];
            return {
                customer: { id: zoho.customerId, ...zoho.customer },
                notes: [
                    ...notes,
                    ...zoho.lines
                        .filter(
                            (l) =>
                                !l.salesProduct &&
                                printedMetal(l.itemName, l.itemDesc ?? '')
                                    .assumed,
                        )
                        .map((l) => assumedGoldNote(l.itemName)),
                ],
                lines: zoho.lines.map((l, i) => ({
                    key: `${ref}#${l.id}`,
                    invoiceRef: ref,
                    itemName: l.salesProduct?.name ?? l.itemName,
                    printedName: l.itemName,
                    description: l.itemDesc,
                    refinery: l.salesProduct?.refinery ?? l.refinery,
                    qty: Number(l.qty ?? 0),
                    metal: metalOf(l),
                    weightLabel: l.salesProduct?.weightLabel ?? null,
                    purityPermille: toNumber(l.salesProduct?.purityPermille),
                    cost:
                        toNumber(l.lineTotal) === null
                            ? null
                            : ((nets[i]?.net ?? 0) + (vat[i] ?? 0)) / 100,
                })),
            };
        }
        const rows = await this.prisma.bcLedgerEntry.findMany({
            where: { documentNo: ref, entryType: 'Sale' },
            select: {
                itemNo: true,
                quantity: true,
                salesAmount: true,
                sourceNo: true,
                serialNo: true,
            },
        });
        if (rows.length === 0)
            throw new NotFoundException('No invoice found with that number');
        const qty = new Map<string, number>();
        const amount = new Map<string, number>();
        const serials = new Map<string, Set<string>>();
        for (const r of rows) {
            const serial = r.serialNo?.trim();
            if (serial) {
                const own = serials.get(r.itemNo) ?? new Set<string>();
                // a sale takes stock out (negative); the same serial coming back is a reversal
                if (Number(r.quantity) < 0) own.add(serial);
                else own.delete(serial);
                serials.set(r.itemNo, own);
            }
            qty.set(r.itemNo, (qty.get(r.itemNo) ?? 0) - Number(r.quantity));
            amount.set(
                r.itemNo,
                (amount.get(r.itemNo) ?? 0) + Number(r.salesAmount ?? 0),
            );
        }
        const items = await this.prisma.bcItem.findMany({
            where: { itemNo: { in: [...qty.keys()] } },
            include: { salesProduct: { include: { pricingProduct: true } } },
        });
        const customerNo = rows.find((r) => r.sourceNo)?.sourceNo;
        const customer = customerNo
            ? await this.prisma.customer.findFirst({
                  where: { bcCustomerNo: customerNo },
                  select: { id: true, name: true },
              })
            : null;
        if (!customer)
            throw new NotFoundException('That invoice has no customer linked');
        // Business Central sales amounts are before VAT and its ledger records none. The product's rate cannot
        // stand in for it (silver sold into bonded storage carries none), so staff are told instead.
        const notes = items
            .filter(
                (i) =>
                    (qty.get(i.itemNo) ?? 0) > 0 &&
                    Number(i.salesProduct?.pricingProduct?.vatRate ?? 0) > 0,
            )
            .map(
                (i) =>
                    `"${i.description}": the cost is before VAT. If VAT was charged, upload the invoice PDF instead, or add it to the cost.`,
            );
        notes.push(
            ...items
                .filter(
                    (i) =>
                        (qty.get(i.itemNo) ?? 0) > 0 &&
                        !i.salesProduct &&
                        printedMetal(i.description, '').assumed,
                )
                .map((i) => assumedGoldNote(i.description)),
        );
        const lines = items
            .filter((i) => (qty.get(i.itemNo) ?? 0) > 0)
            .map((i) => ({
                key: `${ref}#${i.itemNo}`,
                invoiceRef: ref,
                itemName: i.description,
                qty: qty.get(i.itemNo) ?? 0,
                metal:
                    i.salesProduct?.metal ??
                    printedMetal(i.description, '').metal,
                refinery: i.salesProduct?.refinery ?? null,
                serials: [...(serials.get(i.itemNo) ?? [])],
                weightLabel: i.salesProduct?.weightLabel ?? null,
                purityPermille: toNumber(i.salesProduct?.purityPermille),
                // sale rows carry the amount as a positive number; the absolute value guards a sign convention change
                cost: Math.abs(amount.get(i.itemNo) ?? 0),
            }));
        return { customer, lines, notes };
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

    /** Renders the approved recap, keeps a record of it (ids, invoice numbers, lots and spot, never the name) and audits it. */
    async generateRecap(
        actor: string,
        draft: RecapReady,
    ): Promise<GeneratedDocument> {
        // a recap is valued at one spot price; records stored before this still download
        if (new Set(draft.lots.map((l) => l.metal)).size > 1)
            throw new BadRequestException(
                'A recap holds one metal: make one for gold and one for silver.',
            );
        const customerName = await this.recapCustomerName(draft);
        const bytes = await renderRecap(draft, customerName);
        await this.prisma.$transaction(async (tx) => {
            const record = await tx.documentRecord.create({
                data: {
                    kind: 'RECAP',
                    customerId: draft.customerId,
                    invoiceRefs: draft.invoiceRefs,
                    draft,
                    createdBy: actor,
                },
            });
            await this.audit.record(
                actor,
                'documents.generate',
                `RECAP record ${record.id}, invoice ${draft.invoiceRefs.join(', ')}`,
                tx,
            );
        });
        return { bytes, filename: recapFilename(draft) };
    }

    /** A linked customer's name is read from their record; an imported document's typed name is in its draft. */
    private async recapCustomerName(draft: RecapReady): Promise<string> {
        if (draft.customerId === null) return (draft.customerName ?? '').trim();
        return this.customerNameById(draft.customerId);
    }

    private async customerNameById(id: number): Promise<string> {
        const customer = await this.prisma.customer.findUnique({
            where: { id },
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
        if (
            !record ||
            (record.kind !== 'CERTIFICATE' && record.kind !== 'RECAP')
        )
            throw new NotFoundException('Document not found');
        let out: GeneratedDocument;
        if (record.kind === 'RECAP') {
            const draft = RecapReadySchema.parse(record.draft);
            out = {
                bytes: await renderRecap(
                    draft,
                    await this.recapCustomerName(draft),
                ),
                filename: recapFilename(draft),
            };
        } else {
            const draft = CertificateReadySchema.parse(record.draft);
            const customerName = await this.customerNameFor(draft);
            out = {
                bytes: await renderCertificate(draft, customerName),
                filename: `verification-statement-${fileSafe(draft.invoiceRefs[0] ?? 'document')}.pdf`,
            };
        }
        await this.audit.record(
            actor,
            'documents.download',
            `${record.kind} record ${record.id}`,
        );
        return out;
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
