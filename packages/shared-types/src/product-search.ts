/**
 * The product search box: words in any order, "1 oz" the same as "1oz", "kilo" the same as "1kg", metal words,
 * plurals and the coin nicknames of COIN_DESIGNS. Pure, so every search field can share it.
 */
import { COIN_DESIGNS } from './product-match';
import { singularWord, tidyUnits } from './product-text';

export interface SearchableProduct {
  name: string;
  sku?: string | null;
  metalType?: string | null;
  /** "bar", "coin" or "bonded": lets "coins" find a coin whose name does not say so. */
  category?: string | null;
}

/** A whole weight such as "10g", "1oz" or "1/10oz". It must match exactly: "1oz" is not "1/10oz". */
const WEIGHT = /^\d+([./]\d+)?(oz|g|kg)$/;
/** A number still without its unit: "1" may be "1oz" or "1kg", never "10g" or "1/10oz". */
const NUMBER = /^\d+([./]\d+)?$/;

function words(text: string): string[] {
  const kilos = text
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/\bkilo(gram)?s?\b/g, 'kg');
  return tidyUnits(kilos)
    .replace(/(^|[^\d\s]\s+|^\s+)kg\b/g, '$11kg')
    .replace(/(?<![\d./])(\d+)000g\b/g, '$1kg')
    .split(/[^a-z0-9/.]+/)
    .map((w) => singularWord(w.replace(/^\.+|\.+$/g, '')))
    .filter(Boolean);
}

/** Every name the coin on this product goes by. */
function nicknames(own: Set<string>): string[] {
  return COIN_DESIGNS.filter(
    (d) => d.words.some((w) => own.has(singularWord(w))) || d.allWords?.every((w) => own.has(singularWord(w))),
  ).flatMap((d) => d.words.map(singularWord));
}

function wordMatches(term: string, word: string): boolean {
  if (!/\d/.test(term)) return word.includes(term);
  if (WEIGHT.test(term)) return word === term;
  if (NUMBER.test(term)) return word.startsWith(term) && !/^[\d./]/.test(word.slice(term.length));
  return word.startsWith(term);
}

function skuMatcher(query: string): (sku: string) => boolean {
  const raw = query.trim().toLowerCase();
  const escaped = raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // "10oz" must not be found inside the SKU of a 1/10oz coin.
  // Nor "1" inside "10g" when the query is only a number.
  const pattern = new RegExp(`${/^\d/.test(raw) ? '(?<![\\d./])' : ''}${escaped}${NUMBER.test(raw) ? '(?![\\d./])' : ''}`);
  return (sku) => pattern.test(sku.toLowerCase());
}

/** Builds the test for one query. A blank query matches everything. */
export function productSearch(query: string): (product: SearchableProduct) => boolean {
  if (!query.trim()) return () => true;
  const terms = words(query);
  const inSku = skuMatcher(query);
  return (product) => {
    if (product.sku && inSku(product.sku)) return true;
    if (terms.length === 0) return false;
    const own = words(`${product.name} ${product.metalType ?? ''} ${product.category ?? ''}`);
    const all = [...own, ...nicknames(new Set(own))];
    return terms.every((term) => all.some((word) => wordMatches(term, word)));
  };
}
