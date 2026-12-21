import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import {
    buildCertificateDraft,
    type CertificateImportResponse,
    type CertificateSourceLine,
} from '@goldilocks/shared-types';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { AuditLogService } from '../../audit-log/audit-log.service';
import { detectMetal, detectMint, printedPurityPermille } from './detect';
import { readImportedDocument, type ImportedDocument } from './import-reader';
import { ImportRefused, PdfTextReader } from './pdf-text';

interface KnownProduct {
    metal: string;
    refinery: string | null;
    weightLabel: string | null;
    purityPermille: number | null;
}

const key = (s: string): string => s.trim().replace(/\s+/g, ' ').toLowerCase();
const toNumber = (
    d: { toString(): string } | null | undefined,
): number | null =>
    d === null || d === undefined ? null : Number(d.toString());

/**
 * Drafts a verification statement from an uploaded invoice or sales order. The file is read in memory and
 * dropped: nothing about it is stored, and the audit entry carries the document number only. Products are
 * matched to the product table; a line that is not there is read from its printed text, and every such
 * guess is listed in the notes for staff to check.
 */
@Injectable()
export class CertificateImportService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditLogService,
        private readonly reader: PdfTextReader,
    ) {}

    async importCertificate(
        actor: string,
        bytes: Uint8Array,
        today: Date,
    ): Promise<CertificateImportResponse> {
        let doc: ImportedDocument;
        try {
            doc = readImportedDocument(await this.reader.read(bytes));
        } catch (e) {
            if (e instanceof ImportRefused) {
                throw new UnprocessableEntityException(e.message);
            }
            throw e;
        }
        const known = await this.knownProducts();
        const notes: string[] = [];
        const lines: CertificateSourceLine[] = [];
        for (const line of doc.lines) {
            const text = [line.name, ...line.description].join(' ');
            const product = known.get(key(line.name));
            const metal = product?.metal ?? detectMetal(text);
            if (metal !== 'GOLD' && metal !== 'SILVER') {
                notes.push(
                    `"${line.name}" is not gold or silver, so it is left out.`,
                );
                continue;
            }
            const printed = printedPurityPermille(text);
            let purity = product?.purityPermille ?? null;
            if (purity === null && printed !== null) {
                purity = printed;
                notes.push(
                    `"${line.name}": purity ${printed} is read from the printed text.`,
                );
            }
            if (!product) {
                notes.push(
                    `"${line.name}" is not in the product table: its metal and refiner are read from the printed text.`,
                );
            }
            lines.push({
                itemName: line.name,
                qty: line.quantity,
                metal,
                refinery: product?.refinery ?? detectMint(text),
                weightLabel: product?.weightLabel ?? line.description.join(' '),
                purityPermille: purity,
            });
        }

        const matches = await this.prisma.customer.findMany({
            where: { name: { equals: doc.customerName, mode: 'insensitive' } },
            select: { id: true, name: true },
            take: 2,
        });
        const linked = matches.length === 1 ? matches[0] : undefined;
        if (matches.length > 1) {
            notes.push(
                'More than one customer has that name, so none is linked. Check the name.',
            );
        } else if (!linked) {
            notes.push(
                'No customer in Goldilocks has that name. The statement uses the name as printed.',
            );
        }

        const draft = buildCertificateDraft({
            customerId: linked?.id ?? null,
            customerName: linked ? undefined : doc.customerName,
            invoiceRefs: [doc.documentNo.slice(0, 60)],
            verificationDate: today.toISOString().slice(0, 10),
            lines,
        });
        if (draft.products.length === 0) {
            throw new UnprocessableEntityException(
                'That document has no gold or silver items.',
            );
        }
        await this.audit.record(
            actor,
            'documents.generate',
            `CERTIFICATE import ${doc.kind} ${doc.documentNo.slice(0, 60)}`,
        );
        return {
            draft,
            customerName: linked?.name ?? doc.customerName,
            source: 'IMPORT',
            documentKind: doc.kind,
            documentNo: doc.documentNo,
            customerLinked: linked !== undefined,
            notes,
        };
    }

    /** The product table by name and by confirmed alias, in the form names are compared in. */
    private async knownProducts(): Promise<Map<string, KnownProduct>> {
        const [products, aliases] = await Promise.all([
            this.prisma.salesProduct.findMany({
                select: {
                    name: true,
                    metal: true,
                    refinery: true,
                    weightLabel: true,
                    purityPermille: true,
                },
            }),
            this.prisma.productAlias.findMany({
                where: { salesProductId: { not: null }, noProduct: false },
                select: {
                    alias: true,
                    salesProduct: {
                        select: {
                            metal: true,
                            refinery: true,
                            weightLabel: true,
                            purityPermille: true,
                        },
                    },
                },
            }),
        ]);
        const map = new Map<string, KnownProduct>();
        const add = (
            name: string,
            p: {
                metal: string;
                refinery: string | null;
                weightLabel: string | null;
                purityPermille: { toString(): string } | null;
            },
        ): void => {
            map.set(key(name), {
                metal: p.metal,
                refinery: p.refinery,
                weightLabel: p.weightLabel,
                purityPermille: toNumber(p.purityPermille),
            });
        };
        for (const a of aliases)
            if (a.salesProduct) add(a.alias, a.salesProduct);
        for (const p of products) add(p.name, p);
        return map;
    }
}
