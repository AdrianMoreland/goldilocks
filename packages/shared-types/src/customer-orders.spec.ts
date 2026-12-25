import { describe, expect, it } from 'vitest';
import {
  CUSTOMER_ORDER_STATUS_CHOICES,
  CUSTOMER_ORDER_STATUS_LABELS,
  expectedCustomerStock,
  shownOrderStatus,
  isPhysicallyHere,
  linkOrdersToTradesheet,
  parseTradesheetPaste,
  matchTradeLine,
  normalizeClient,
  normalizeReference,
  parseCustomerOrdersPaste,
  parseSheetDate,
  planCustomerOrderImport,
} from './customer-orders';
import { CUSTOMER_ORDERS_MAX_ROWS, ImportCustomerOrdersRequestSchema } from './customer-orders.schema';

describe('keys', () => {
  it('folds spacing and case in references and names, but not spelling', () => {
    expect(normalizeReference('CO- G202609122')).toBe('CO-G202609122');
    expect(normalizeClient('  Michael  JONKER ')).toBe('michael jonker');
    expect(normalizeClient('David Caulfeild')).not.toBe(normalizeClient('David Caulfield'));
  });
});

describe('matchTradeLine', () => {
  const lines = [
    { reference: 'DU-G20261002', client: 'Tom Oneill' },
    { reference: 'DU-G20261003', client: 'Archicon Limited' },
    { reference: 'DU-G20261004', client: 'Archicon Limited' },
    { reference: 'DU-G20261004', client: 'Another Client' },
  ];
  it('links on reference plus the same name', () => {
    expect(matchTradeLine({ reference: 'du-g20261003', client: 'ARCHICON LIMITED' }, lines).status).toBe('EXACT');
  });
  it('sends a reference match with a misspelt name to review, never silently linking', () => {
    const m = matchTradeLine({ reference: 'DU-G20261002', client: 'Tom Oneil' }, lines);
    expect(m.status).toBe('REVIEW');
  });
  it('never links on the name alone', () => {
    expect(matchTradeLine({ reference: 'DU-G99999999', client: 'Tom Oneill' }, lines).status).toBe('NONE');
    expect(matchTradeLine({ reference: '', client: 'Tom Oneill' }, lines).status).toBe('NONE');
  });
  it('is ambiguous when one reference sits on several lines and the name does not pick one', () => {
    expect(matchTradeLine({ reference: 'DU-G20261004', client: 'Somebody Else' }, lines).status).toBe('AMBIGUOUS');
  });
});

describe('parseSheetDate', () => {
  it('reads Excel serials, ISO and day/month/year', () => {
    expect(parseSheetDate('46293')).toBe('2026-09-28');
    expect(parseSheetDate('46293.0')).toBe('2026-09-28');
    expect(parseSheetDate('2026-10-05')).toBe('2026-10-05');
    expect(parseSheetDate('5/10/2026')).toBe('2026-10-05');
    expect(parseSheetDate('31/02/2026')).toBeNull();
    expect(parseSheetDate('hello')).toBeNull();
  });
});

const SHEET = [
  'STATUS\tBRANCH\tDate\tClient\tReference\tQTY\tProduct\tRefinery\tSERIALS\tNOTES',
  'Bagged\tDU\t46293\tDavid Caulfield\tDU-G202608147\t4\t1oz Krugerrand\tN/A\tN/A\tin transit',
  'Ordered\tdu\t46293\tLouis Power\tDU-G202609166\t35\t1oz Britannia\t\t\t',
  'Weird\tDU\t\tBad Row\t\t1\tx\t\t\t',
  'Bagged\tDU\t\tZero Qty\t\t0\tx\t\t\t',
].join('\n');

describe('parseCustomerOrdersPaste', () => {
  it('reads the sheet by header and keeps unknowns as null rather than inventing them', () => {
    const { rows, issues } = parseCustomerOrdersPaste(SHEET, null);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ locationCode: 'DU', client: 'David Caulfield', quantity: 4, status: 'BAGGED', orderedOn: '2026-09-28', refinery: null, serials: null });
    expect(rows[1]?.locationCode).toBe('DU');
    expect(issues).toHaveLength(2);
  });
  it('rejects an unknown status instead of guessing, and a row with no status when none is chosen', () => {
    const none = parseCustomerOrdersPaste('Client\tBranch\tQTY\tProduct\nA\tDU\t1\tX', null);
    expect(none.rows).toEqual([]);
    expect(none.issues[0]?.message).toMatch(/no status/);
    const withFallback = parseCustomerOrdersPaste('Client\tBranch\tQTY\tProduct\nA\tDU\t1\tX', 'DELIVERED');
    expect(withFallback.rows[0]?.status).toBe('DELIVERED');
  });
  it('lets a Collected collection status win over the order status', () => {
    const t = 'Branch\tOrderStatus\tCollection Status\tClient\tQTY\tProduct\nBL\tDelivered\tCollected\tThomas Rock\t12\t1oz Maple';
    expect(parseCustomerOrdersPaste(t, null).rows[0]?.status).toBe('COLLECTED');
  });
  it('needs the core columns', () => {
    expect(parseCustomerOrdersPaste('Client\nA', null).issues[0]?.message).toMatch(/Needs at least/);
  });
});

describe('planCustomerOrderImport', () => {
  const base = { locationCode: 'DU', client: 'A', reference: 'DU-G1', product: '1oz X', quantity: 2 };
  const stored = (over = {}) => ({ ...base, id: 1, status: 'BAGGED' as const, serials: null, notes: null, orderedOn: null, missing: false, supplierRef: null, refinery: null, ...over });
  const row = (over = {}) => ({ ...base, supplierRef: null, refinery: null, serials: null, status: 'BAGGED' as const, orderedOn: null, missing: false, notes: null, ...over });
  it('is repeat-safe up to the number already stored, and counts matches as unchanged', () => {
    const plan = planCustomerOrderImport([stored()], [row(), row()]);
    expect(plan).toMatchObject({ unchanged: 1, toUpdate: [] });
    expect(plan.toAdd).toHaveLength(1);
    expect(planCustomerOrderImport([], [row(), row()]).toAdd).toHaveLength(2);
  });
  it('pairs duplicates with separate stored items', () => {
    const plan = planCustomerOrderImport([stored({ id: 1 }), stored({ id: 2 })], [row({ notes: 'x' }), row({ notes: 'y' })]);
    expect(plan.toUpdate).toEqual([
      { id: 1, changes: { notes: 'x' } },
      { id: 2, changes: { notes: 'y' } },
    ]);
    expect(plan.toAdd).toHaveLength(0);
  });
  it('treats a different quantity or reference as a different order', () => {
    expect(planCustomerOrderImport([stored()], [row({ quantity: 3 }), row({ reference: 'DU-G2' })]).toAdd).toHaveLength(2);
  });
  it('moves status forward only', () => {
    expect(planCustomerOrderImport([stored({ status: 'ALLOCATED' })], [row({ status: 'COLLECTED' })]).toUpdate).toEqual([{ id: 1, changes: { status: 'COLLECTED' } }]);
    expect(planCustomerOrderImport([stored({ status: 'ORDERED' })], [row({ status: 'DELIVERED' })]).toUpdate[0]?.changes.status).toBe('DELIVERED');
    const back = planCustomerOrderImport([stored({ status: 'COLLECTED' })], [row({ status: 'ORDERED' })]);
    expect(back.toUpdate).toEqual([]);
    expect(back.unchanged).toBe(1);
  });
  it('ranks TO_ORDER before ORDERED and never moves back to it', () => {
    expect(planCustomerOrderImport([stored({ status: 'TO_ORDER' })], [row({ status: 'ORDERED' })]).toUpdate).toEqual([{ id: 1, changes: { status: 'ORDERED' } }]);
    const back = planCustomerOrderImport([stored({ status: 'ORDERED' })], [row({ status: 'TO_ORDER' })]);
    expect(back.toUpdate).toEqual([]);
    expect(back.unchanged).toBe(1);
  });
  it('treats BAGGED and ALLOCATED as the same status', () => {
    expect(planCustomerOrderImport([stored({ status: 'BAGGED' })], [row({ status: 'ALLOCATED' })])).toMatchObject({ toUpdate: [], unchanged: 1 });
    expect(planCustomerOrderImport([stored({ status: 'ALLOCATED' })], [row({ status: 'BAGGED' })])).toMatchObject({ toUpdate: [], unchanged: 1 });
  });
  it('takes new serials, notes, refs and refinery, but an empty cell never clears a stored value', () => {
    const s = stored({ serials: 'S1', notes: 'old', supplierRef: 'PO1', refinery: 'Perth' });
    expect(planCustomerOrderImport([s], [row()])).toMatchObject({ toUpdate: [], unchanged: 1 });
    expect(planCustomerOrderImport([s], [row({ serials: '  ', notes: '' })]).unchanged).toBe(1);
    expect(planCustomerOrderImport([s], [row({ serials: ' S1 ', notes: 'new', supplierRef: 'PO2', refinery: 'Umicore' })]).toUpdate).toEqual([
      { id: 1, changes: { notes: 'new', supplierRef: 'PO2', refinery: 'Umicore' } },
    ]);
  });
  it('updates the date when the sheet has one that differs, and sets missing but never clears it', () => {
    expect(planCustomerOrderImport([stored({ orderedOn: '2026-09-01' })], [row({ orderedOn: '2026-09-28' })]).toUpdate[0]?.changes).toEqual({ orderedOn: '2026-09-28' });
    expect(planCustomerOrderImport([stored({ orderedOn: '2026-09-01' })], [row()]).unchanged).toBe(1);
    expect(planCustomerOrderImport([stored()], [row({ missing: true })]).toUpdate[0]?.changes).toEqual({ missing: true });
    expect(planCustomerOrderImport([stored({ missing: true })], [row()]).unchanged).toBe(1);
  });

  describe('statusOnly', () => {
    it('ignores text and date differences', () => {
      const plan = planCustomerOrderImport(
        [stored({ orderedOn: '2026-09-01' })],
        [row({ notes: 'n', serials: 'S9', supplierRef: 'PO', refinery: 'Umicore', orderedOn: '2026-09-28' })],
        { fields: 'statusOnly' },
      );
      expect(plan).toMatchObject({ toUpdate: [], unchanged: 1 });
    });
    it('moves status forward and sets missing only', () => {
      const plan = planCustomerOrderImport(
        [stored({ status: 'ALLOCATED' })],
        [row({ status: 'COLLECTED', notes: 'n', missing: true })],
        { fields: 'statusOnly' },
      );
      expect(plan.toUpdate).toEqual([{ id: 1, changes: { status: 'COLLECTED', missing: true } }]);
    });
    it('still adds new items in full', () => {
      expect(planCustomerOrderImport([], [row({ notes: 'n' })], { fields: 'statusOnly' }).toAdd[0]?.notes).toBe('n');
    });
    it('matches a differently spelled client by branch, reference, product and quantity', () => {
      const plan = planCustomerOrderImport([stored({ client: 'J Smith' })], [row({ client: 'John A Smith', status: 'COLLECTED' })], { fields: 'statusOnly' });
      expect(plan).toMatchObject({ toAdd: [], toUpdate: [{ id: 1, changes: { status: 'COLLECTED' } }] });
    });
    it('prefers an exact client match and never reuses an item', () => {
      const plan = planCustomerOrderImport(
        [stored({ id: 1, client: 'J Smith' }), stored({ id: 2, client: 'John A Smith' })],
        [row({ client: 'John A Smith' }), row({ client: 'Someone Else' }), row({ client: 'Third' })],
        { fields: 'statusOnly' },
      );
      expect(plan.unchanged).toBe(2);
      expect(plan.toAdd).toHaveLength(1);
    });
    it('does not match loosely without a reference, nor on the paste route', () => {
      expect(planCustomerOrderImport([stored({ client: 'B', reference: null })], [row({ reference: null })], { fields: 'statusOnly' }).toAdd).toHaveLength(1);
      expect(planCustomerOrderImport([stored({ client: 'B' })], [row()]).toAdd).toHaveLength(1);
    });
  });
});

describe('ImportCustomerOrdersRequestSchema', () => {
  it('rejects a paste over the row cap and accepts one at the cap', () => {
    const paste = (rows: number) => ({ metal: 'GOLD', text: Array(rows).fill('x').join('\n') });
    expect(ImportCustomerOrdersRequestSchema.safeParse(paste(CUSTOMER_ORDERS_MAX_ROWS)).success).toBe(true);
    expect(ImportCustomerOrdersRequestSchema.safeParse(paste(CUSTOMER_ORDERS_MAX_ROWS + 1)).success).toBe(false);
  });
});

describe('shared order statuses', () => {
  it('offers Allocated once, stored as BAGGED', () => {
    const labels = CUSTOMER_ORDER_STATUS_CHOICES.map((s) => CUSTOMER_ORDER_STATUS_LABELS[s]);
    expect(labels).toEqual(['Need ordering', 'Ordered', 'In transit', 'Delivered', 'Allocated', 'Collected']);
    expect(CUSTOMER_ORDER_STATUS_CHOICES).toContain('BAGGED');
    expect(shownOrderStatus('ALLOCATED')).toBe('BAGGED');
    expect(shownOrderStatus('BAGGED')).toBe('BAGGED');
  });

  it('reads the new names from a pasted sheet', () => {
    const { rows, issues } = parseCustomerOrdersPaste(
      'BRANCH\tClient\tQTY\tProduct\tSTATUS\nDU\tA Client\t1\t1oz bar\tAllocated\nDU\tB Client\t1\t1oz bar\tNeed ordering',
      null,
    );
    expect(issues).toEqual([]);
    expect(rows.map((r) => r.status)).toEqual(['BAGGED', 'TO_ORDER']);
  });
});
