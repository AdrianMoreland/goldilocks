// ============================================================================
// PUBLIC CATALOGUE HELPERS - pure functions behind GET /public/catalog.
// ============================================================================

export type PublicCategory = 'BAR' | 'COIN';
export type PublicAvailability = 'in-stock' | 'supplier-order' | 'unavailable';

/** The product's SKU as a URL slug: lowercased, runs of other characters become one '-', no leading or trailing '-'. */
export function publicSlug(sku: string): string {
  return sku
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** The stored category when it is BAR or COIN, otherwise COIN for a SKU ending in COIN, otherwise BAR. */
export function publicCategory(category: string | null | undefined, sku: string): PublicCategory {
  if (category === 'BAR' || category === 'COIN') return category;
  return sku.toUpperCase().endsWith('COIN') ? 'COIN' : 'BAR';
}

const MINT_RULES: ReadonlyArray<readonly [RegExp, string]> = [
  [/PAMP/i, 'PAMP'],
  [/CombiBar/i, 'Valcambi'],
  [/Britannia|Queen['’]s Beasts|Sovereign/i, 'The Royal Mint'],
  [/Maple/i, 'Royal Canadian Mint'],
  [/Krugerrand/i, 'Rand Refinery'],
  [/Philharmonic/i, 'Austrian Mint'],
  [/Kangaroo/i, 'Perth Mint'],
  [/Eagle/i, 'US Mint'],
  [/Tree of Life/i, 'Germania Mint'],
];

/** The mint that strikes the product, read from its name; null when the name does not say. */
export function publicMint(name: string): string | null {
  return MINT_RULES.find(([pattern]) => pattern.test(name))?.[1] ?? null;
}

/** In stock when any is held; otherwise it can be ordered from the supplier. */
export function publicAvailability(stock: number): PublicAvailability {
  return stock > 0 ? 'in-stock' : 'supplier-order';
}
