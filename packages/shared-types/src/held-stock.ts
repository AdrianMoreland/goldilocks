import { isPhysicallyHere, CUSTOMER_ORDER_STATUSES } from './customer-orders';
import { matchLines, readProduct, type LineCandidate } from './sheet-apply';
import type { LiveKind } from './live-stock';

/** Order states whose goods are in the branch, waiting for the customer. The same states as the customer-safe count. */
export const HELD_ORDER_STATUSES = CUSTOMER_ORDER_STATUSES.filter(isPhysicallyHere);

export interface HeldQuantity {
  kind: 'COIN' | 'BAR';
  /** Empty for bars: a bar weight is counted across its refineries. */
  family: string;
  variant: string;
  quantity: number;
}

export interface HeldStock {
  lines: HeldQuantity[];
  /** Pieces held for customers whose product could not be tied to one line. Shown, never guessed. */
  unmatched: number;
}

/** One key per thing that can be held: a bar weight, or a coin family and variant. */
export const heldKey = (l: { kind: LiveKind; family: string; variant: string }): string =>
  l.kind === 'BAR' ? `BAR|${l.variant}` : `COIN|${l.family}|${l.variant}`;

/**
 * Pieces held for customers against one branch's lines of one metal. `orders` are that branch's held order items of the
 * metal or with no metal recorded; the latter cannot be placed (a Maple is gold or silver) and count as unmatched.
 */
export function heldStock(
  lines: { kind: LiveKind; family: string; variant: string }[],
  orders: { metal: string | null; product: string; quantity: number }[],
): HeldStock {
  const candidates: LineCandidate[] = lines.map((l, i) => ({
    lineId: i,
    kind: l.kind,
    family: l.family,
    variant: l.variant,
    refinery: '',
    qty: 0,
    lastManualOn: null,
  }));
  const held = new Map<string, HeldQuantity>();
  let unmatched = 0;
  for (const order of orders) {
    const product = order.metal && !/combi/i.test(order.product) ? readProduct(order.product) : null;
    const found = product ? matchLines(product, candidates) : [];
    const keys = new Set(found.map(heldKey));
    const first = found[0];
    if (!first || keys.size !== 1) {
      unmatched += order.quantity;
      continue;
    }
    const key = heldKey(first);
    const cur = held.get(key);
    if (cur) cur.quantity += order.quantity;
    else held.set(key, { kind: first.kind as 'COIN' | 'BAR', family: first.kind === 'BAR' ? '' : first.family, variant: first.variant, quantity: order.quantity });
  }
  return { lines: [...held.values()], unmatched };
}
