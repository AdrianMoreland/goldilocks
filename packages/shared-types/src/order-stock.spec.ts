import { describe, expect, it } from 'vitest';
import { orderStock, orderStockAdvice, type OrderStockInput, type OrderStockLine } from './order-stock';
import { nextAction } from './orders';

const coin = (over: Partial<OrderStockLine> = {}): OrderStockLine => ({ branchCode: 'DU', metal: 'GOLD', kind: 'COIN', family: 'Krugerrand', variant: '1oz', refinery: '', qty: 10, ...over });
const bar = (refinery: string, qty: number) => coin({ kind: 'BAR', family: 'Bar', variant: '100g', refinery, qty });
const input = (over: Partial<OrderStockInput> = {}, product = '1oz Krugerrand'): OrderStockInput => ({
  order: { branchCode: 'DU', metal: 'GOLD', product },
  branches: [{ code: 'DU', name: 'Dublin' }, { code: 'CO', name: 'Cork' }],
  lines: [coin()],
  held: [],
  ...over,
});

describe('orderStock', () => {
  it('shows held pieces beside the count and never takes them off', () => {
    const s = orderStock(input({ held: [{ locationCode: 'DU', metal: 'GOLD', product: '1oz Krugerrand', quantity: 8 }, { locationCode: 'CO', metal: 'GOLD', product: '1oz Krugerrand', quantity: 3 }] }))!;
    expect(s).toEqual({ branch: 'Dublin', counted: 10, held: 8, elsewhere: [] });
    expect(orderStockAdvice(s, 5)).toBe('In stock: 10 counted in Dublin, 8 held for customers. Allocate it');
  });

  it('suggests ordering when short, naming other branches that have it', () => {
    const s = orderStock(input({ lines: [coin({ qty: 0 }), coin({ branchCode: 'CO', qty: 4 })] }))!;
    expect(orderStockAdvice(s, 5)).toBe('Not enough stock: none counted in Dublin, 5 needed. Order the whole order (4 in Cork)');
    expect(orderStockAdvice(s, null)).toBe('Stock: none counted in Dublin. Allocate it, or order the whole order');
  });

  it('adds up a bar weight across refineries, but only PAMP for a PAMP bar', () => {
    const lines = [bar('PAMP', 2), bar('VALCAMBI', 3)];
    expect(orderStock(input({ lines }, '100g Gold Bar'))?.counted).toBe(5);
    expect(orderStock(input({ lines }, '100g PAMP Bar'))?.counted).toBe(2);
  });

  it('says nothing rather than guess', () => {
    expect(orderStock(input({ order: { branchCode: null, metal: 'GOLD', product: '1oz Krugerrand' } }))).toBeNull();
    expect(orderStock(input({ branches: [] }))).toBeNull();
    expect(orderStock(input({}, '1oz Maple'))).toBeNull(); // no line for it here
    expect(orderStock(input({}, 'Mixed coins'))).toBeNull();
    expect(orderStock(input({}, '100g CombiBar'))).toBeNull();
    expect(orderStock(input({ order: { branchCode: 'DU', metal: 'PGM', product: '1oz Maple' } }))).toBeNull();
    expect(orderStock(input({ lines: [coin(), coin({ variant: '1oz Proof' })] }, '1oz Krugerrand 2026'))).toBeNull();
  });
});

describe('nextAction with live stock', () => {
  const stock = orderStockAdvice({ branch: 'Dublin', counted: 0, held: 0, elsewhere: [] }, 1);

  it('keeps the step and who does it, changing only the words', () => {
    expect(nextAction('PAID', 'UNDECIDED', ['alloc'], stock)).toMatchObject({ code: 'ALLOCATE_OR_ORDER', who: 'broker', step: 'ALLOCATED', label: expect.stringContaining('Not enough stock') });
  });

  it('leaves a P-line row and every other stage alone', () => {
    expect(nextAction('PAID', 'STOCK', ['alloc'], stock).label).toBe('Check stock: allocate it, or order the whole order');
    expect(nextAction('ARRIVED', 'UNDECIDED', ['alloc'], stock).label).toBe('Allocate it');
  });
});
