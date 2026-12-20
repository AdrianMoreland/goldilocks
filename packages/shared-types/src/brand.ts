/**
 * The Merrion Gold look for every generated customer document (F-57). One place for colours, sizes and the company
 * record, so no document hard-codes a company line or a colour. Corrected invoices are not restyled: they keep the
 * Business Central invoice's own look.
 */
export const BRAND = {
  colors: {
    ink: '#18181B',
    muted: '#71717A',
    line: '#E4E4E7',
    /** Header band, taken from the issued invoice. */
    band: '#323332',
    panel: '#F5F6F7',
    /** The logo's tan, for rules and fills. Always carries dark ink, never white text. */
    gold: '#B89664',
    /** Gold as text or thin lines on white. */
    goldText: '#8F6A2E',
    gain: '#16A34A',
    loss: '#DC2626',
  },
  /** Points. A4 with a 36 pt (12.7 mm) margin. */
  page: { width: 595.28, height: 841.89, margin: 36 },
  sizes: { title: 20, section: 8, body: 9, table: 8.5, footer: 7.5 },
} as const;

export interface CompanyRecord {
  legalName: string;
  tradingName: string;
  /** Address in print order, one entry per line. */
  address: readonly string[];
  /** One format everywhere: the invoice's. */
  phone: string;
  /** Not supplied yet; shown only when set. */
  email: string | null;
  website: string;
  companyNumber: string | null;
  vatNumber: string | null;
}

export const COMPANY: CompanyRecord = {
  legalName: 'Merrion Gold Limited',
  tradingName: 'Merrion Gold',
  address: ['Basement Level -2', 'Connaught House', '1 Burlington Road', 'Dublin D04 C5Y6'],
  phone: '+353 1 254 7901',
  email: null,
  website: 'www.merriongold.ie',
  companyNumber: null,
  vatNumber: null,
};

export function companyAddressLines(): string[] {
  return [...COMPANY.address];
}
