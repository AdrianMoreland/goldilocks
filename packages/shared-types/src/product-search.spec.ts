import { describe, expect, it } from 'vitest';
import { productSearch } from './product-search';

const p = (name: string, metalType: string, category = 'coin', sku = '') => ({ name, metalType, category, sku });
const products = [
  p('1oz Krugerrand', 'GOLD', 'coin', 'GOLD-1OZ-KRUGERRAND'),
  p('1/10oz Krugerrand', 'GOLD', 'coin', 'GOLD-1/10OZ-KRUGERRAND'),
  p('1 oz Silver Krugerrand', 'SILVER', 'coin', 'SILVER-1OZ-KRUGERRAND'),
  p('10g Bar', 'GOLD', 'bar', 'GOLD-10G-BAR'),
  p('100g Bar', 'GOLD', 'bar', 'GOLD-100G-BAR'),
  p('1 kg Bar', 'SILVER', 'bar', 'SILVER-1KG-BAR'),
  p('15 kg Silver Bonded Bar', 'SILVER', 'bonded', 'SILVER-15KG-BONDED'),
  p('Gold Sovereign (Mixed Years)', 'GOLD', 'coin', 'GOLD-SOV'),
  p('1oz Britannia', 'SILVER', 'coin', 'SILVER-1OZ-BRIT'),
  p('1oz Kangaroo', 'GOLD', 'coin', 'GOLD-1OZ-ROO'),
  p("Queen's Beasts 2oz", 'SILVER', 'coin'),
];
const found = (q: string) => products.filter(productSearch(q)).map((x) => `${x.metalType[0]} ${x.name}`);

describe('productSearch', () => {
  it('takes words in any order and joins the number to its unit', () => {
    const both = ['G 1oz Krugerrand', 'S 1 oz Silver Krugerrand'];
    expect(found('kruger 1 oz')).toEqual(both);
    expect(found('1oz krugerrands')).toEqual(both);
    expect(found('1 ounce KRUG')).toEqual(both);
  });

  it('reads kilo as 1kg and counts metal words', () => {
    for (const q of ['silver kilo', 'kilo silver', '1 kilo', '1000g', '1kg']) expect(found(q)).toEqual(['S 1 kg Bar']);
    expect(found('silver krugerrand')).toEqual(['S 1 oz Silver Krugerrand']);
  });

  it('finds sovereigns, nicknames and plurals', () => {
    for (const q of ['sov', 'sovs', 'sovereigns']) expect(found(q)).toEqual(['G Gold Sovereign (Mixed Years)']);
    expect(found('britania')).toEqual(['S 1oz Britannia']);
    expect(found('nugget')).toEqual(['G 1oz Kangaroo']);
    expect(found("queen's beast")).toEqual(["S Queen's Beasts 2oz"]);
    expect(found('gold bars')).toEqual(['G 10g Bar', 'G 100g Bar']);
    expect(found('gold coins')).toHaveLength(4);
  });

  it('matches a weight exactly', () => {
    expect(found('10g')).toEqual(['G 10g Bar']);
    expect(found('100 grams')).toEqual(['G 100g Bar']);
    expect(found('1oz')).not.toContain('G 1/10oz Krugerrand');
    expect(found('10oz')).toEqual([]);
    expect(found('1/10oz')).toEqual(['G 1/10oz Krugerrand']);
    expect(found('1')).not.toContain('G 10g Bar');
  });

  it('keeps SKU search, and a blank box matches everything', () => {
    expect(found('gold-100g')).toEqual(['G 100g Bar']);
    expect(found('   ')).toHaveLength(products.length);
    expect(found('zzz')).toEqual([]);
  });
});
