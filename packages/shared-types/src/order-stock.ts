import { LIVE_BRANCH_NAMES, type LiveKind } from './live-stock';
import { refineryInText } from './refineries';
import { readProduct } from './sheet-apply';

/** What live stock shows for one order's product. Read only: nothing is moved or set aside. */
export interface OrderStock {
  branch: string;
  counted: number;
  /** Pieces held for customers at that branch. Shown beside the count, never taken off it. */
  held: number;
  /** Pieces held at that branch that may or may not be these goods: said, so no held figure reads as the whole. */
  heldUnmatched: number;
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

type Product = NonNullable<ReturnType<typeof readProduct>>;

/** The variant without words that only repeat what is known. Proof, year, carat and design words stay. */
const plain = (variant: string) =>
  variant
    .toLowerCase()
    .replace(/\b(gold|silver|coins?)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** The refinery a product names. Fortuna and Rosa are PAMP designs, often written without the refinery. */
const namedRefinery = (text: string) => refineryInText(text) ?? (/\b(fortuna|rosa)\b/i.test(text) ? refineryInText('PAMP') : null);

const sameVariant = (product: Product, family: string, variant: string) =>
  product.kind === 'BAR'
    ? variant.toLowerCase() === product.variant.toLowerCase()
    : family.toLowerCase() === product.family.toLowerCase() && plain(variant) !== '' && plain(variant) === plain(product.variant);

/** Whether held pieces are the goods counted: yes, no, or nobody can tell from the text. */
function heldAs(product: Product, refinery: string | null, metal: string, item: { metal: string | null; product: string }): 'same' | 'other' | 'unknown' {
  if (item.metal && item.metal !== metal) return 'other';
  if (/combi|bonded/i.test(item.product)) return 'other';
  const held = readProduct(item.product);
  if (!held) return 'unknown';
  if (held.kind === 'BAR') {
    if (product.kind !== 'BAR' || !sameVariant(product, '', held.variant)) return 'other';
    if (!item.metal) return 'unknown';
    if (!refinery) return 'same';
    const theirs = namedRefinery(item.product);
    return theirs === null ? 'unknown' : theirs === refinery ? 'same' : 'other';
  }
  if (product.kind !== 'COIN' || held.family !== product.family) return 'other';
  if (held.weight && product.weight && held.weight !== product.weight) return 'other';
  if (/proof/i.test(held.variant) !== /proof/i.test(product.variant)) return 'other';
  return item.metal && sameVariant(product, held.family, held.variant) ? 'same' : 'unknown';
}

/**
 * Null when live stock cannot answer for sure: platinum and palladium (one mixed sheet), bonded or CombiBar products,
 * a name that cannot be read, a branch with no stock loaded, or no line for exactly these goods (a proof is not an
 * ordinary coin, one refinery's bar is not another's).
 */
export function orderStock({ order, branches, lines, held }: OrderStockInput): OrderStock | null {
  const { metal, product: text, branchCode } = order;
  if ((metal !== 'GOLD' && metal !== 'SILVER') || /bonded|combi/i.test(text)) return null;
  const branch = branches.find((b) => b.code === branchCode);
  const product = readProduct(text);
  if (!branch || !product) return null;
  const refinery = product.kind === 'BAR' ? namedRefinery(text) : null;

  const at = (code: string) => {
    let found = lines.filter((l) => l.branchCode === code && l.metal === metal && l.kind === product.kind && sameVariant(product, l.family, l.variant));
    if (refinery) {
      // Bars with no refinery recorded could be the one asked for, so the count would not be sure.
      if (found.some((l) => !l.refinery && l.qty > 0)) return null;
      found = found.filter((l) => refineryInText(l.refinery) === refinery);
    }
    return found.length ? found.reduce((s, l) => s + l.qty, 0) : null;
  };

  const counted = at(branch.code);
  if (counted === null) return null;
  let same = 0;
  let unknown = 0;
  for (const item of held) {
    if (item.locationCode !== branch.code) continue;
    const as = heldAs(product, refinery, metal, item);
    if (as === 'same') same += item.quantity;
    else if (as === 'unknown') unknown += item.quantity;
  }
  return {
    branch: branch.name,
    counted,
    held: same,
    heldUnmatched: unknown,
    elsewhere: branches
      .filter((b) => b.code !== branch.code)
      .map((b) => ({ branch: b.name || LIVE_BRANCH_NAMES[b.code] || b.code, counted: at(b.code) ?? 0 }))
      .filter((b) => b.counted > 0)
      .sort((a, b) => b.counted - a.counted || a.branch.localeCompare(b.branch)),
  };
}

/** The suggestion in words, for a paid order nobody has allocated or ordered yet. */
export function orderStockAdvice(s: OrderStock, qty: number | null): string {
  const counted = `${s.counted > 0 ? s.counted : 'none'} counted in ${s.branch}`;
  const matched = s.held > 0 ? `, ${s.held} held for customers` : '';
  const held = s.heldUnmatched > 0 ? `${matched}, ${s.heldUnmatched} ${s.held > 0 ? 'more held' : 'held for customers'} not matched to a product` : matched;
  if (qty === null) return `Stock: ${counted}${held}. Allocate it, or order the whole order`;
  if (s.counted >= qty) return `In stock: ${counted}${held}. Allocate it`;
  const elsewhere = s.elsewhere.length ? ` (${s.elsewhere.map((e) => `${e.counted} in ${e.branch}`).join(', ')})` : '';
  return `Not enough stock: ${counted}${held}, ${qty} needed. Order the whole order${elsewhere}`;
}
