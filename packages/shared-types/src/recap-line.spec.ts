import { describe, expect, it } from 'vitest';
import { draftRecapLots, type RecapSourceLine } from './holdings';
import { readBars, recapProduct } from './recap-line';

const LEAD = '1oz Gold Bullion Bar - 999.9 Purity - 24 Carat - Investment Grade - Bullion Bar';
const bars = (text: string, qty: number) => readBars(text, qty).map((b) => `${b.refinery}/${b.serial}`);

describe('readBars', () => {
  it.each<[string, number, string[]]>([
    [`${LEAD} - Valcambi Suisse AA100001`, 1, ['Valcambi Suisse/AA100001']],
    [`${LEAD} -\nValcambi Suisse: AA 100001, AA 100002\nCollected: 18/03/2026`, 2, ['Valcambi Suisse/AA100001', 'Valcambi Suisse/AA100002']],
    [`${LEAD} -\nValcambi Suisse:\nAC 100001\nAC 100002\nCollected: 03/07/2026`, 2, ['Valcambi Suisse/AC100001', 'Valcambi Suisse/AC100002']],
    [`${LEAD} - Perth Mint - 090001, 090002 - collected 24/12/2024`, 2, ['Perth Mint/090001', 'Perth Mint/090002']],
    ['Argor-Heraeus\n1300001,1300002.1300003\nCollected 14/08/2026', 3, ['Argor-Heraeus/1300001', 'Argor-Heraeus/1300002', 'Argor-Heraeus/1300003']],
    ['Argor Heraeus - 710600\nCollected 21/10/2025', 1, ['Argor-Heraeus/710600']],
    ['Argor-Heraeus 0100/0200', 1, ['Argor-Heraeus/0100/0200']],
    ['Metalor 900169, Argor Heraeus AU9001, AM9002\nCommodity Code - 71189000 (Investment grade gold)\nNet Weight (per piece) - 100g', 3, ['Metalor/900169', 'Argor-Heraeus/AU9001', 'Argor-Heraeus/AM9002']],
    ['Vakcambi Suisse AC100001, Metloar 123456', 2, ['Valcambi Suisse/AC100001', 'Metalor/123456']],
    ['Heraeus 900881, UmicoreA900872', 2, ['Heraeus/900881', 'Umicore/A900872']],
    ['collected 26/02/2026 Pamp c900268', 1, ['PAMP Suisse/C900268']],
    ['Bonded Storage - Zurich (storage fee of 1% + VAT) - Royal Canadian Mint 2020-000001, 2020-000002\n€92 left on account', 2, ['Royal Canadian Mint/2020-000001', 'Royal Canadian Mint/2020-000002']],
    ['Bonded Storage - JBR E100001, E100002', 2, ['JBR/E100001', 'JBR/E100002']],
    ['Imaginary Metals A9000638', 1, ['Imaginary Metals/A9000638']],
    ['Market @ €2,170 per/oz (€70,000.62 per/KG) - premium 2%\nValcambi Suisse BD10001', 1, ['Valcambi Suisse/BD10001']],
    ['A200001 | A200002 | A200003', 3, ['/A200001', '/A200002', '/A200003']],
    ['Umicore 100001 - 100004', 4, ['Umicore/100001', 'Umicore/100002', 'Umicore/100003', 'Umicore/100004']],
  ])('%s', (text, qty, expected) => {
    expect(bars(text, qty)).toEqual(expected);
  });

  it.each([
    'Country of Origin: Switzerland\nPurity: 0.9999\nWeight (grams): 1000 each\nCommodity Code: 71189000\nFor A-Mark Ticket #100001',
    'Silver - 100 gram bar - 999/1000 Fineness',
    'ALL SOLD BACK TO Merrion Gold 22/04/2024\nP20240001 - SOLD FOR €10,000',
    'Royal Mint 2016 - INV-000142',
  ])('takes no serial from "%s"', (text) => {
    expect(readBars(text, 1)).toEqual([]);
  });
});

describe('recapProduct', () => {
  it.each<[string, string, string]>([
    ['1oz Gold Krugerrand (Mixed Years)', '1oz coin', 'Krugerrand'],
    ['South African Krugerrand Gold Coin', '1oz coin', 'Krugerrand'],
    ['1oz Australian Kangaroo Gold Coin - 2024', '1oz coin', 'Kangaroo'],
    ['1/10 oz Gold Krugerrand Coin', '1/10oz coin', 'Krugerrand'],
    ['1/2 Ounce Britannia - Royal Mint', '1/2oz coin', 'Britannia'],
    ['1oz Gold Canadian Maple Leaf (2026)', '1oz coin', 'Maple Leaf'],
    ['1oz American Eagle Gold Coin', '1oz coin', 'American Eagle'],
    ['Half Sovereign', '3.99g coin', 'Half Sovereign'],
    ['Sovereign (Full)', '7.99g coin', 'Full Sovereign'],
    ['PAMP Suisse Lady Fortuna 20g bar', '20g bar', 'PAMP Suisse'],
    ['Royal Mint 50g Britannia bar', '50g bar', 'Royal Mint'],
    ['1oz Pamp Suisse', '1oz bar', 'PAMP Suisse'],
    ['50g CombiBar - Valcambi Suisse', '50g bar', 'Valcambi Suisse'],
    ['Best Value (Mixed Refiners) 1KG bar', '1kg bar', ''],
    ['Coin for Melt (2020)', 'Coin for Melt', ''],
  ])('%s is %s, %s', (itemName, product, mint) => {
    expect(recapProduct({ itemName, metal: 'GOLD' })).toMatchObject({ product, mint });
  });
});

describe('draftRecapLots', () => {
  const line = (over: Partial<RecapSourceLine>): RecapSourceLine => ({
    key: 'k', invoiceRef: 'INV-1', itemName: '100g Gold Bullion Bar', qty: 1, metal: 'GOLD', weightLabel: null, purityPermille: 999.9, cost: 1000, ...over,
  });

  it('makes one lot per refinery, whose cost and ounces add up to the line', () => {
    const { lots, notes } = draftRecapLots([line({ qty: 5, cost: 100.01, description: 'Valcambi Suisse AA900699, Credit Suisse 900365, Heraeus 900704, 900705, Umicore' })]);
    expect(lots.map((l) => [l.refinery, l.qty, l.serials.length])).toEqual([['Valcambi Suisse', 1, 1], ['Credit Suisse', 1, 1], ['Heraeus', 2, 2], ['Umicore', 1, 0]]);
    expect(lots.reduce((a, l) => a + Math.round(Number(l.cost) * 100), 0)).toBe(10001);
    expect(lots.reduce((a, l) => a + Number(l.fineOz), 0)).toBeCloseTo((5 * 100 * 0.9999) / 31.1034768, 5);
    expect(new Set(lots.map((l) => l.key)).size).toBe(4);
    expect(notes).toEqual([expect.stringContaining('4 of 5 serials')]);
  });

  it('fills in none and says so when there are more serials than bars', () => {
    const { lots, notes } = draftRecapLots([line({ description: 'Umicore 900871, 900052' })]);
    expect(lots).toMatchObject([{ qty: 1, serials: [], refinery: 'Umicore' }]);
    expect(notes[0]).toContain('900871, 900052');
  });

  it('keeps listed serials of any shape and drops the collection line', () => {
    const { lots } = draftRecapLots([line({ qty: 2, serials: ['9073', '9075', 'Collected: 14/08/2026'] })]);
    expect(lots[0]?.serials).toEqual(['9073', '9075']);
  });

  it('counts a melt coin by its fine gold once', () => {
    const { lots } = draftRecapLots([line({ itemName: '20 French Franc', weightLabel: '0.1867oz melt', purityPermille: 900 })]);
    expect(lots[0]).toMatchObject({ name: '6.45g coin', refinery: '20 French Franc' });
    expect(Number(lots[0]?.fineOz)).toBeCloseTo(0.1867, 4);
  });

  it('reads a quantity that is in ounces', () => {
    const { lots } = draftRecapLots([line({ itemName: 'Silver - 1000oz Bars - Total Ounces', metal: 'SILVER', qty: 3037.5, purityPermille: 999, description: 'Agosi 90088\nAgosi 90089\nAgosi 90090' })]);
    expect(lots).toMatchObject([{ name: '1000oz bar', refinery: 'Agosi', qty: 3, serials: ['90088', '90089', '90090'] }]);
    expect(Number(lots[0]?.fineOz)).toBeCloseTo(3034.4625, 3);
  });
});
