import { describe, expect, it } from 'vitest';
import { buildRecapLots, recapRows, computeHoldings, parseSpotInput, RecapReadySchema, splitRefiner } from './holdings';

// Worked example (by hand): 100 oz cost 3,900.00 + 200 oz cost 8,550.50 = 300 oz, cost 12,450.50.
const LOTS = [
  { oz: '100', cost: '3900' },
  { oz: '200', cost: '8550.50' },
];

describe('parseSpotInput', () => {
  it.each([
    ['39,47', '39.47'],
    ['39.47', '39.47'],
    ['EUR45.10', '45.10'],
    ['1,234.50', '1234.50'],
    ['3,462', '3462'],
    ['3.462,33', '3462.33'],
    ['1,234,567', '1234567'],
    ['3.462', '3.462'],
    ['0,462', '0.462'],
    ['39,4', '39.4'],
  ])('reads %s as %s', (raw, expected) => {
    expect(parseSpotInput(raw)).toBe(expected);
  });

  it.each([[''], ['-5'], ['0'], ['abc'], ['0.00'], ['3462.33.1'], ['3,46,2']])('rejects %j', (raw) => {
    expect(parseSpotInput(raw)).toBeNull();
  });
});

describe('computeHoldings', () => {
  it('values the holdings at spot 45.10', () => {
    const r = computeHoldings(LOTS, '45.10');
    expect(r).not.toBeNull();
    expect(r?.totalValue).toBe('13,530.00'); // 300 x 45.10
    expect(r?.totalGain).toBe('+1,079.50'); // 13,530.00 - 12,450.50
    expect(r?.totalGainPct).toBe('+8.7%'); // 1,079.50 / 12,450.50 = 8.67%
    expect(r?.averageNote).toBe('Spot is at or above your average cost'); // average cost 41.50 < 45.10
    expect(r?.lots.map((l) => [l.value, l.gain])).toEqual([
      ['4,510.00', '+610.00'],
      ['9,020.00', '+469.50'],
    ]);
  });

  it('shows a loss with a minus sign and the rise needed to break even', () => {
    const r = computeHoldings(LOTS, '39,47');
    expect(r?.totalValue).toBe('11,841.00'); // 300 x 39.47
    expect(r?.totalGain).toBe('-609.50'); // 11,841.00 - 12,450.50
    expect(r?.totalGainPct).toBe('-4.9%'); // 609.50 / 12,450.50 = 4.90%
    expect(r?.averageNote).toBe('Spot needs to rise 5.1% to reach your average cost'); // 41.5017 / 39.47 = 1.0515
  });

  it('accepts a spot typed with a currency code and thousands separators', () => {
    expect(computeHoldings(LOTS, 'EUR45.10')?.totalValue).toBe('13,530.00');
    expect(computeHoldings(LOTS, '1,234.50')?.totalValue).toBe('370,350.00'); // 300 x 1,234.50
  });

  it('returns null for an empty, negative, zero or unreadable spot', () => {
    for (const raw of ['', '-5', '0', 'abc']) expect(computeHoldings(LOTS, raw)).toBeNull();
  });

  it('prints rows that add up to the total', () => {
    // 3 lots of 1/3 oz at 100.00: 33.33 each, so the total is 99.99 and not 100.00
    const r = computeHoldings(Array.from({ length: 3 }, () => ({ oz: '0.333333', cost: '30' })), '100');
    expect(r?.lots.map((l) => l.value)).toEqual(['33.33', '33.33', '33.33']);
    expect(r?.totalValue).toBe('99.99');
    expect(r?.totalGain).toBe('+9.99');
  });

  it('returns null when there are no lots', () => {
    expect(computeHoldings([], '45.10')).toBeNull();
  });

  it('keeps the cents exact where floating point drifts', () => {
    // 0.1 + 0.2 style trap: 3 lots of 0.1 oz at spot 3.00 must total exactly 0.90.
    const r = computeHoldings(
      [
        { oz: '0.1', cost: '0.10' },
        { oz: '0.1', cost: '0.10' },
        { oz: '0.1', cost: '0.10' },
      ],
      '3.00',
    );
    expect(r?.totalValue).toBe('0.90');
    expect(r?.totalGain).toBe('+0.60');
  });
});

describe('buildRecapLots', () => {
  const base = { invoiceRef: 'INV-TEST-1', metal: 'GOLD', weightLabel: null, purityPermille: 999.9 };

  it('turns a purchase line into fine ounces and cost', () => {
    const [lot] = buildRecapLots([
      { ...base, key: 'a', itemName: 'Austrian Philharmonic 1oz Gold Coin', qty: 2, cost: 4000.5 },
    ]);
    // the coin holds 1 oz of pure gold and weighs a little more, so 2 coins are 2 fine oz
    expect(lot).toMatchObject({ key: 'a', fineOz: '2', cost: '4000.5', included: true });
  });

  it.each([
    ['1oz Gold Krugerrand', 916.7, 2, '2'],
    ['1oz Gold Krugerrand', 916.7, 100, '100'],
    ['1/10oz Gold Krugerrand', 916.7, 3, '0.3'],
    ['1oz Gold Australian Kangaroo', 999.9, 1, '1'],
    ['1oz Gold Maple Leaf', 999.9, 10, '10'],
    ['1oz Gold Bar', 999.9, 1, '0.9999'],
  ])('%s at %d, %d of them: %s fine oz', (itemName, purityPermille, qty, fineOz) => {
    expect(buildRecapLots([{ ...base, key: 'k', itemName, qty, cost: 1, purityPermille }])[0]?.fineOz).toBe(fineOz);
  });

  it('converts a 100 g bar to troy ounces', () => {
    const [lot] = buildRecapLots([
      { ...base, key: 'b', itemName: '100g Gold Bar', qty: 1, cost: 6000, purityPermille: 999.9 },
    ]);
    // known: 100 g = 3.2150747 troy oz; x 0.9999 = 3.2147532
    expect(lot?.fineOz).toBe('3.214753');
  });

  it('leaves a lot out of the total until the missing purity or weight is filled in', () => {
    const [noPurity, noWeight] = buildRecapLots([
      { ...base, key: 'c', itemName: '1oz Silver round', qty: 1, cost: 30, metal: 'SILVER', purityPermille: null },
      { ...base, key: 'd', itemName: 'Mystery bar', qty: 1, cost: 30 },
    ]);
    expect(noPurity).toMatchObject({ fineOz: null, included: false });
    expect(noWeight).toMatchObject({ fineOz: null, included: false });
  });

  it('skips lines that are not gold or silver, and keeps a missing cost out', () => {
    const lots = buildRecapLots([
      { ...base, key: 'e', itemName: 'Delivery fee', qty: 1, cost: 10, metal: null },
      { ...base, key: 'f', itemName: '1oz Gold Bar', qty: 1, cost: null },
    ]);
    expect(lots).toHaveLength(1);
    expect(lots[0]).toMatchObject({ key: 'f', cost: null, included: false });
  });

  it('carries the serial numbers of the bars onto the lot', () => {
    const [withSerials, without] = buildRecapLots([
      { ...base, key: 'g', itemName: '100oz Silver Bar', qty: 3, cost: 11949.3, serials: ['A200696', 'A335755', 'A251667'] },
      { ...base, key: 'h', itemName: '1oz Gold Bar', qty: 1, cost: 3000 },
    ]);
    expect(withSerials?.serials).toEqual(['A200696', 'A335755', 'A251667']);
    expect(without?.serials).toEqual([]);
  });
});

describe('RecapReadySchema customer', () => {
  const ready = {
    kind: 'RECAP',
    invoiceRefs: ['INV-TEST-1'],
    currency: 'EUR',
    spot: '45.10',
    date: '2026-12-21',
    lots: [{ invoiceRef: 'INV-TEST-1', name: '1oz Gold Bar', metal: 'GOLD', fineOz: '1', cost: '3000' }],
  };

  it('accepts a linked customer, and a typed name when the customer is not in Goldilocks', () => {
    expect(RecapReadySchema.safeParse({ ...ready, customerId: 4 }).success).toBe(true);
    expect(RecapReadySchema.safeParse({ ...ready, customerId: null, customerName: 'Imaginary Customer' }).success).toBe(
      true,
    );
  });

  it('refuses an unlinked customer with no name', () => {
    expect(RecapReadySchema.safeParse({ ...ready, customerId: null }).success).toBe(false);
  });

  it('defaults a lot with no serials to an empty list', () => {
    const parsed = RecapReadySchema.parse({ ...ready, customerId: 4 });
    expect(parsed.lots[0]?.serials).toEqual([]);
  });
});

describe('recapRows: one row per bar', () => {
  const lot = { invoiceRef: 'INV-TEST-1', name: '100oz Silver Bar', metal: 'SILVER' as const, fineOz: '299.7', cost: '11949.31' };

  it('splits a line of three bars into three rows that add up to the line', () => {
    const rows = recapRows([{ ...lot, qty: 3, serials: ['A1', 'A2', 'A3'] }]);
    expect(rows.map((r) => [r.serial, r.fineOz, r.cost])).toEqual([
      ['A1', '99.9', '3983.11'],
      ['A2', '99.9', '3983.1'],
      ['A3', '99.9', '3983.1'],
    ]);
  });

  it('counts items without serials, and keeps a part quantity as one row', () => {
    expect(recapRows([{ ...lot, qty: 2, serials: [] }]).map((r) => r.serial)).toEqual(['', '']);
    expect(recapRows([{ ...lot, qty: 2.5, serials: [] }])).toHaveLength(1);
    expect(recapRows([{ ...lot, serials: ['A1', 'A2'] }])).toHaveLength(2);
  });

  it('refuses more rows than a recap holds', () => {
    const ready = { kind: 'RECAP', customerId: 4, invoiceRefs: ['INV-TEST-1'], currency: 'EUR', spot: '30', date: '2026-12-21' };
    expect(RecapReadySchema.safeParse({ ...ready, lots: [{ ...lot, qty: 200 }] }).success).toBe(true);
    expect(RecapReadySchema.safeParse({ ...ready, lots: [{ ...lot, qty: 201 }] }).success).toBe(false);
  });
});

describe('splitRefiner', () => {
  it('takes a refiner all the serials share out of them', () => {
    expect(splitRefiner(['RCM: 2020-1', 'RCM: 2020-2'])).toEqual({ refiner: 'RCM', serials: ['2020-1', '2020-2'] });
    expect(splitRefiner(['RCM: 1', 'JBR: 2'])).toEqual({ refiner: '', serials: ['RCM: 1', 'JBR: 2'] });
    expect(splitRefiner(['E1001'])).toEqual({ refiner: '', serials: ['E1001'] });
  });
});

describe('recapRows: coins share one row', () => {
  it('keeps a line of coins as one row with all its ounces and cost', () => {
    const coins = { name: '1oz Silver Philharmonic', fineOz: '500', cost: '19800', qty: 500, serials: [] };
    const rows = recapRows([coins]);
    expect(rows.map((r) => [r.serial, r.fineOz, r.cost])).toEqual([['', '500', '19800']]);
  });
});
