import { escapeHtml, renderHtmlTable } from '@/app/dashboard/utils/html-table';

export type DraftChannel = 'email' | 'whatsapp';

/** "- 1oz Gold Bar: €3,532 each incl. VAT, 3.5% premium (€7,064 for 2)": everything after the price is optional. */
const PRICE_LINE = /^\s*[-•]\s+(.+?):\s*(€\s?\d[\d.,]*\d|€\s?\d)(\s+each)?(\s+incl(?:\.|uding)? VAT)?(?:,\s*(\d[\d.,]*\s?%)\s+premium)?(?:\s*\((€\s?\d[\d.,]*)\s+for\s+(\d+)\))?\.?\s*$/i;

interface PriceRow {
    name: string;
    price: string;
    premium: string;
    total: string;
    quantity: string;
}

function priceRow(line: string): PriceRow | null {
    const match = PRICE_LINE.exec(line);
    if (!match) return null;
    const [, name, price, , vat, premium = '', total = '', quantity = ''] = match;
    return { name, price: vat ? `${price} incl. VAT` : price, premium, total, quantity };
}

/** The columns only appear when a line fills them, so a single price is not a table full of gaps. */
function priceTable(rows: PriceRow[]): string {
    const showQuantity = rows.some((row) => row.quantity !== '');
    const showPremium = rows.some((row) => row.premium !== '');
    const headers = ['Item', ...(showQuantity ? ['Qty', 'Price (each)', 'Total'] : ['Price']), ...(showPremium ? ['Premium'] : [])];
    const cells = rows.map((row) => [row.name, ...(showQuantity ? [row.quantity || '1', row.price, row.total || row.price] : [row.price]), ...(showPremium ? [row.premium] : [])]);
    return renderHtmlTable(headers, cells, (i) => i > 0 && !(showQuantity && i === 1));
}

/** The email as HTML: the same words in the same order, with each run of price lines as the dashboard's price table. */
export function draftEmailHtml(message: string): string {
    const blocks: string[] = [];
    let text: string[] = [];
    let rows: PriceRow[] = [];

    const endText = () => {
        if (text.length > 0) blocks.push(`<p style="margin:0 0 12px;">${text.map(escapeHtml).join('<br>')}</p>`);
        text = [];
    };
    const endRows = () => {
        if (rows.length > 0) blocks.push(priceTable(rows));
        rows = [];
    };

    for (const line of message.split(/\r?\n/)) {
        const row = priceRow(line);
        if (row) {
            endText();
            rows.push(row);
        } else if (line.trim() === '') {
            // A blank line between two price lines does not split the table.
            endText();
        } else {
            endRows();
            text.push(line);
        }
    }
    endText();
    endRows();
    return `<div style="font-family:sans-serif;font-size:14px;">${blocks.join('\n')}</div>`;
}

/** Copies the reply. An email also carries its HTML, so the prices paste as a table; the plain text is always exactly what is on screen. */
export async function copyDraft(message: string, channel: DraftChannel): Promise<void> {
    if (channel === 'email' && typeof ClipboardItem !== 'undefined') {
        await navigator.clipboard.write([
            new ClipboardItem({
                'text/plain': new Blob([message], { type: 'text/plain' }),
                'text/html': new Blob([draftEmailHtml(message)], { type: 'text/html' }),
            }),
        ]);
        return;
    }
    await navigator.clipboard.writeText(message);
}
