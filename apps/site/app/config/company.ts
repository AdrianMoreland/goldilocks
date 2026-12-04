// Company facts shown on every page. One place, so a phone number or a company number cannot differ between
// pages (docs/site-migration/current-site-audit.md, section 4).
export const COMPANY = {
  name: "Merrion Gold",
  legalName: "Merrion Gold Ltd",
  companyNumber: "537361",
  lei: "635400GUYAUTIUK88B49",
  phone: { display: "+353 1 254 7901", tel: "+35312547901" },
  whatsapp: { display: "+353 85 275 1841", href: "https://wa.me/353852751841" },
  email: "info@merriongold.ie",
  vaultsUrl: "https://www.merrionvaults.ie",
} as const;

export interface BankAccount {
  bank: string;
  accountName: string;
  iban: string;
  bic: string;
}

// PLACEHOLDER: the real IBANs and the account name before launch. The banks and BICs are the two accounts we hold.
export const BANK_ACCOUNTS: readonly BankAccount[] = [
  { bank: "AIB", accountName: "Merrion Gold Ltd", iban: "IE00 AAAA 0000 0000 0000 00", bic: "AIBKIE2D" },
  { bank: "Bank of Ireland", accountName: "Merrion Gold Ltd", iban: "IE00 BBBB 0000 0000 0000 00", bic: "BOFIIE2D" },
];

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

// Addresses and gold office hours: merriongold.ie (/locations/, home page footer). Lead days are still a placeholder.
export const BRANCHES: readonly Branch[] = [
  {
    code: "DU",
    name: "Dublin, Burlington Road",
    shortName: "Dublin",
    address: "Connaught House, Basement Level -2, 1 Burlington Road, Dublin 4, D04 C5Y6",
    hours: { days: WEEKDAYS, open: "08:45", close: "18:00" },
    collectionLeadDays: 1,
  },
  {
    code: "BL",
    name: "Dublin, Blanchardstown",
    shortName: "Blanchardstown",
    address: "Blanchardstown Corporate Park 2, Ballycoolen, Dublin 15, D15 WVK1",
    hours: { days: WEEKDAYS, open: "08:45", close: "18:00" },
    collectionLeadDays: 1,
  },
  {
    code: "CO",
    name: "Cork",
    shortName: "Cork",
    address: "Fota Retail Park, Killacloyne, Co. Cork, T45 N208",
    hours: { days: WEEKDAYS, open: "08:45", close: "18:00" },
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

/** Supplier orders: the longest wait quoted to customers, in days (4 weeks). They can be ready sooner. */
export const SUPPLIER_ORDER_DAYS = { max: 28 } as const;

export const getBranch = (code: string): Branch | undefined => BRANCHES.find((b) => b.code === code);

export const isBranchCode = (value: unknown): value is BranchCode => typeof value === "string" && (BRANCH_CODES as readonly string[]).includes(value);
