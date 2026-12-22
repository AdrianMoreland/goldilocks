import type { AiMode } from '@goldilocks/shared-types';

/**
 * Deterministic checks on the finished reply of a drafted Email or WhatsApp
 * message (F-51). They only describe a problem for the staff member: no check
 * changes the draft, and no model is involved. (Text that is plainly for staff
 * is moved out of the reply earlier, in draft-interpreter.ts.)
 *
 * Unrestored privacy tokens are reported by the correspondence mask (F-49),
 * and euro amounts by the amount check, so neither is repeated here.
 */

/** Template placeholders a model leaves behind. Arbitrary square brackets are legitimate text and are not matched. */
const PLACEHOLDER = new RegExp(
    [
        String.raw`\{\{[^{}\n]*\}\}`,
        String.raw`\[(?:price|prices|amount|total|details?|customer name|name|date|quantity|product|reference|order number)\]`,
        String.raw`\[(?:insert|tbc|tbd)\b[^\[\]\n]{0,60}\]`,
        String.raw`\[[^\[\]\n]{0,60}\bto follow\]`,
    ].join('|'),
    'i',
);

const MARKDOWN_BOLD = /\*\*[^*\n]+\*\*/;
/** One asterisk pair around a word or phrase; the opening one is not followed by a space, so "2 * 3 * 4" does not match. */
const MARKDOWN_ITALIC = /(?<![\w*])\*[^\s*][^*\n]*\*(?![\w*])/;
const MARKDOWN_HEADING = /^[ \t]*#{1,6}[ \t]+\S/m;
/** A line that starts with "* ". A "- " line is not flagged: it is how the replies list prices, and WhatsApp shows it as a bullet. */
const MARKDOWN_BULLET = /^[ \t]*\*[ \t]+\S/m;

/**
 * Text meant for the staff member that ended up in the customer message: a mention of the staff notes, of the
 * lookup, or of the draft itself. Plain "notes" is not matched, because it can be ordinary customer text.
 */
const STAFF_TEXT = new RegExp(
    [
        String.raw`\b(?:staff|internal) notes?\b`,
        String.raw`\b(?:your|the) notes? (?:say|says|said|state|states|mention|mentions|ask|asks)\b`,
        String.raw`\b(?:follow|follows|following|per|from|to) your notes?\b`,
        String.raw`\b(?:the|our) (?:price |product )?lookup\b`,
        String.raw`\b(?:whatsapp|email|reply|chat) draft\b`,
        String.raw`\bdraft (?:reply|below)\b`,
        // When a price was taken is for the staff member only (F-58).
        String.raw`\birish time\b`,
    ].join('|'),
    'i',
);

const SUBJECT_LINE = /^subject:/i;

export function hasLeftoverPlaceholder(message: string): boolean {
    return PLACEHOLDER.test(message);
}

export function hasMarkdown(message: string): boolean {
    return (
        MARKDOWN_BOLD.test(message) ||
        MARKDOWN_ITALIC.test(message) ||
        MARKDOWN_HEADING.test(message) ||
        MARKDOWN_BULLET.test(message)
    );
}

export function hasStaffText(message: string): boolean {
    return STAFF_TEXT.test(message);
}

export function hasSubjectLine(message: string): boolean {
    const first = message.split(/\r?\n/).find((line) => line.trim() !== '');
    return first !== undefined && SUBJECT_LINE.test(first.trim());
}

/**
 * Warnings for the message the staff member would send (after privacy
 * tokens are restored; the staff notes are not checked). An empty message
 * has nothing to check.
 */
export function checkDraftMessage(message: string, mode: AiMode): string[] {
    if (mode === 'procedures' || message.trim() === '') return [];

    const warnings: string[] = [];
    if (hasLeftoverPlaceholder(message)) {
        warnings.push(
            'The reply still contains a placeholder such as [price] or {{name}}. Fill it in or remove it before sending.',
        );
    }
    if (hasStaffText(message)) {
        warnings.push(
            'The reply may still contain a comment meant for you, such as a mention of your notes or the lookup. Remove it before sending.',
        );
    }
    if (mode === 'whatsapp' && hasMarkdown(message)) {
        warnings.push(
            'The reply uses Markdown formatting (asterisks or headings) that WhatsApp will show as plain symbols. Remove it before sending.',
        );
    }
    if (mode === 'whatsapp' && hasSubjectLine(message)) {
        warnings.push(
            'The WhatsApp reply starts with an email "Subject:" line. Remove it before sending.',
        );
    }
    if (mode === 'email' && !hasSubjectLine(message)) {
        warnings.push(
            'The email does not start with a "Subject:" line. Add one before sending.',
        );
    }
    return warnings;
}
