import type { AiMode } from '@goldilocks/shared-types';

/**
 * Deterministic checks on the finished reply of a drafted Email or WhatsApp
 * message (F-51). They only describe a problem for the staff member: the
 * draft itself is never changed, and no model is involved.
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
/** A line that starts with "- " or "* " is a Markdown bullet; a hyphen inside a sentence is not. */
const MARKDOWN_BULLET = /^[ \t]*[-*][ \t]+\S/m;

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
    if (mode === 'whatsapp' && hasMarkdown(message)) {
        warnings.push(
            'The reply uses Markdown formatting (asterisks, headings or "-" bullets) that WhatsApp will show as plain symbols. Remove it before sending.',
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
