import { describe, expect, it } from 'vitest';
import {
  classifyCorrection,
  CorrectionRequestSchema,
  type InvoiceModel,
} from './invoice-correction';

const invoice = (): InvoiceModel => ({
  invoiceNo: 'INV-1001',
  invoiceDate: '2026-11-03',
  dueDate: '2026-11-03',
  customerBlock: 'Sample Customer Ltd, 1 Example Road',
  currency: 'EUR',
  lines: [
    { productName: 'Gold bar 100 g', serial: 'AB1', comment: '', quantity: '2', unitPrice: '5,600.00', lineTotal: '11,200.00', vatRate: '0' },
    { productName: 'Silver coin 1 oz', serial: '', comment: '', quantity: '10', unitPrice: '34.50', lineTotal: '345.00', vatRate: '23' },
  ],
  net: '11,545.00',
  vat: '79.35',
  gross: '11,624.35',
  paid: '(-) 11,624.35',
  balanceDue: '€0.00',
});

const edited = (fn: (i: InvoiceModel) => void): InvoiceModel => {
  const copy = structuredClone(invoice());
  fn(copy);
  return copy;
};

describe('classifyCorrection', () => {
  it('allows no change at all', () => {
    expect(classifyCorrection(invoice(), invoice())).toEqual({ allowed: true });
  });

  it('allows a corrected product name', () => {
    const after = edited((i) => { i.lines[0]!.productName = 'Gold bar 100 g (Heraeus)'; });
    expect(classifyCorrection(invoice(), after)).toEqual({ allowed: true });
  });

  it('allows a corrected serial number', () => {
    const after = edited((i) => { i.lines[0]!.serial = 'AB2'; });
    expect(classifyCorrection(invoice(), after)).toEqual({ allowed: true });
  });

  it('allows serial numbers added as a line comment', () => {
    const after = edited((i) => { i.lines[0]!.comment = 'Serials: A1, A2'; });
    expect(classifyCorrection(invoice(), after)).toEqual({ allowed: true });
  });

  it('treats the same amount written differently as unchanged', () => {
    const after = edited((i) => { i.lines[0]!.unitPrice = '5600.0'; });
    expect(classifyCorrection(invoice(), after)).toEqual({ allowed: true });
  });

  it.each([
    ['a unit price', (i: InvoiceModel) => { i.lines[0]!.unitPrice = '5,601.00'; }, 'line 1 unit price'],
    ['a line total', (i: InvoiceModel) => { i.lines[1]!.lineTotal = '350.00'; }, 'line 2 line total'],
    ['a quantity', (i: InvoiceModel) => { i.lines[0]!.quantity = '3'; }, 'line 1 quantity'],
    ['a line VAT rate', (i: InvoiceModel) => { i.lines[1]!.vatRate = '13.5'; }, 'line 2 VAT rate'],
    ['the net total', (i: InvoiceModel) => { i.net = '11,546.00'; }, 'net total'],
    ['the VAT total', (i: InvoiceModel) => { i.vat = '80.00'; }, 'VAT total'],
    ['the gross total', (i: InvoiceModel) => { i.gross = '11,700.00'; }, 'gross total'],
    ['the payment made', (i: InvoiceModel) => { i.paid = '(-) 1.00'; }, 'payment made'],
    ['the balance due', (i: InvoiceModel) => { i.balanceDue = '€10.00'; }, 'balance due'],
    ['the invoice date', (i: InvoiceModel) => { i.invoiceDate = '2026-11-04'; }, 'invoice date'],
    ['the due date', (i: InvoiceModel) => { i.dueDate = '2026-12-03'; }, 'due date'],
    ['the invoice number', (i: InvoiceModel) => { i.invoiceNo = 'INV-1002'; }, 'invoice number'],
    ['the customer', (i: InvoiceModel) => { i.customerBlock = 'Other Customer Ltd'; }, 'customer'],
    ['the currency', (i: InvoiceModel) => { i.currency = 'GBP'; }, 'currency'],
  ])('blocks a change to %s', (_label, change, field) => {
    const result = classifyCorrection(invoice(), edited(change));
    expect(result).toEqual({ allowed: false, field, reason: expect.stringContaining('credit note') });
  });

  it('blocks adding or removing a line', () => {
    const fewer = edited((i) => { i.lines.pop(); });
    expect(classifyCorrection(invoice(), fewer)).toMatchObject({ allowed: false, field: 'number of lines' });
    const more = edited((i) => { i.lines.push({ ...i.lines[0]! }); });
    expect(classifyCorrection(invoice(), more)).toMatchObject({ allowed: false, field: 'number of lines' });
  });

  it('reports the first financial change even when a text change comes with it', () => {
    const after = edited((i) => { i.lines[0]!.productName = 'Renamed'; i.gross = '1.00'; });
    expect(classifyCorrection(invoice(), after)).toMatchObject({ allowed: false, field: 'gross total' });
  });

  it('blocks an emptied product name', () => {
    const after = edited((i) => { i.lines[0]!.productName = '  '; });
    expect(classifyCorrection(invoice(), after)).toMatchObject({ allowed: false, field: 'line 1 product name' });
  });
});

describe('CorrectionRequestSchema', () => {
  const ok = {
    baseVersion: 0,
    reason: 'Serial number was missing on the original',
    edits: [{ kind: 'ADD_LINE_COMMENT', lineIndex: 0, text: 'Serials: A1, A2' }],
  };

  it('accepts a request with a reason and an edit', () => {
    expect(CorrectionRequestSchema.safeParse(ok).success).toBe(true);
  });

  it('requires a reason of some substance', () => {
    expect(CorrectionRequestSchema.safeParse({ ...ok, reason: 'fix' }).success).toBe(false);
    expect(CorrectionRequestSchema.safeParse({ ...ok, reason: '   ' }).success).toBe(false);
  });

  it('requires at least one edit and no more than twenty', () => {
    expect(CorrectionRequestSchema.safeParse({ ...ok, edits: [] }).success).toBe(false);
    const many = Array.from({ length: 21 }, () => ok.edits[0]);
    expect(CorrectionRequestSchema.safeParse({ ...ok, edits: many }).success).toBe(false);
  });

  it('only knows text edits, never an amount edit', () => {
    const bad = { ...ok, edits: [{ kind: 'REPLACE_TEXT', role: 'UNIT_PRICE', lineIndex: 0, oldText: '1', newText: '2' }] };
    expect(CorrectionRequestSchema.safeParse(bad).success).toBe(false);
  });

  it('rejects a negative base version', () => {
    expect(CorrectionRequestSchema.safeParse({ ...ok, baseVersion: -1 }).success).toBe(false);
  });
});
