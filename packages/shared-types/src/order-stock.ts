import { heldKey, heldStock } from './held-stock';
import { LIVE_BRANCH_NAMES } from './live-stock';
import { matchLines, readProduct, type LineCandidate } from './sheet-apply';
import type { LiveKind } from './live-stock';

/** What live stock shows for one order's product. Read only: nothing is moved or set aside. */
export interface OrderStock {
  branch: string;
  counted: number;
  /** Pieces held for customers at that branch. Shown beside the count, never taken off it. */
  held: number;
  /** Other stock locations that have some, largest first. */
  elsewhere: { branch: string; counted: number }[];
}

export interface OrderStockLine {
  branchCode: string;
  metal: string;
  kind: LiveKind;
  family: string;
  variant: string;
  refinery: string;
  qty: number;
}

export interface OrderStockInput {
  order: { branchCode: string | null; metal: string; product: string };
  /** Branches whose stock has been loaded. A branch not listed is never reported as having none. */
  branches: { code: string; name: string }[];
  lines: OrderStockLine[];
  held: { locationCode: string | null; metal: string | null; product: string; quantity: number }[];
}

/**
 * Null when live stock cannot answer for sure: platinum and palladium (one mixed sheet), bonded or CombiBar products,
 * a name that cannot be read or fits more than one kind of line, a branch with no stock loaded, or no line for it.
 */
export function orderStock({ order, branches, lines, held }: OrderStockInput): OrderStock | null {
  const { metal, product: text, branchCode } = order;
  if ((metal !== 'GOLD' && metal !== 'SILVER') || /bonded|combi/i.test(text)) return null;
  const branch = branches.find((b) => b.code === branchCode);
  const product = readProduct(text);
  if (!branch || !product) return null;

  const at = (code: string) => {
    const here = lines.filter((l) => l.branchCode === code && l.metal === metal);
    const candidates: LineCandidate[] = here.map((l, i) => ({ lineId: i, kind: l.kind, family: l.family, variant: l.variant, refinery: l.refinery, qty: l.qty, lastManualOn: null }));
    let found = matchLines(product, candidates);
    if (/pamp/i.test(text)) found = found.filter((l) => /pamp/i.test(l.refinery));
    const first = found[0];
    if (!first || new Set(found.map(heldKey)).size !== 1) return null;
    return { key: heldKey(first), counted: found.reduce((s, l) => s + l.qty, 0), here };
  };

  const own = at(branch.code);
  if (!own) return null;
  const orders = held.filter((h) => h.locationCode === branch.code && (h.metal === metal || h.metal === null));
  return {
    branch: branch.name,
    counted: own.counted,
    held: heldStock(own.here, orders).lines.find((h) => heldKey(h) === own.key)?.quantity ?? 0,
    elsewhere: branches
      .filter((b) => b.code !== branch.code)
      .map((b) => ({ branch: b.name || LIVE_BRANCH_NAMES[b.code] || b.code, counted: at(b.code)?.counted ?? 0 }))
      .filter((b) => b.counted > 0)
      .sort((a, b) => b.counted - a.counted || a.branch.localeCompare(b.branch)),
  };
}

/** The suggestion in words, for a paid order nobody has allocated or ordered yet. */
export function orderStockAdvice(s: OrderStock, qty: number | null): string {
  const counted = `${s.counted > 0 ? s.counted : 'none'} counted in ${s.branch}`;
  const held = s.held > 0 ? `, ${s.held} held for customers` : '';
  if (qty === null) return `Stock: ${counted}${held}. Allocate it, or order the whole order`;
  if (s.counted >= qty) return `In stock: ${counted}${held}. Allocate it`;
  const elsewhere = s.elsewhere.length ? ` (${s.elsewhere.map((e) => `${e.counted} in ${e.branch}`).join(', ')})` : '';
  return `Not enough stock: ${counted}${held}, ${qty} needed. Order the whole order${elsewhere}`;
}
