import { lineType } from '@goldilocks/shared-types';

/** What can be read off the text of an imported line, when the product is not in the product table. */

/** Gold or silver when the text names exactly one of them. Platinum, palladium and fees are not on the statement. */
export function detectMetal(text: string): 'GOLD' | 'SILVER' | null {
    const gold = /\bgold\b/i.test(text);
    const silver = /\bsilver\b/i.test(text);
    if (/\b(platinum|palladium)\b/i.test(text)) return null;
    if (gold === silver) return null;
    return gold ? 'GOLD' : 'SILVER';
}

/**
 * The metal of a printed line: what its name says, else its description. Invoices write "Silver" on silver but often
 * leave "Gold" out ("Half Sovereign", "50g CombiBar"), so a coin or bar that names no metal is gold, and `assumed`.
 */
export function printedMetal(
    name: string,
    description: string,
): { metal: 'GOLD' | 'SILVER' | null; assumed: boolean } {
    const text = `${name} ${description}`;
    const metal = detectMetal(name) ?? detectMetal(text);
    if (metal || /\b(gold|silver|platinum|palladium|copper)\b/i.test(text)) {
        return { metal, assumed: false };
    }
    return lineType(name) !== null
        ? { metal: 'GOLD', assumed: true }
        : { metal: null, assumed: false };
}

export const assumedGoldNote = (name: string): string =>
    `"${name}": no metal is printed, so it is taken as gold. Check it.`;

/**
 * The fineness printed on the line, in parts per thousand, or null. Reads "0.999/.9999 Purity" (the last
 * fraction wins, so that is 999.9), "999.9 purity" and "99.99%". A line with none is left for staff.
 */
export function printedPurityPermille(text: string): number | null {
    const fractions = [...text.matchAll(/(?<![\d.])0?\.(\d{3,4})(?!\d)/g)];
    const last = fractions.at(-1)?.[1];
    if (last) return last.length === 3 ? Number(last) : Number(last) / 10;
    const pm = /(?<!\d)(\d{3}(?:\.\d)?)\s*purity/i.exec(text);
    if (pm?.[1]) return Number(pm[1]);
    const pc = /(?<!\d)(\d{2}(?:\.\d{1,2})?)\s*%/.exec(text);
    if (pc?.[1]) {
        const v = Number(pc[1]) * 10;
        return v >= 900 && v <= 1000 ? Math.round(v * 10) / 10 : null;
    }
    return null;
}

const MINTS: [RegExp, string][] = [
    [/\bargor[\s-]*heraeus\b/i, 'Argor-Heraeus'],
    [/\bvalcambi\b/i, 'Valcambi'],
    [/\bpamp\b/i, 'PAMP'],
    [/\bheraeus\b/i, 'Heraeus'],
    [/\bmetalor\b/i, 'Metalor'],
    [/\bperth mint\b/i, 'Perth Mint'],
    [/\broyal canadian mint\b/i, 'Royal Canadian Mint'],
    [/\broyal mint\b/i, 'Royal Mint'],
    [/\baustrian mint\b|\bmünze österreich\b/i, 'Austrian Mint'],
    [/\bsouth african mint\b/i, 'South African Mint'],
    [/\bcommerzbank\b/i, 'Commerzbank'],
];

/** A refiner or mint named in the text, in the form the statement prints, or null. */
export function detectMint(text: string): string | null {
    for (const [re, name] of MINTS) if (re.test(text)) return name;
    return null;
}
