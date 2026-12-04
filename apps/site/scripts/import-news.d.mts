export function decodeEntities(s: string): string;
export function cleanTitle(raw: string): string;
export function rewriteHref(href: string): string | null;
export function sanitiseBody(html: string, title: string): string;
export function makeExcerpt(bodyHtml: string, max?: number): string;
export function isMarketUpdate(slug: string): boolean;
