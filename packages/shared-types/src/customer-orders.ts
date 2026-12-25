import { parseQuantity, parseTsv, type ParseIssue } from './stocktake';
import type { StockMetal } from './stocktake-physical';

/**
 * Where an item for a customer is in its life. TO_ORDER (paid, not yet ordered from the supplier), ORDERED and
 * IN_TRANSIT are not in the branch yet.
 * DELIVERED is here but not yet in the customer safe; BAGGED is in it and is shown as Allocated (rows stored as
 * ALLOCATED mean the same). COLLECTED has left with the customer.
 * Collection is never inferred from one source: the evidence log records where each claim came from.
 */
export const CUSTOMER_ORDER_STATUSES = ['TO_ORDER', 'ORDERED', 'IN_TRANSIT', 'DELIVERED', 'BAGGED', 'ALLOCATED', 'COLLECTED'] as const;
export type CustomerOrderStatus = (typeof CUSTOMER_ORDER_STATUSES)[number];

export const CUSTOMER_ORDER_STATUS_LABELS: Record<CustomerOrderStatus, string> = {
  TO_ORDER: 'Need ordering',
  ORDERED: 'Ordered',
  IN_TRANSIT: 'In transit',
  DELIVERED: 'Delivered',
  BAGGED: 'Allocated',
  ALLOCATED: 'Allocated',
  COLLECTED: 'Collected',
};

/** The statuses people choose from and filter by. ALLOCATED is left out: it reads the same as BAGGED. */
export const CUSTOMER_ORDER_STATUS_CHOICES = CUSTOMER_ORDER_STATUSES.filter((s) => s !== 'ALLOCATED');

/** The choice a stored status shows as. Nothing is rewritten: a row stored as ALLOCATED keeps its value. */
export function shownOrderStatus(status: CustomerOrderStatus): CustomerOrderStatus {
  return status === 'ALLOCATED' ? 'BAGGED' : status;
}

/** Physically in the branch, so still part of stock and of the customer-safe count. */
export function isPhysicallyHere(status: CustomerOrderStatus): boolean {
  return status === 'DELIVERED' || status === 'BAGGED' || status === 'ALLOCATED';
}

export const EVIDENCE_KINDS = ['TRADESHEET_COLLECTED', 'ZOHO_INVOICE', 'SIGNED_INVOICE', 'BC_RECORD', 'STAFF_NOTE'] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

export const EVIDENCE_KIND_LABELS: Record<EvidenceKind, string> = {
  TRADESHEET_COLLECTED: 'Tradesheet says collected',
  ZOHO_INVOICE: 'Zoho invoice',
  SIGNED_INVOICE: 'Signed invoice',
  BC_RECORD: 'Business Central record',
  STAFF_NOTE: 'Staff note',
};

// --- matching keys ----------------------------------------------------------------

/** "DU- G202609166", "du-g202609166 " and "DU-G202609166" are one reference. */
export function normalizeReference(raw: string | null | undefined): string {
  return (raw ?? '').toUpperCase().replace(/\s+/g, '');
}

/** Case, spacing and punctuation differences only. A different spelling ("Caulfeild") is not folded in: it is flagged. */
export function normalizeClient(raw: string | null | undefined): string {
  return (raw ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export interface TradeLineKey {
  reference: string;
  client: string;
}

export type TradeMatch<T extends TradeLineKey = TradeLineKey> =
  | { status: 'EXACT'; line: T }
  | { status: 'REVIEW'; line: T; reason: string }
  | { status: 'AMBIGUOUS'; lines: T[] }
  | { status: 'NONE' };

const wordSet = (s: string) => new Set(s.split(' ').filter(Boolean));

/**
 * Links a customer order to a tradesheet line using the reference first and the client name second. The name
 * alone never links anything. A reference match with a different name (a typo, or a different customer) is
 * returned for review, never silently accepted. The same reference on several lines is ambiguous.
 */
export function matchTradeLine<T extends TradeLineKey>(order: TradeLineKey, tradeLines: T[]): TradeMatch<T> {
  const ref = normalizeReference(order.reference);
  if (!ref) return { status: 'NONE' };
  const byRef = tradeLines.filter((t) => normalizeReference(t.reference) === ref);
  if (byRef.length === 0) return { status: 'NONE' };
  const name = normalizeClient(order.client);
  const sameName = byRef.filter((t) => normalizeClient(t.client) === name);
  if (sameName.length === 1) return { status: 'EXACT', line: sameName[0] as T };
  if (sameName.length > 1) return { status: 'AMBIGUOUS', lines: sameName };
  if (byRef.length === 1) {
    const only = byRef[0] as T;
    const a = wordSet(name);
    const shared = [...wordSet(normalizeClient(only.client))].filter((w) => a.has(w)).length;
    return {
      status: 'REVIEW',
      line: only,
      reason: shared > 0 ? 'Reference matches; the client name is spelled differently.' : 'Reference matches but the client name is different.',
    };
  }
  return { status: 'AMBIGUOUS', lines: byRef };
}

// --- importing the existing Customer Orders sheet -----------------------------------

/** Excel serial numbers (46293), ISO dates and day/month/year all appear in the existing sheets. */
export function parseSheetDate(raw: string | undefined): string | null {
  const t = (raw ?? '').trim();
  if (!t) return null;
  if (/^\d{4,6}(\.0+)?$/.test(t)) {
    const n = Math.floor(Number(t));
    if (n < 30000 || n > 80000) return null;
    return new Date(Date.UTC(1899, 11, 30) + n * 86400000).toISOString().slice(0, 10);
  }
  const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return iso[0];
  const dmy = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (dmy) {
    const year = dmy[3]!.length === 2 ? 2000 + Number(dmy[3]) : Number(dmy[3]);
    const d = new Date(Date.UTC(year, Number(dmy[2]) - 1, Number(dmy[1])));
    return d.getUTCDate() === Number(dmy[1]) ? d.toISOString().slice(0, 10) : null;
  }
  return null;
}

const STATUS_WORDS: Record<string, CustomerOrderStatus> = {
  'need ordering': 'TO_ORDER',
  'to order': 'TO_ORDER',
  'needs product': 'TO_ORDER',
  'pending supplier': 'TO_ORDER',
  ordered: 'ORDERED',
  'in transit': 'IN_TRANSIT',
  transit: 'IN_TRANSIT',
  delivered: 'DELIVERED',
  bagged: 'BAGGED',
  allocated: 'BAGGED',
  collected: 'COLLECTED',
};

export interface CustomerOrderImportRow {
  locationCode: string;
  client: string;
  reference: string | null;
  supplierRef: string | null;
  product: string;
  quantity: number;
  refinery: string | null;
  serials: string | null;
  status: CustomerOrderStatus;
  orderedOn: string | null;
  missing: boolean;
  notes: string | null;
}

const none = (v: string | undefined): string | null => {
  const t = (v ?? '').trim();
  return ['', 'n/a', 'na', '-'].includes(t.toLowerCase()) ? null : t;
};

/**
 * Reads a sheet pasted from the Customer Orders workbook. Columns are found by header (STATUS or OrderStatus,
 * Collection Status, BRANCH, Date or DATE ORDERED, Client, Reference, QTY, Product, Refinery, SERIALS,
 * ORDER NUMBER, NOTES, Missing?). A status the app does not know rejects that row instead of guessing; if
 * the sheet has no status column, `fallbackStatus` is used (for example "Not bagged" sheets are DELIVERED).
 */
export function parseCustomerOrdersPaste(
  text: string,
  fallbackStatus: CustomerOrderStatus | null,
): { rows: CustomerOrderImportRow[]; issues: ParseIssue[] } {
  const table = parseTsv(text);
  const issues: ParseIssue[] = [];
  const header = table[0];
  if (!header) return { rows: [], issues: [{ row: 0, message: 'Nothing to import.' }] };
  const idx = new Map<string, number>();
  header.forEach((h, i) => {
    const k = h.trim().toLowerCase();
    if (k && !idx.has(k)) idx.set(k, i);
  });
  const col = (...names: string[]) => names.map((n) => idx.get(n)).find((v) => v !== undefined);
  const c = {
    status: col('status', 'orderstatus', 'order status'),
    collection: col('collection status'),
    branch: col('branch'),
    date: col('date ordered', 'date'),
    client: col('client'),
    ref: col('reference'),
    qty: col('qty', 'quantity'),
    product: col('product'),
    refinery: col('refinery'),
    serials: col('serials', 'serial'),
    order: col('order number'),
    notes: col('notes'),
    missing: col('missing?', 'missing'),
  };
  if (c.client === undefined || c.qty === undefined || c.product === undefined) {
    return { rows: [], issues: [{ row: 1, message: 'Needs at least Client, QTY and Product columns.' }] };
  }
  const get = (r: string[], i: number | undefined) => (i === undefined ? undefined : r[i]);

  const rows: CustomerOrderImportRow[] = [];
  table.slice(1).forEach((r, n) => {
    const rowNo = n + 2;
    const client = none(get(r, c.client));
    const product = none(get(r, c.product));
    if (!client && !product) return;
    if (!client) return issues.push({ row: rowNo, message: 'Client is blank.' });
    if (!product) return issues.push({ row: rowNo, message: `${client}: product is blank.` });
    const qty = parseQuantity(get(r, c.qty));
    if (qty === null || !Number.isInteger(qty) || qty < 1) {
      return issues.push({ row: rowNo, message: `${client}: quantity is not a whole number above zero.` });
    }
    const branch = none(get(r, c.branch));
    if (!branch) return issues.push({ row: rowNo, message: `${client}: branch is blank.` });

    let status = fallbackStatus;
    const statusText = (get(r, c.status) ?? '').trim().toLowerCase();
    if (statusText) {
      status = STATUS_WORDS[statusText] ?? null;
      if (!status) return issues.push({ row: rowNo, message: `${client}: status "${statusText}" is not one the app knows.` });
    }
    if ((get(r, c.collection) ?? '').trim().toLowerCase() === 'collected') status = 'COLLECTED';
    if (!status) return issues.push({ row: rowNo, message: `${client}: no status on the row and none chosen.` });

    const serials = none(get(r, c.serials));
    const missingText = (get(r, c.missing) ?? '').trim().toLowerCase();
    rows.push({
      locationCode: branch.toUpperCase(),
      client,
      reference: none(get(r, c.ref)),
      supplierRef: none(get(r, c.order)),
      product,
      quantity: qty,
      refinery: none(get(r, c.refinery)),
      serials,
      status,
      orderedOn: parseSheetDate(get(r, c.date)),
      missing: ['yes', 'y', 'true', '1', 'missing'].includes(missingText),
      notes: none(get(r, c.notes)),
    });
  });
  return { rows, issues };
}

/** Order of a status in an item's life. BAGGED is the old name of ALLOCATED, so they rank the same. */
const STATUS_RANK: Record<CustomerOrderStatus, number> = {
  TO_ORDER: 0,
  ORDERED: 1,
  IN_TRANSIT: 2,
  DELIVERED: 3,
  BAGGED: 4,
  ALLOCATED: 4,
  COLLECTED: 5,
};

/** What a stored item holds that a repeat paste may change. */
export interface ExistingCustomerOrder {
  id: number;
  locationCode: string;
  client: string;
  reference: string | null;
  product: string;
  quantity: number;
  status: CustomerOrderStatus;
  serials: string | null;
  notes: string | null;
  orderedOn: string | null;
  missing: boolean;
  supplierRef: string | null;
  refinery: string | null;
}

export interface CustomerOrderChanges {
  status?: CustomerOrderStatus;
  serials?: string;
  notes?: string;
  orderedOn?: string;
  missing?: boolean;
  supplierRef?: string;
  refinery?: string;
}

/** `statusOnly`: a matched item may only have its status moved forward (and `missing` set); text and dates are left alone. */
export interface CustomerOrderPlanOptions {
  /**
   * 'statusOnly' (the workbook route): a matched item only moves its status forward, and a row whose client is
   * spelled differently still matches an item with the same branch, reference, product and quantity, because the
   * workbook names clients from the redaction map, which may hold a fuller spelling than the sheet.
   */
  fields?: 'all' | 'statusOnly';
}

/** The fields a pasted row would change on a stored item. Status only moves forward; text and the missing flag are never cleared. */
export function customerOrderChanges(
  stored: ExistingCustomerOrder,
  row: CustomerOrderImportRow,
  options: CustomerOrderPlanOptions = {},
): CustomerOrderChanges {
  const changes: CustomerOrderChanges = {};
  if (STATUS_RANK[row.status] > STATUS_RANK[stored.status]) changes.status = row.status;
  if (options.fields === 'statusOnly') {
    if (row.missing && !stored.missing) changes.missing = true;
    return changes;
  }
  for (const f of ['serials', 'notes', 'supplierRef', 'refinery'] as const) {
    const next = row[f]?.trim();
    if (next && next !== (stored[f] ?? '').trim()) changes[f] = next;
  }
  if (row.orderedOn && row.orderedOn !== stored.orderedOn) changes.orderedOn = row.orderedOn;
  // The sheet can flag an item missing; clearing the flag is a decision made in the app.
  if (row.missing && !stored.missing) changes.missing = true;
  return changes;
}

/**
 * Which pasted rows are new and which change a stored item. A row is the same as one already stored when branch,
 * client, product, quantity and reference all match; matches are paired up only as many times as the item is
 * stored, so two genuine identical orders in one paste are both kept the first time and neither added again on
 * a repeat. A matched row updates the stored item (see customerOrderChanges) or counts as unchanged.
 */
export function planCustomerOrderImport(
  existing: ExistingCustomerOrder[],
  incoming: CustomerOrderImportRow[],
  options: CustomerOrderPlanOptions = {},
): { toAdd: CustomerOrderImportRow[]; toUpdate: { id: number; changes: CustomerOrderChanges }[]; unchanged: number } {
  const key = (r: { locationCode: string; client: string; reference: string | null; product: string; quantity: number }) =>
    [r.locationCode.toUpperCase(), normalizeClient(r.client), normalizeReference(r.reference), r.product.trim().toLowerCase(), r.quantity].join('|');
  const have = new Map<string, ExistingCustomerOrder[]>();
  const push = (map: Map<string, ExistingCustomerOrder[]>, k: string, e: ExistingCustomerOrder) => {
    const bucket = map.get(k);
    if (bucket) bucket.push(e);
    else map.set(k, [e]);
  };
  for (const e of existing) push(have, key(e), e);
  // How far into each bucket we have matched: shift() would re-index a large bucket on every row.
  const next = new Map<string, number>();
  const toAdd: CustomerOrderImportRow[] = [];
  const toUpdate: { id: number; changes: CustomerOrderChanges }[] = [];
  const used = new Set<number>();
  let unchanged = 0;
  const apply = (stored: ExistingCustomerOrder, row: CustomerOrderImportRow) => {
    used.add(stored.id);
    const changes = customerOrderChanges(stored, row, options);
    if (Object.keys(changes).length > 0) toUpdate.push({ id: stored.id, changes });
    else unchanged++;
  };
  const leftover: CustomerOrderImportRow[] = [];
  for (const row of incoming) {
    const k = key(row);
    const at = next.get(k) ?? 0;
    const stored = have.get(k)?.[at];
    if (stored) next.set(k, at + 1);
    if (stored) apply(stored, row);
    else leftover.push(row);
  }
  // Second pass for the workbook route: same branch, reference, product and quantity under another spelling of the client.
  const loose = (r: { locationCode: string; reference: string | null; product: string; quantity: number }) =>
    [r.locationCode.toUpperCase(), normalizeReference(r.reference), r.product.trim().toLowerCase(), r.quantity].join('|');
  const byLoose = new Map<string, ExistingCustomerOrder[]>();
  if (options.fields === 'statusOnly') for (const e of existing) push(byLoose, loose(e), e);
  const looseNext = new Map<string, number>();
  for (const row of leftover) {
    let stored: ExistingCustomerOrder | undefined;
    if (options.fields === 'statusOnly' && normalizeReference(row.reference)) {
      const k = loose(row);
      const bucket = byLoose.get(k) ?? [];
      let at = looseNext.get(k) ?? 0;
      while (at < bucket.length && used.has(bucket[at]!.id)) at++;
      stored = bucket[at];
      looseNext.set(k, at);
    }
    if (stored) apply(stored, row);
    else toAdd.push(row);
  }
  return { toAdd, toUpdate, unchanged };
}

// --- tying orders to the stocktake --------------------------------------------------

export interface CustomerSafeLine {
  locationCode: string;
  product: string;
  quantity: number;
}

/** What the customer orders say should be physically in each branch, grouped by product text. A reference for counting, not the count. */
export function expectedCustomerStock(
  orders: { locationCode: string; product: string; quantity: number; status: CustomerOrderStatus }[],
): CustomerSafeLine[] {
  const by = new Map<string, CustomerSafeLine>();
  for (const o of orders) {
    if (!isPhysicallyHere(o.status)) continue;
    const key = `${o.locationCode.toUpperCase()}|${o.product.trim().toLowerCase()}`;
    const cur = by.get(key);
    if (cur) cur.quantity += o.quantity;
    else by.set(key, { locationCode: o.locationCode.toUpperCase(), product: o.product.trim(), quantity: o.quantity });
  }
  return [...by.values()].sort((a, b) => a.locationCode.localeCompare(b.locationCode) || a.product.localeCompare(b.product));
}

export type { StockMetal };

// --- reading a pasted tradesheet -----------------------------------------------------

export interface TradesheetLine extends TradeLineKey {
  /** Row number in the paste (1 is the header), for pointing a person back at the sheet. */
  row: number;
  quantity: number | null;
  product: string | null;
  /** The sheet's Date or Received column as an ISO date, when it is readable. */
  date: string | null;
  /** What the sheet's Collected column holds, as written. Non-empty means the sheet claims collection. */
  collected: string | null;
}

const stripHeader = (h: string) => h.trim().toLowerCase().replace(/[:?]+$/, '').trim();

/**
 * Reads one tradesheet tab pasted from Google Sheets (IE - Gold, IE - Silver, ES - Gold ...). Headers carry
 * trailing colons and differ between tabs, so they are matched loosely: Client, Reference (or Original Reference
 * is ignored), QTY, Product or Order, Date or Date Received, Collected. Quote-only rows are still read: whether
 * they matter is for the matcher and the person, not the parser. Nothing is written back to the sheet.
 */
export function parseTradesheetPaste(text: string): { lines: TradesheetLine[]; issues: ParseIssue[] } {
  const table = parseTsv(text);
  const issues: ParseIssue[] = [];
  const header = table[0];
  if (!header) return { lines: [], issues: [{ row: 0, message: 'Nothing to import.' }] };
  const idx = new Map<string, number>();
  header.forEach((h, i) => {
    const k = stripHeader(h);
    if (k && !idx.has(k)) idx.set(k, i);
  });
  const col = (...names: string[]) => names.map((n) => idx.get(n)).find((v) => v !== undefined);
  const c = {
    client: col('client'),
    ref: col('reference'),
    qty: col('qty', 'quantity'),
    product: col('product', 'order'),
    date: col('date', 'received', 'date received'),
    collected: col('collected'),
  };
  if (c.client === undefined || c.ref === undefined) {
    return { lines: [], issues: [{ row: 1, message: 'Needs a Client column and a Reference column.' }] };
  }
  const get = (r: string[], i: number | undefined) => (i === undefined ? '' : (r[i] ?? '').trim());
  const lines: TradesheetLine[] = [];
  table.slice(1).forEach((r, n) => {
    const reference = get(r, c.ref);
    const client = get(r, c.client);
    if (!reference && !client) return;
    if (!reference) return; // a row with no reference cannot be linked; it is not an error worth listing
    const qty = parseQuantity(get(r, c.qty));
    lines.push({
      row: n + 2,
      reference,
      client,
      quantity: qty !== null && Number.isInteger(qty) ? qty : null,
      product: get(r, c.product) || null,
      date: parseSheetDate(get(r, c.date)),
      collected: get(r, c.collected) || null,
    });
  });
  return { lines, issues };
}

export type LinkStatus = 'EXACT' | 'REVIEW' | 'AMBIGUOUS' | 'NONE';

export interface OrderLink {
  orderId: number;
  status: LinkStatus;
  /** Present for EXACT and REVIEW. */
  line: TradesheetLine | null;
  /** Lines to choose from when AMBIGUOUS. */
  candidates: TradesheetLine[];
  /** Why a person should look: a different name, or a quantity that disagrees with the order. */
  notes: string[];
  /** The sheet says this line was collected. Evidence for the log, never a status change. */
  sheetSaysCollected: boolean;
}

/** Matches each order against the pasted tradesheet. Reference first, then name; the name alone never links. */
export function linkOrdersToTradesheet(
  orders: { id: number; reference: string | null; client: string; quantity: number }[],
  lines: TradesheetLine[],
): OrderLink[] {
  return orders.map((o) => {
    const m = matchTradeLine({ reference: o.reference ?? '', client: o.client }, lines);
    if (m.status === 'NONE') return { orderId: o.id, status: 'NONE', line: null, candidates: [], notes: [], sheetSaysCollected: false };
    if (m.status === 'AMBIGUOUS') {
      return { orderId: o.id, status: 'AMBIGUOUS', line: null, candidates: m.lines, notes: ['The same reference is on several tradesheet lines.'], sheetSaysCollected: false };
    }
    const notes: string[] = m.status === 'REVIEW' ? [m.reason] : [];
    if (m.line.quantity !== null && m.line.quantity !== o.quantity) {
      notes.push(`Quantity differs: order ${o.quantity}, tradesheet ${m.line.quantity}.`);
    }
    return { orderId: o.id, status: m.status, line: m.line, candidates: [], notes, sheetSaysCollected: m.line.collected !== null };
  });
}
