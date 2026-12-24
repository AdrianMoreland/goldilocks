import { describe, expect, it } from 'vitest';
import { canFindPLine } from './tradesheet-browse.schema';

describe('canFindPLine', () => {
  const sale = { lot: null, state: 'HEDGED' as const, lotKey: null };

  it('applies to a sale with no lot, including one naming a lot that is not imported', () => {
    expect(canFindPLine(sale)).toBe(true);
    expect(canFindPLine({ ...sale, state: 'INVOICED', lotKey: 'DUGP20261001' })).toBe(true);
  });

  it('does not apply to a sale carried to another row', () => {
    expect(canFindPLine({ ...sale, state: 'DEFERRED', carriedOver: true })).toBe(false);
    expect(canFindPLine({ ...sale, state: 'DEFERRED', carriedOver: false })).toBe(true);
  });

  it('does not apply to a linked sale, a quote or a sale filled by a supplier order', () => {
    expect(canFindPLine({ ...sale, lot: { id: 1, reference: 'DU-GP20261001', qty: 1, left: 0 } })).toBe(false);
    expect(canFindPLine({ ...sale, state: 'QUOTE' })).toBe(false);
    expect(canFindPLine({ ...sale, state: 'INVOICED' })).toBe(false);
  });
});
