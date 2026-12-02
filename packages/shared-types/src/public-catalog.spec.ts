import { describe, expect, it } from 'vitest';
import { downsampleSeries, publicAvailability, publicBranches, publicCategory, publicMint, publicSlug } from './public-catalog';

describe('publicSlug', () => {
  it('lowercases and joins runs of other characters with one dash', () => {
    expect(publicSlug('AU-PAMP 1oz  Bar')).toBe('au-pamp-1oz-bar');
  });
  it('trims dashes from both ends', () => {
    expect(publicSlug('--Gold/Coin__')).toBe('gold-coin');
  });
});

describe('publicCategory', () => {
  it('keeps BAR and COIN', () => {
    expect(publicCategory('COIN', 'X-BAR')).toBe('COIN');
    expect(publicCategory('BAR', 'X-COIN')).toBe('BAR');
  });
  it('falls back to the SKU suffix, then BAR', () => {
    expect(publicCategory(null, 'AU-MAPLE-COIN')).toBe('COIN');
    expect(publicCategory(undefined, 'AU-PAMP-10G')).toBe('BAR');
  });
});

describe('publicMint', () => {
  it.each([
    ['PAMP Fortuna 1oz', 'PAMP'],
    ['Valcambi CombiBar 50g', 'Valcambi'],
    ['Gold Britannia 1oz', 'The Royal Mint'],
    ["Queen's Beasts Lion", 'The Royal Mint'],
    ['Full Sovereign', 'The Royal Mint'],
    ['Maple Leaf 1oz', 'Royal Canadian Mint'],
    ['Krugerrand 1oz', 'Rand Refinery'],
    ['Philharmonic 1oz', 'Austrian Mint'],
    ['Kangaroo 1oz', 'Perth Mint'],
    ['American Eagle 1oz', 'US Mint'],
    ['Tree of Life 1oz', 'Germania Mint'],
  ])('%s -> %s', (name, mint) => {
    expect(publicMint(name)).toBe(mint);
  });
  it('is null for an unknown name', () => {
    expect(publicMint('Generic 100g bar')).toBeNull();
  });
});

describe('publicAvailability', () => {
  it('is in-stock above zero, otherwise supplier-order', () => {
    expect(publicAvailability(3)).toBe('in-stock');
    expect(publicAvailability(0)).toBe('supplier-order');
    expect(publicAvailability(-1)).toBe('supplier-order');
  });
});

describe('publicBranches', () => {
  it('keeps public branches holding stock, in the fixed order, with no counts', () => {
    expect(publicBranches([{ code: 'CO', qty: 2 }, { code: 'DU', qty: 7 }, { code: 'BL', qty: 0 }, { code: 'BC', qty: 4 }])).toEqual(['DU', 'CO']);
  });
  it('is empty for an unmatched product', () => {
    expect(publicBranches(undefined)).toEqual([]);
  });
});

describe('downsampleSeries', () => {
  it('keeps short series, rounded to the cent', () => {
    expect(downsampleSeries([1.004, 2.006])).toEqual([1, 2.01]);
  });
  it('thins long series evenly and keeps both ends', () => {
    const out = downsampleSeries(Array.from({ length: 100 }, (_, i) => i), 5);
    expect(out).toEqual([0, 25, 50, 74, 99]);
  });
  it('draws nothing from one point', () => {
    expect(downsampleSeries([3])).toEqual([]);
  });
});
