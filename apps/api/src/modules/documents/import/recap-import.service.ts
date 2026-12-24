import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import {
    draftRecapLots,
    type RecapImportResponse,
    type RecapSourceLine,
} from '@goldilocks/shared-types';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { AuditLogService } from '../../audit-log/audit-log.service';
import { assumedGoldNote, printedMetal, printedPurityPermille } from './detect';
import {
    splitVat,
    toCents,
    VAT_INCLUDED_NOTE,
    type VatLine,
} from '../line-vat';
import type { ImportedDocument } from './import-reader';
import { findProduct, knownProducts } from './known-products';
import { ImportRefused, PdfTextReader } from './pdf-text';
import { kindNotes, readDocument } from './read-document';
import { assumedNotes } from './spec-notes';

/** Each line's VAT in cents, or a note saying why the costs are left before VAT. */
function vatOfLines(
    doc: ImportedDocument,
    known: Awaited<ReturnType<typeof knownProducts>>,
): { cents: number[]; note: string | null } {
    const own = doc.lines.map((l) => toCents(l.vat ?? '') ?? 0);
    if (!doc.vat) return { cents: own, note: null };
    const lines = doc.lines.map((l) => {
        const metal =
            findProduct(known, l.name)?.metal ??
            printedMetal(l.name, l.description.join(' ')).metal;
        return {
            net: toCents(l.amount),
            kind:
                metal === 'GOLD'
                    ? ('gold' as const)
                    : metal === 'SILVER'
                      ? ('silver' as const)
                      : ('other' as const),
        };
    });
    const split = lines.every((l): l is VatLine => l.net !== null)
        ? splitVat(
              lines,
              toCents(doc.vat.amount) ?? 0,
              toCents(doc.vat.total),
              doc.vat.ratePercent ?? 23,
          )
        : null;
    if (split === 'included') return { cents: own, note: null };
    if (split) return { cents: split, note: null };
    return {
        cents: own,
        note: `VAT of ${doc.vat.amount} could not be shared between the lines, so the costs are before VAT. Add it to the right lines.`,
    };
}

/**
 * Drafts a holdings recap from an uploaded invoice, sales order, quote or purchase document. The file is read in memory and dropped:
 * nothing about it is stored, and the audit entry carries the document number only. Cost is the line amount with
 * its VAT; fine ounces come from the product's weight and purity and are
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
        const vat = vatOfLines(doc, known);
        if (vat.note) notes.push(vat.note);
        doc.lines.forEach((line, i) => {
            const text = [line.name, ...line.description].join(' ');
            const product = findProduct(known, line.name);
            const printedAs = printedMetal(
                line.name,
                line.description.join(' '),
            );
            const metal = product?.metal ?? printedAs.metal;
            if (!product && printedAs.assumed) {
                notes.push(assumedGoldNote(line.name));
            }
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
            const net = toCents(line.amount);
            const tax = vat.cents[i] ?? 0;
            const cost = net === null ? null : (net + tax) / 100;
            if (tax > 0 && !notes.includes(VAT_INCLUDED_NOTE)) {
                notes.push(VAT_INCLUDED_NOTE);
            }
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
                itemName: product?.name ?? line.name,
                printedName: line.name,
                description: line.description.join('\n'),
                qty: line.quantity,
                metal,
                weightLabel: product?.weightLabel ?? null,
                purityPermille: purity,
                cost,
                serials: line.serials,
                refinery: product?.refinery ?? null,
            });
        });
        const { lots, notes: lotNotes } = draftRecapLots(sources);
        notes.push(...lotNotes);
        for (const lot of lots) {
            if (lot.fineOz === null) {
                notes.push(
                    `${[lot.refinery, lot.name].filter(Boolean).join(' ')}: the fine ounces could not be worked out (weight or purity is missing). Enter them to include it.`,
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
            currency: 'EUR',
            lots,
            source: 'IMPORT',
            documentKind: doc.kind,
            documentNo: ref,
            customerLinked: linked !== undefined,
            notes,
        };
    }
}
