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

export type BranchId = "dublin" | "cork";

export interface BranchHours {
  /** Days the office is open, 0 = Sunday ... 6 = Saturday. */
  days: readonly number[];
  /** Local (Irish) time, hh:mm. */
  open: string;
  close: string;
}

export interface Branch {
  id: BranchId;
  name: string;
  address: string;
  hours: BranchHours;
  /** Business days between the request and the earliest collection (weekends skipped). */
  collectionLeadDays: number;
}

// PLACEHOLDER: real values before launch
export const BRANCHES: readonly Branch[] = [
  {
    id: "dublin",
    name: "Dublin",
    address: "1 Placeholder Street, Dublin 2",
    hours: { days: [1, 2, 3, 4, 5], open: "09:30", close: "17:00" },
    collectionLeadDays: 2,
  },
  {
    id: "cork",
    name: "Cork",
    address: "1 Placeholder Quay, Cork",
    hours: { days: [1, 2, 3, 4, 5], open: "09:30", close: "17:00" },
    collectionLeadDays: 3,
  },
] as const;

export const getBranch = (id: string): Branch | undefined => BRANCHES.find((b) => b.id === id);
