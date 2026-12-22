import type { AskResponse } from '@goldilocks/shared-types';

/** One pill under a drafted reply: a short label, and the full text shown when it is opened. */
export interface StaffPill {
    kind: 'warning' | 'spot' | 'note';
    label: string;
    /** Markdown for a note; plain text for a warning or the spot note. */
    text: string;
    /** Something to act on before sending. It is amber and comes first, so it is noticed while closed. */
    needsCheck: boolean;
}

const BULLET = /^ ?(?:[-*•]|\d+[.)])[ \t]+/;

/** The notes as separate lines: one per top-level bullet or paragraph. Indented lines stay with the bullet above. */
export function splitNotes(markdown: string): string[] {
    const items: string[] = [];
    let open = false;
    for (const line of markdown.split(/\r?\n/)) {
        if (!line.trim()) {
            open = false;
        } else if (BULLET.test(line)) {
            items.push(line.replace(BULLET, ''));
            open = true;
        } else if (items.length > 0 && (open || /^(?: {2,}|\t)/.test(line))) {
            items[items.length - 1] += `\n${line}`;
        } else {
            items.push(line);
            open = true;
        }
    }
    return items.map((item) => item.trim());
}

/** Markdown and procedure links read as plain words on a pill. */
function plain(markdown: string): string {
    return markdown
        .replace(/\[\[[^\]]*\]\]/g, '')
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/[*`#]/g, '')
        .replace(/\s+/g, ' ')
        .replace(/ ([.,;:!?])/g, '$1')
        .trim();
}

/** A line that leans on a procedure link is cut before it ("Payment and ID follow [[...]] and ..."), if enough is left. */
function beforeLink(text: string): string {
    const start = plain(text.split('[[')[0]);
    return start.length >= 12 ? start : text;
}

/** "Prices used: ..." is labelled "Prices used"; any other line is its own label, cut to fit by the pill. */
export function pillLabel(text: string): string {
    const words = plain(text);
    return /^([^:.,€]{3,32}):\s/.exec(words)?.[1] ?? plain(beforeLink(text));
}

/**
 * Notes the model writes when something disagrees or is missing: text taken out of the reply, a stock or notes
 * conflict, a product it could not find, a procedure nobody has confirmed. "Check the price" is on almost every
 * draft, so on its own it is not marked: if everything is amber, nothing is.
 */
const NEEDS_CHECK =
    /^taken out of the reply\b|\bconflict|\bcontradict|\bdisagree|\bmismatch|\bdiffers?\b|\b(?:system|lookup|tool)\b[^.\n]{0,40}\b(?:in|out of) stock\b|\bnot (?:yet )?confirmed\b|\bunconfirmed\b|(?:\bnot?\b|n['’]t\b)[^.\n]{0,30}\bfound\b/i;

/** Everything the staff member should know about a draft and the customer should not, most urgent first. */
export function staffPills({ warnings, spotNote, notes }: Pick<AskResponse, 'warnings' | 'spotNote' | 'notes'>): StaffPill[] {
    const pills: StaffPill[] = warnings.map((text) => ({ kind: 'warning', label: pillLabel(text), text, needsCheck: true }));
    if (spotNote) {
        pills.push({ kind: 'spot', label: spotNote.message, text: spotNote.message, needsCheck: spotNote.tone !== 'healthy' });
    }
    for (const text of notes ? splitNotes(notes) : []) {
        pills.push({ kind: 'note', label: pillLabel(text), text, needsCheck: NEEDS_CHECK.test(plain(text)) });
    }
    return [...pills.filter((pill) => pill.needsCheck), ...pills.filter((pill) => !pill.needsCheck)];
}

/** How many pills ask for a check before sending, for the line beside Copy. */
export function checksToMake(response: Pick<AskResponse, 'warnings' | 'spotNote' | 'notes'>, sourcesNeedCheck: boolean): number {
    return staffPills(response).filter((pill) => pill.needsCheck).length + (sourcesNeedCheck ? 1 : 0);
}
