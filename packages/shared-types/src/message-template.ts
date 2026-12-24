/** Placeholders a stored message template may use, written {{likeThis}}. */
export const MESSAGE_PLACEHOLDERS = ['customerName', 'items', 'validity', 'signature'] as const;
export type MessagePlaceholder = (typeof MESSAGE_PLACEHOLDERS)[number];
export type MessageValues = Record<MessagePlaceholder, string>;

const TOKEN = /\{\{\s*(\w+)\s*\}\}/g;
const isKnown = (key: string): key is MessagePlaceholder => (MESSAGE_PLACEHOLDERS as readonly string[]).includes(key);

/**
 * Fills a template, one renderer for every format. The result is plain text: a format that builds HTML must escape
 * it. Unknown placeholders stay as written so a typo is visible, and a filled value is never expanded again.
 */
export function renderMessageTemplate(template: string, values: MessageValues): string {
  return template.replace(TOKEN, (whole, key: string) => (isKnown(key) ? values[key] : whole));
}

/** The {{...}} names in a template that the renderer does not know, each once. */
export function unknownPlaceholders(template: string): string[] {
  return [...new Set([...template.matchAll(TOKEN)].map((m) => m[1]!).filter((key) => !isKnown(key)))];
}
