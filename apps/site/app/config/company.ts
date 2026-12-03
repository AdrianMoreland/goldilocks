// Company facts shown on every page. One place, so a phone number or a company number cannot differ between
// pages (docs/site-migration/current-site-audit.md, section 4).
export const COMPANY = {
  name: "Merrion Gold",
  legalName: "Merrion Gold Ltd",
  companyNumber: "537361",
  lei: "635400GUYAUTIUK88B49",
  phone: { display: "01 254 7901", tel: "+35312547901" },
  whatsapp: { display: "085 275 1841", href: "https://wa.me/353852751841" },
  email: "info@merriongold.ie",
  vaultsUrl: "https://www.merrionvaults.ie",
} as const;

// PLACEHOLDER: real values before launch
export const BANK = {
  accountName: "Merrion Gold Ltd Client Account",
  iban: "IE00 AAAA 0000 0000 0000 00",
  bic: "AAAAIE2D",
} as const;

/** The collection branches. Barcelona (BC) stays hidden until the Spanish site. */
export const BRANCH_CODES = ["DU", "BL", "CO"] as const;
export type BranchCode = (typeof BRANCH_CODES)[number];

export interface BranchHours {
  /** Days the office is open, 0 = Sunday ... 6 = Saturday. */
  days: readonly number[];
  /** Local (Irish) time, hh:mm. */
  open: string;
  close: string;
}

export interface Branch {
  code: BranchCode;
  /** Full name, for the collection choice: "Dublin, Burlington Road". */
  name: string;
  /** Short name, for stock badges: "In stock · Dublin". */
  shortName: string;
  address: string;
  hours: BranchHours;
  /** Business days between the request and the earliest collection of an item already in this branch. */
  collectionLeadDays: number;
}

const WEEKDAYS = [1, 2, 3, 4, 5] as const;

// PLACEHOLDER: real addresses, hours and lead days before launch
export const BRANCHES: readonly Branch[] = [
  {
    code: "DU",
    name: "Dublin, Burlington Road",
    shortName: "Dublin",
    address: "1 Placeholder House, Burlington Road, Dublin 4",
    hours: { days: WEEKDAYS, open: "09:30", close: "17:00" },
    collectionLeadDays: 1,
  },
  {
    code: "BL",
    name: "Dublin, Blanchardstown",
    shortName: "Blanchardstown",
    address: "Unit 1, Placeholder Centre, Blanchardstown, Dublin 15",
    hours: { days: WEEKDAYS, open: "09:30", close: "17:00" },
    collectionLeadDays: 1,
  },
  {
    code: "CO",
    name: "Cork",
    shortName: "Cork",
    address: "1 Placeholder Quay, Cork",
    hours: { days: WEEKDAYS, open: "09:30", close: "17:00" },
    collectionLeadDays: 1,
  },
] as const;

// PLACEHOLDER: business days to move stock from one branch to another (both directions).
const TRANSFER_DAYS: Record<string, number> = { "DU-BL": 1, "DU-CO": 2, "BL-CO": 2 };

/** Business days to move an item between two branches; 0 for the same branch. */
export function transferDays(from: BranchCode, to: BranchCode): number {
  if (from === to) return 0;
  const key = BRANCH_CODES.indexOf(from) < BRANCH_CODES.indexOf(to) ? `${from}-${to}` : `${to}-${from}`;
  return TRANSFER_DAYS[key] ?? 2;
}

/** Supplier orders: the range quoted to customers, in days. */
export const SUPPLIER_ORDER_DAYS = { min: 7, max: 10 } as const;

export const getBranch = (code: string): Branch | undefined => BRANCHES.find((b) => b.code === code);

export const isBranchCode = (value: unknown): value is BranchCode => typeof value === "string" && (BRANCH_CODES as readonly string[]).includes(value);
