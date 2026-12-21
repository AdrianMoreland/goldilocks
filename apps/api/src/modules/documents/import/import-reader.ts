import { ImportRefused, type PageText, type TextBox } from './pdf-text';

export interface ImportedLine {
    name: string;
    /** Description lines under the name, without the serial block. */
    description: string[];
    quantity: number;
    unitPrice: string;
}

export interface ImportedDocument {
    kind: 'INVOICE' | 'SALES_ORDER';
    documentNo: string;
    /** The first line of the customer block, without a currency suffix such as "(EUR)". */
    customerName: string;
    lines: ImportedLine[];
}

const SAME_ROW = 2;
const SAME_COLUMN = 6;
const TITLE_WORDS = /^(SALES|ORDER|INVOICE|QUOTE|ESTIMATE|CREDIT|NOTE)$/i;
const TOTALS = /^(Items in Total|Sub Total|Total Without VAT|Total|VAT|Tax)\b/i;
const QUANTITY =
    /([\d,]+(?:\.\d+)?)\s*(?:[A-Za-z]+\s*)?x\s*[^\d\s]?\s*([\d,]+(?:\.\d+)?)/i;

const unrecognised = (what: string): ImportRefused =>
    new ImportRefused(
        `This PDF is not an invoice or sales order that can be read here (${what}).`,
    );

const sameRow = (a: TextBox, b: TextBox): boolean =>
    Math.abs(a.y - b.y) <= SAME_ROW;

/**
 * Reads an invoice or sales order from the accounting system: a numbered row per product under an
 * "ITEM & DESCRIPTION" heading, with the quantity and unit price on the line under the name. It reads
 * positions, not fonts, so both generators of those PDFs work. Anything else is refused.
 */
export function readImportedDocument(page: PageText): ImportedDocument {
    const items = page.items;
    const exact = (re: RegExp): TextBox | undefined =>
        items.find((t) => re.test(t.str));
    const hNumber = items.find((t) => t.str === '#');
    const hItem = exact(/^ITEM\s*&\s*DESCRIPTION$/i);
    const hAmount = exact(/^AMOUNT$/i);
    if (!hNumber || !hItem || !hAmount) {
        throw unrecognised('no "ITEM & DESCRIPTION" heading');
    }
    if (!sameRow(hNumber, hItem) || !sameRow(hAmount, hItem)) {
        throw unrecognised('the headings are not on one row');
    }
    const headingY = hItem.y;

    const label = exact(/^(Invoice|Order)#$/i);
    if (!label) throw unrecognised('no invoice or order number');
    const kind = /^order/i.test(label.str) ? 'SALES_ORDER' : 'INVOICE';
    const value = items
        .filter((t) => t !== label && sameRow(t, label) && t.x > label.x)
        .sort((a, b) => a.x - b.x)[0];
    if (!value) throw unrecognised('the document number is empty');

    const title = items.filter((t) => TITLE_WORDS.test(t.str));
    const titleBottom = title.length
        ? Math.min(...title.map((t) => t.y))
        : Infinity;
    const customer = items
        .filter(
            (t) =>
                t.x < page.width * 0.5 &&
                t.y > headingY + SAME_ROW &&
                t.y < titleBottom - SAME_ROW &&
                !TITLE_WORDS.test(t.str) &&
                t !== label,
        )
        .sort((a, b) => b.y - a.y)[0];
    if (!customer) throw unrecognised('no customer name');

    const below = items.filter((t) => t.y < headingY - SAME_ROW);
    const totalsY = Math.max(
        -Infinity,
        ...below.filter((t) => TOTALS.test(t.str)).map((t) => t.y),
    );
    const numbers = below
        .filter(
            (t) =>
                /^\d+$/.test(t.str) &&
                Math.abs(t.x - hNumber.x) <= SAME_COLUMN &&
                t.y > totalsY + SAME_ROW,
        )
        .sort((a, b) => b.y - a.y);
    if (numbers.length === 0) throw unrecognised('no product rows');

    const lines: ImportedLine[] = numbers.map((n, i) => {
        const end = numbers[i + 1]?.y ?? totalsY;
        const block = below.filter(
            (t) => t.y <= n.y + SAME_ROW && t.y > end + SAME_ROW,
        );
        const name = block
            .filter(
                (t) => sameRow(t, n) && Math.abs(t.x - hItem.x) <= SAME_COLUMN,
            )
            .sort((a, b) => a.x - b.x)[0];
        if (!name) throw unrecognised('a product row has no name');
        const rows = [...new Set(block.map((t) => Math.round(t.y)))].filter(
            (y) => Math.abs(y - n.y) > SAME_ROW,
        );
        const rowTexts = rows
            .sort((a, b) => b - a)
            .map((y) => {
                const cells = block.filter(
                    (t) => Math.abs(t.y - y) <= SAME_ROW,
                );
                return {
                    left: cells
                        .filter((t) => Math.abs(t.x - hItem.x) <= SAME_COLUMN)
                        .map((t) => t.str)
                        .join(' '),
                    right: cells
                        .filter((t) => t.x > hItem.x + page.width * 0.4)
                        .sort((a, b) => a.x - b.x)
                        .map((t) => t.str)
                        .join(' '),
                };
            });
        const q = rowTexts.map((r) => QUANTITY.exec(r.right)).find(Boolean);
        if (!q) throw unrecognised('a product row has no quantity and price');
        const description: string[] = [];
        for (const r of rowTexts) {
            if (/^Serial numbers?/i.test(r.left)) break;
            if (r.left !== '' && !/^_+$/.test(r.left)) description.push(r.left);
        }
        return {
            name: name.str,
            description,
            quantity: Number((q[1] ?? '0').replace(/,/g, '')),
            unitPrice: q[2] ?? '',
        };
    });

    return {
        kind,
        documentNo: value.str,
        customerName: customer.str.replace(/\s*\([A-Z]{3}\)\s*$/, '').trim(),
        lines,
    };
}
