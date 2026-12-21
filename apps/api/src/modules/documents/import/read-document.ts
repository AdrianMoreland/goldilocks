import { documentKindOf } from '@goldilocks/shared-types';
import { CorrectionRefused, openPdf } from '../correction/pdf-doc';
import {
    isPurchaseOrder,
    readPurchaseOrder,
} from '../correction/purchase-order-reader';
import { readImportedDocument, type ImportedDocument } from './import-reader';
import { ImportRefused, type PdfTextReader } from './pdf-text';

/** Purchase orders and purchase invoices have their own layout, read the same way the correction tool reads it. */
const PURCHASE_HEADER = /^Purchase (?:Order|Invoice)#/;

async function readPurchase(bytes: Uint8Array): Promise<ImportedDocument> {
    try {
        const pdf = await openPdf(bytes);
        if (!isPurchaseOrder(pdf)) {
            throw new ImportRefused('This purchase document cannot be read.');
        }
        const { model } = readPurchaseOrder(pdf);
        return {
            kind: documentKindOf(model.invoiceNo) ?? 'PURCHASE_ORDER',
            documentNo: model.invoiceNo,
            customerName: model.customerBlock.split('\n')[0] ?? '',
            lines: model.lines.map((l) => ({
                name: l.productName,
                description: [],
                quantity: Number(l.quantity.replace(/,/g, '')),
                unitPrice: l.unitPrice,
                amount: l.lineTotal,
                serials: [],
            })),
        };
    } catch (e) {
        if (e instanceof CorrectionRefused) {
            throw new ImportRefused(e.message.replace('corrected', 'read'));
        }
        throw e;
    }
}

/** Reads any of the accounting system's documents from an uploaded PDF into one shape. */
export async function readDocument(
    reader: PdfTextReader,
    bytes: Uint8Array,
): Promise<ImportedDocument> {
    const page = await reader.read(bytes);
    return page.items.some((i) => PURCHASE_HEADER.test(i.str))
        ? readPurchase(bytes)
        : readImportedDocument(page);
}

/** What staff should know about a document that is not a sale to this customer. */
export function kindNotes(doc: ImportedDocument): string[] {
    if (doc.kind === 'QUOTE') {
        return [
            'This is a quote, not a sale: the customer does not hold these items yet.',
        ];
    }
    if (doc.kind === 'PURCHASE_ORDER' || doc.kind === 'PURCHASE_INVOICE') {
        return ['This is a purchase document: the name on it is the seller.'];
    }
    return [];
}
