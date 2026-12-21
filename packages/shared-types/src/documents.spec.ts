import { describe, expect, it } from 'vitest';
import {
  CertificateDraftSchema,
  CertificateReadySchema,
  buildCertificateDraft,
  certificateTotals,
  parseUnitWeight,
  unitSpec,
} from './documents';

describe('parseUnitWeight', () => {
  it.each([
    ['1oz Gold Bar', { unit: 'oz', value: 1 }],
    ['Austrian Philharmonic 1 oz Gold Coin', { unit: 'oz', value: 1 }],
    ['1/2oz Krugerrand', { unit: 'oz', value: 0.5 }],
    ['1/10 oz Maple', { unit: 'oz', value: 0.1 }],
    ['100g Silver Bar', { unit: 'g', value: 100 }],
    ['2.5 g Bar', { unit: 'g', value: 2.5 }],
    ['1kg Silver Bar', { unit: 'g', value: 1000 }],
    ['10 troy ounce bar', { unit: 'oz', value: 10 }],
  ])('reads %s', (text, expected) => {
    expect(parseUnitWeight(text)).toEqual(expected);
  });

  it('returns null when there is no weight', () => {
    expect(parseUnitWeight('Storage fee')).toBeNull();
  });
});

describe('certificateTotals', () => {
  it('matches the worked example: two 1 oz 999.9 coins', () => {
    const t = certificateTotals({ quantity: 2, unit: 'oz', unitWeight: 1, purityPermille: 999.9 });
    expect(t.totalOz).toBe(2);
    expect(t.totalGrams).toBe(62.21);
    // 62.2070 g x 0.9999
    expect(t.fineGrams).toBe(62.2);
    expect(t.fineOz).toBe(2);
  });

  it('weighs a gram bar directly', () => {
    const t = certificateTotals({ quantity: 3, unit: 'g', unitWeight: 100, purityPermille: 999 });
    expect(t.totalGrams).toBe(300);
    expect(t.fineGrams).toBe(299.7);
  });
});

describe('buildCertificateDraft', () => {
  const base = {
    customerId: 7,
    invoiceRefs: ['INV-TEST-1'],
    verificationDate: '2026-12-20',
    lines: [
      { itemName: 'Austrian Philharmonic 1oz Gold Coin', qty: 2, metal: 'GOLD', refinery: 'Austrian Mint' },
      { itemName: 'Storage fee', qty: 1, metal: null },
    ],
  };

  it('keeps only product lines and works out the family and weight', () => {
    const d = buildCertificateDraft(base);
    expect(d.products).toEqual([
      {
        name: 'Austrian Philharmonic 1oz Gold Coin',
        family: 'GOLD_COIN',
        quantity: 2,
        unit: 'oz',
        unitWeight: 1,
        purityPermille: 999.9,
        mint: 'Austrian Mint',
      },
    ]);
    expect(d.customerId).toBe(7);
    expect(d.invoiceRefs).toEqual(['INV-TEST-1']);
  });

  it('treats a silver line with "bar" as a silver bar and leaves unknown weight empty', () => {
    const d = buildCertificateDraft({
      ...base,
      lines: [{ itemName: 'Silver Bar Heraeus', qty: 5, metal: 'SILVER' }],
    });
    expect(d.products[0]).toMatchObject({ family: 'SILVER_BAR', unitWeight: null, unit: 'oz', mint: '' });
  });

  it('carries no customer name', () => {
    expect(JSON.stringify(buildCertificateDraft(base))).not.toMatch(/name":"(?!Austrian)/);
    expect(Object.keys(buildCertificateDraft(base))).not.toContain('customerName');
  });
});

describe('a customer that is not in Goldilocks', () => {
  const lines = [{ itemName: 'Austrian Philharmonic 1oz Gold Coin', qty: 2, metal: 'GOLD', refinery: 'Austrian Mint', purityPermille: 999.9 }];
  const unlinked = () =>
    buildCertificateDraft({ customerId: null, customerName: 'Typed Name', invoiceRefs: ['SOR-1'], verificationDate: '2026-12-21', lines });

  it('keeps the typed name in the draft', () => {
    expect(unlinked()).toMatchObject({ customerId: null, customerName: 'Typed Name' });
  });

  it('never puts a name in the draft of a linked customer', () => {
    const d = buildCertificateDraft({ customerId: 3, customerName: 'Ignored', invoiceRefs: ['SOR-1'], verificationDate: '2026-12-21', lines });
    expect(d).not.toHaveProperty('customerName');
  });

  it('is ready to render only with a name', () => {
    const ready = { ...unlinked(), representative: 'A. Person', products: [{ ...unlinked().products[0], unitWeight: 1 }] };
    expect(CertificateReadySchema.safeParse(ready).success).toBe(true);
    const nameless = { ...ready, customerName: '  ' };
    const r = CertificateReadySchema.safeParse(nameless);
    expect(r.success).toBe(false);
  });
});

describe('schemas', () => {
  const draft = () =>
    buildCertificateDraft({
      customerId: 1,
      invoiceRefs: ['INV-TEST-1'],
      verificationDate: '2026-12-20',
      lines: [{ itemName: 'Austrian Philharmonic 1oz Gold Coin', qty: 2, metal: 'GOLD', refinery: 'Austrian Mint' }],
    });

  it('accepts an incomplete draft but not as ready to render', () => {
    expect(CertificateDraftSchema.safeParse(draft()).success).toBe(true);
    const incomplete = draft();
    incomplete.products[0]!.purityPermille = null;
    expect(CertificateDraftSchema.safeParse(incomplete).success).toBe(true);
    expect(CertificateReadySchema.safeParse({ ...incomplete, representative: 'A. Person' }).success).toBe(false);
  });

  it('accepts a complete one', () => {
    const d = draft();
    d.products[0]!.purityPermille = 999.9;
    expect(CertificateReadySchema.safeParse({ ...d, representative: 'A. Person' }).success).toBe(true);
  });

  it('rejects a bad date and a purity above 1000', () => {
    const d = draft();
    expect(CertificateDraftSchema.safeParse({ ...d, verificationDate: '20/12/2026' }).success).toBe(false);
    d.products[0]!.purityPermille = 1200;
    expect(CertificateDraftSchema.safeParse(d).success).toBe(false);
  });
});

describe('buildCertificateDraft purity', () => {
  const source = (purity: number | null | undefined) => ({
    customerId: 1,
    invoiceRefs: ['INV-TEST-9'],
    verificationDate: '2026-12-21',
    lines: [{ itemName: '1oz Silver Britannia (Mixed Years)', qty: 25, metal: 'SILVER', purityPermille: purity }],
  });

  it('takes the purity stored on the product', () => {
    expect(buildCertificateDraft(source(999)).products[0]!.purityPermille).toBe(999);
  });

  it('fills the usual purity of a known coin when the product has none', () => {
    expect(buildCertificateDraft(source(null)).products[0]!.purityPermille).toBe(999);
    expect(buildCertificateDraft(source(undefined)).products[0]!.purityPermille).toBe(999);
  });
});

describe('unitSpec: weight and purity filled in from the product name', () => {
  const spec = (itemName: string, metal: 'GOLD' | 'SILVER', purityPermille: number | null = null) =>
    unitSpec({ itemName, metal, weightLabel: null, purityPermille });

  it.each([
    ['Britannia', 'GOLD', 'oz', 1, 999.9],
    ['Silver Britannia', 'SILVER', 'oz', 1, 999],
    ['1/4 oz Britannia', 'GOLD', 'oz', 0.25, 999.9],
    ['100oz Silver Bars', 'SILVER', 'oz', 100, 999],
    ['1 kilo Gold Bar', 'GOLD', 'g', 1000, 999.9],
    ['Gold Sovereign (Mixed Years)', 'GOLD', 'g', 7.988, 916.7],
    ['Half Sovereign', 'GOLD', 'g', 3.994, 916.7],
    ['1oz Maple Leaf', 'GOLD', 'oz', 1, 999.9],
  ] as const)('%s', (name, metal, unit, value, purity) => {
    expect(spec(name, metal)).toMatchObject({ weight: { unit, value }, purityPermille: purity });
  });

  it('reads the ounce on a Krugerrand as its fine content, so the coin weighs more', () => {
    const out = spec('1oz Krugerrand', 'GOLD', 916.7);
    expect(out.weight?.value).toBeCloseTo(1.0909, 4);
    expect(out.purityPermille).toBe(916.7);
  });

  it('keeps a known purity and says what it assumed', () => {
    expect(spec('1oz Gold Bar', 'GOLD', 995)).toMatchObject({ purityPermille: 995, assumed: [] });
    expect(spec('1oz Gold Bar', 'GOLD').assumed).toEqual(['purity']);
  });

  it('leaves what it cannot know empty', () => {
    expect(spec('Commemorative medallion', 'GOLD')).toEqual({ weight: null, purityPermille: null, assumed: [] });
  });
});

describe('buildCertificateDraft mint', () => {
  it('fills the mint of a coin that only one mint strikes', () => {
    const draft = buildCertificateDraft({ customerId: 1, invoiceRefs: ['INV-TEST-9'], verificationDate: '2026-12-21', lines: [{ itemName: '1oz Britannia', qty: 1, metal: 'GOLD' }] });
    expect(draft.products[0]!.mint).toBe('Royal Mint');
  });
});
