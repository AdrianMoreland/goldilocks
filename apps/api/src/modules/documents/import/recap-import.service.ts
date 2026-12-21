import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import {
    buildRecapLots,
    type RecapImportResponse,
    type RecapSourceLine,
} from '@goldilocks/shared-types';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { AuditLogService } from '../../audit-log/audit-log.service';
import { detectMetal, printedPurityPermille } from './detect';
import type { ImportedDocument } from './import-reader';
import { knownProducts, productKey } from './known-products';
import { ImportRefused, PdfTextReader } from './pdf-text';
import { kindNotes, readDocument } from './read-document';
import { assumedNotes } from './spec-notes';

const money = (s: string): number | null => {
    const n = Number(s.replace(/,/g, ''));
    return s !== '' && Number.isFinite(n) ? n : null;
};

/**
 * Drafts a holdings recap from an uploaded invoice, sales order, quote or purchase document. The file is read in memory and dropped:
 * nothing about it is stored, and the audit entry carries the document number only. Cost is the printed line
 * amount (before VAT, as the document shows it); fine ounces come from the product's weight and purity and are
 * never guessed, so a line without them is offered unticked for staff to fill in.
 */
@Injectable()
export class RecapImportService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditLogService,
        private readonly reader: PdfTextReader,
    ) {}

    async importRecap(
        actor: string,
        bytes: Uint8Array,
    ): Promise<RecapImportResponse> {
        let doc: ImportedDocument;
        try {
            doc = await readDocument(this.reader, bytes);
        } catch (e) {
            if (e instanceof ImportRefused) {
                throw new UnprocessableEntityException(e.message);
            }
            throw e;
        }
        const ref = doc.documentNo.slice(0, 60);
        const known = await knownProducts(this.prisma);
        const notes: string[] = kindNotes(doc);
        const sources: RecapSourceLine[] = [];
        doc.lines.forEach((line, i) => {
            const text = [line.name, ...line.description].join(' ');
            const product = known.get(productKey(line.name));
            const metal = product?.metal ?? detectMetal(text);
            if (metal !== 'GOLD' && metal !== 'SILVER') {
                notes.push(
                    `"${line.name}" is not gold or silver, so it is left out.`,
                );
                return;
            }
            let purity = product?.purityPermille ?? null;
            const printed = printedPurityPermille(text);
            if (purity === null && printed !== null) {
                purity = printed;
                notes.push(
                    `"${line.name}": purity ${printed} is read from the printed text.`,
                );
            }
            const cost = money(line.amount);
            if (cost === null) {
                notes.push(
                    `"${line.name}": no amount could be read. Enter the cost.`,
                );
            }
            notes.push(
                ...assumedNotes({
                    itemName: line.name,
                    metal,
                    weightLabel: product?.weightLabel,
                    purityPermille: purity,
                }),
            );
            sources.push({
                key: `${ref}#${i + 1}`,
                invoiceRef: ref,
                itemName: line.name,
                qty: line.quantity,
                metal,
                weightLabel: product?.weightLabel ?? null,
                purityPermille: purity,
                cost,
                serials: line.serials,
            });
        });
        const lots = buildRecapLots(sources);
        for (const lot of lots) {
            if (lot.fineOz === null) {
                notes.push(
                    `"${lot.name}": the fine ounces could not be worked out (weight or purity is missing). Enter them to include it.`,
                );
            }
        }
        if (lots.length === 0) {
            throw new UnprocessableEntityException(
                'That document has no gold or silver items.',
            );
        }

        const matches = await this.prisma.customer.findMany({
            where: { name: { equals: doc.customerName, mode: 'insensitive' } },
            select: { id: true, name: true, currency: true },
            take: 2,
        });
        const linked = matches.length === 1 ? matches[0] : undefined;
        if (matches.length > 1) {
            notes.push(
                'More than one customer has that name, so none is linked. Check the name.',
            );
        } else if (!linked) {
            notes.push(
                'No customer in Goldilocks has that name. The recap uses the name as printed.',
            );
        }
        await this.audit.record(
            actor,
            'documents.generate',
            `RECAP import ${doc.kind} ${ref}`,
        );
        return {
            customerId: linked?.id ?? null,
            customerName: linked?.name ?? doc.customerName,
            currency: linked?.currency ?? 'EUR',
            lots,
            source: 'IMPORT',
            documentKind: doc.kind,
            documentNo: ref,
            customerLinked: linked !== undefined,
            notes,
        };
    }
}
