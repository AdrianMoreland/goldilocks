/** VAT arithmetic for the holdings recap, in whole cents. */

/** Printed money ("€1,234.56") as cents, or null when there is no figure. */
export function toCents(printed: string): number | null {
    const text = printed.replace(/[^\d.]/g, '');
    const n = Number(text);
    return text !== '' && Number.isFinite(n) ? Math.round(n * 100) : null;
}

export interface VatLine {
    /** The line amount before VAT, in cents. */
    net: number;
    kind: 'gold' | 'silver' | 'other';
}

/** The note staff see when a cost has had VAT added. */
export const VAT_INCLUDED_NOTE = 'Costs include VAT.';

/**
 * Shares a document's VAT total over its lines, for documents that print VAT only in the totals.
 * Investment gold carries no VAT, so the sets tried are everything but gold, then silver, then all
 * lines: the first one whose VAT at `ratePercent` matches the printed figure takes it. 'included'
 * means the line amounts already make up the total; null means no set matches, so nothing is guessed.
 */
export function splitVat(
    lines: VatLine[],
    vat: number,
    total: number | null,
    ratePercent: number,
): number[] | 'included' | null {
    if (vat <= 0) return lines.map(() => 0);
    const sum = lines.reduce((a, l) => a + l.net, 0);
    if (total !== null && Math.abs(total - sum) <= 1) return 'included';
    for (const takes of [
        (l: VatLine) => l.kind !== 'gold',
        (l: VatLine) => l.kind === 'silver',
        () => true,
    ]) {
        const base = lines.reduce((a, l) => a + (takes(l) ? l.net : 0), 0);
        // the accounting system may round each line, so allow a cent per line
        if (
            base > 0 &&
            Math.abs(Math.round((base * ratePercent) / 100) - vat) <=
                lines.length
        ) {
            const out = lines.map((l) =>
                takes(l) ? Math.floor((vat * l.net) / base) : 0,
            );
            let left = vat - out.reduce((a, b) => a + b, 0);
            for (let i = 0; left > 0; i = (i + 1) % lines.length) {
                const l = lines[i];
                if (l && takes(l) && l.net > 0) {
                    out[i] = (out[i] ?? 0) + 1;
                    left -= 1;
                }
            }
            return out;
        }
    }
    return null;
}
