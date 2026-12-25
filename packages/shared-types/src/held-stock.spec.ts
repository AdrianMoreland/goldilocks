import { describe, expect, it } from 'vitest';
import { HELD_ORDER_STATUSES, heldStock } from './held-stock';

const lines = [
  { kind: 'BAR' as const, family: 'Bar', variant: '100g' },
  { kind: 'BAR' as const, family: 'Bar', variant: '100g' },
  { kind: 'COIN' as const, family: 'Maple', variant: '1oz' },
];
const order = (product: string, quantity = 1, metal: string | null = 'GOLD') => ({ product, quantity, metal });

describe('heldStock', () => {
  it('holds only what is in the branch and not collected', () => {
    expect([...HELD_ORDER_STATUSES]).toEqual(['DELIVERED', 'BAGGED', 'ALLOCATED']);
  });

  it('adds up bars by weight across refineries and coins by family and variant', () => {
    const r = heldStock(lines, [order('100g Gold Bar', 2), order('100g bar'), order('1oz Maple', 4)]);
    expect(r).toEqual({
      lines: [
        { kind: 'BAR', family: '', variant: '100g', quantity: 3 },
        { kind: 'COIN', family: 'Maple', variant: '1oz', quantity: 4 },
      ],
      unmatched: 0,
    });
  });

  it('counts what it cannot place instead of guessing', () => {
    const r = heldStock(lines, [order('1oz Maple', 2, null), order('mystery item', 3), order('1kg Gold Bar', 5), order('50x1g CombiBar', 1)]);
    expect(r).toEqual({ lines: [], unmatched: 11 });
  });
});
