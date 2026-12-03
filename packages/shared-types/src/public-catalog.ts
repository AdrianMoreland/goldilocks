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

export const PUBLIC_BRANCH_CODES = ['DU', 'BL', 'CO'] as const;
export type PublicBranchCode = (typeof PUBLIC_BRANCH_CODES)[number];

/**
 * The public branch codes holding stock, in the fixed public order, from a product's per-branch stock levels. Counts
 * never leave this function; branches that are not public (Barcelona, the safe) are dropped.
 */
export function publicBranches(levels: readonly { code: string; qty: number }[] | undefined): PublicBranchCode[] {
  if (!levels) return [];
  return PUBLIC_BRANCH_CODES.filter((code) => levels.some((l) => l.code === code && l.qty > 0));
}

/**
 * At most `max` points from a series, evenly spaced, always keeping the first and the last. Prices are rounded to the
 * cent. Fewer than two points give an empty series (a single point draws no line).
 */
export function downsampleSeries(values: readonly number[], max = 25): number[] {
  if (values.length < 2) return [];
  const round = (n: number) => Math.round(n * 100) / 100;
  if (values.length <= max) return values.map(round);
  const out: number[] = [];
  for (let i = 0; i < max; i++) out.push(round(values[Math.round((i * (values.length - 1)) / (max - 1))]!));
  return out;
}
