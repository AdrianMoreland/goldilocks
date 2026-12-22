import { documentKindOf, type DocumentKind } from '@goldilocks/shared-types';
import { toCents } from '../line-vat';
import { ImportRefused, type PageText, type TextBox } from './pdf-text';

export interface ImportedLine {
    name: string;
    /** Description lines under the name, without the serial block. */
    description: string[];
    quantity: number;
    unitPrice: string;
    /** The printed line amount, which can differ by a cent from quantity x unit price. Empty when not found. */
    amount: string;
    /** The line's own VAT, on documents that print it per line. */
    vat?: string;
    /** Serial numbers, from a "Serial numbers" block or from a printed line like "A1 | A2 | A3". */
    serials: string[];
}

export interface ImportedDocument {
    kind: DocumentKind;
    documentNo: string;
    /** The first line of the customer block, without a currency suffix such as "(EUR)". */
    customerName: string;
    lines: ImportedLine[];
    /** VAT printed only in the totals, to be shared over the lines. */
    vat?: { amount: string; ratePercent: number | null; total: string };
}

const SAME_ROW = 2;
const SAME_COLUMN = 6;
const TITLE_WORDS = /^(SALES|ORDER|INVOICE|QUOTE|ESTIMATE|CREDIT|NOTE)$/i;
const TOTALS = /^(Items in Total|Sub Total|Total Without VAT|Total|VAT|Tax)\b/i;
const QUANTITY =
    /([\d,]+(?:\.\d+)?)\s*(?:[A-Za-z]+\s*)?x\s*[^\d\s]?\s*([\d,]+(?:\.\d+)?)/i;

const SERIAL_TOKEN = /^(?=.*\d)[A-Za-z0-9][A-Za-z0-9\-/]{2,}$/;

/** Reads a description line that holds only serial numbers ("A200696 | A335755" or "164618"), else null. */
export function serialsOfLine(line: string): string[] | null {
    const tokens = line
        .split('|')
        .map((t) => t.trim())
        .filter((t) => t !== '');
    if (tokens.length === 0) return null;
    return tokens.every((t) => SERIAL_TOKEN.test(t)) ? tokens : null;
}

const unrecognised = (what: string): ImportRefused =>
    new ImportRefused(
        `This PDF is not an invoice or sales order that can be read here (${what}).`,
    );

const sameRow = (a: TextBox, b: TextBox): boolean =>
    Math.abs(a.y - b.y) <= SAME_ROW;

const NUMBER = /^[\d,]+(?:\.\d+)?$/;
/** Serials listed at the end of a description, after a vault's prefix: "... - AB E1001, E1002". */
const TRAILING_SERIALS =
    /(?:(?<![A-Za-z])([A-Z]{2,5})\s+)?((?:[A-Z]{0,3}\d{4,}\s*,\s*)+[A-Z]{0,3}\d{4,})$/;
/** A whole description line of serials under a refiner's short name: "RCM - B1001,B1002". */
const PREFIXED_SERIALS =
    /^([A-Z]{2,5})\s*[-:]\s*([A-Z]{0,3}\d{4,}(?:\s*,\s*[A-Z]{0,3}\d{4,})*)$/;

/** Quantity, rate and amount from their own columns, on the older invoice layout. */
function columnFigures(block: TextBox[], name: TextBox, left: number) {
    const [qty, rate, amount] = block
        .filter((t) => sameRow(t, name) && t.x > left && NUMBER.test(t.str))
        .sort((a, b) => a.x - b.x);
    if (!qty || !rate || !amount) return null;
    // a long rate wraps: its last digits sit under it, in the same column
    const rest = block
        .filter(
            (t) =>
                t.y < rate.y - SAME_ROW &&
                t.x >= rate.x - SAME_COLUMN &&
                t.x < amount.x - SAME_COLUMN &&
                /^\d+$/.test(t.str),
        )
        .sort((a, b) => b.y - a.y)
        .map((t) => t.str)
        .join('');
    return { qty: qty.str, rate: rate.str + rest, amount: amount.str };
}

const MONEY = /^[^\d\s]?\s?[\d,]+\.\d{2}$/;

/** The VAT rows and the total under the product table, when the VAT is not nothing. */
function vatTotals(
    items: TextBox[],
    amountLeft: number,
): ImportedDocument['vat'] {
    const amountOn = (label: TextBox): string | undefined =>
        items
            .filter(
                (t) =>
                    t !== label &&
                    sameRow(t, label) &&
                    t.x > label.x &&
                    t.x > amountLeft &&
                    MONEY.test(t.str),
            )
            .sort((a, b) => b.x - a.x)[0]?.str;
    let cents = 0;
    const rates: number[] = [];
    for (const label of items.filter((t) => /^(VAT|Tax)\b/i.test(t.str))) {
        const amount = toCents(amountOn(label) ?? '') ?? 0;
        if (amount === 0) continue;
        cents += amount;
        const rate = /([\d.]+)\s*%/.exec(label.str)?.[1];
        if (rate) rates.push(Number(rate));
    }
    if (cents === 0) return undefined;
    const total = items.find((t) => /^Total$/i.test(t.str));
    return {
        amount: (cents / 100).toFixed(2),
        ratePercent: rates[0] ?? null,
        total: (total && amountOn(total)) ?? '',
    };
}

/**
 * Reads an invoice, sales order or quote from the accounting system: a numbered row per product under an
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

    // the older layout has columns for quantity and rate, and prints the number in one piece with its label
    const columns = [/^Qty$/i, /^Rate$/i].every((re) =>
        items.some((t) => re.test(t.str) && sameRow(t, hItem)),
    );
    const joined = /^((?:Invoice|Order|Quote|Estimate)#)\s*(\S+)$/i;
    const label = exact(/^(Invoice|Order|Quote|Estimate)#$/i) ?? exact(joined);
    if (!label) throw unrecognised('no invoice or order number');
    const inLabel = joined.exec(label.str)?.[2];
    const value = inLabel
        ? { str: inLabel }
        : items
              .filter((t) => t !== label && sameRow(t, label) && t.x > label.x)
              .sort((a, b) => a.x - b.x)[0];
    if (!value) throw unrecognised('the document number is empty');

    const labelled = /^order/i.test(label.str)
        ? 'SALES_ORDER'
        : /^invoice/i.test(label.str)
          ? 'INVOICE'
          : 'QUOTE';
    const kind = documentKindOf(value.str) ?? labelled;

    const title = items.filter((t) => TITLE_WORDS.test(t.str));
    const titleBottom = title.length
        ? Math.min(...title.map((t) => t.y))
        : Infinity;
    // with the seller's block printed above the customer's, only "Bill To" says which is which
    const billTo = columns ? exact(/^Bill To$/i) : undefined;
    const customer = items
        .filter(
            (t) =>
                t.x < page.width * 0.5 &&
                t.y > headingY + SAME_ROW &&
                (billTo
                    ? t.y < billTo.y - SAME_ROW &&
                      Math.abs(t.x - billTo.x) <= SAME_COLUMN
                    : t.y < titleBottom - SAME_ROW) &&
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
        const printed = columns
            ? columnFigures(block, name, hItem.x + page.width * 0.4)
            : null;
        const q = printed
            ? ['', printed.qty, printed.rate]
            : rowTexts.map((r) => QUANTITY.exec(r.right)).find(Boolean);
        if (!q) throw unrecognised('a product row has no quantity and price');
        const description: string[] = [];
        const serials: string[] = [];
        let inBlock = false;
        for (const r of rowTexts) {
            const heading = /^Serial numbers?\s*:?\s*(.*)$/i.exec(r.left);
            if (heading) {
                // a corrected invoice lists them after the heading, on the same line
                serials.push(
                    ...(heading[1]?.split(',') ?? [])
                        .map((t) => t.trim())
                        .filter(Boolean),
                );
                inBlock = true;
                continue;
            }
            if (r.left === '' || /^_+$/.test(r.left)) continue;
            if (inBlock) {
                serials.push(r.left);
                continue;
            }
            const listed = serialsOfLine(r.left);
            if (listed) serials.push(...listed);
            else description.push(r.left);
        }
        const amount = block
            .filter(
                (t) =>
                    sameRow(t, n) &&
                    t.x > hItem.x + page.width * 0.4 &&
                    /^[€$£]?\s?[\d,]+(?:\.\d+)?$/.test(t.str),
            )
            .sort((a, b) => b.x - a.x)[0];
        const quantity = Number((q[1] ?? '0').replace(/,/g, ''));
        if (serials.length === 0) {
            for (const [at, row] of description.entries()) {
                const found = PREFIXED_SERIALS.exec(row);
                const list = found?.[2]?.split(',').map((t) => t.trim()) ?? [];
                // only a list with one serial per item is trusted
                if (!found || list.length !== quantity) continue;
                serials.push(...list.map((t) => `${found[1]}: ${t}`));
                description.splice(at, 1);
                break;
            }
        }
        if (columns && serials.length === 0) {
            const end = TRAILING_SERIALS.exec(description.join(' '));
            const list = end?.[2]?.split(',').map((t) => t.trim()) ?? [];
            // only a list with one serial per item is trusted
            if (list.length === quantity) {
                serials.push(
                    ...list.map((t) => (end?.[1] ? `${end[1]}: ${t}` : t)),
                );
            }
        }
        return {
            name: name.str,
            description,
            quantity,
            unitPrice: q[2] ?? '',
            amount: printed?.amount ?? amount?.str ?? '',
            serials,
        };
    });

    const totals = vatTotals(
        below.filter((t) => t.y <= totalsY + SAME_ROW),
        hItem.x + page.width * 0.4,
    );

    return {
        ...(totals ? { vat: totals } : {}),
        kind,
        documentNo: value.str,
        customerName: customer.str.replace(/\s*\([A-Z]{3}\)\s*$/, '').trim(),
        lines,
    };
}
