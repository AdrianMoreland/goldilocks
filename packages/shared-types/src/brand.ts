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

/**
 * The Merrion Gold company mark: the one drawing the app shows (the web Logo) and the PDF header draws. A 64 by 64
 * unit box, stroked in the brand's own gold; the ring is a circle of radius 11.5 at the centre.
 */
export const BRAND_MARK = {
  box: 64,
  path: 'M32.000,1.000L60.640,20.137M43.863,3.360L63.000,32.000M53.920,10.080L60.640,43.863M60.640,20.137L53.920,53.920M63.000,32.000L43.863,60.640M60.640,43.863L32.000,63.000M53.920,53.920L20.137,60.640M43.863,60.640L10.080,53.920M32.000,63.000L3.360,43.863M20.137,60.640L1.000,32.000M10.080,53.920L3.360,20.137M3.360,43.863L10.080,10.080M1.000,32.000L20.137,3.360M3.360,20.137L32.000,1.000M10.080,10.080L43.863,3.360M20.137,3.360L53.920,10.080M38.048,1.596L62.404,25.952M49.223,6.224L62.404,38.048M57.776,14.777L57.776,49.223M62.404,25.952L49.223,57.776M62.404,38.048L38.048,62.404M57.776,49.223L25.952,62.404M49.223,57.776L14.777,57.776M38.048,62.404L6.224,49.223M25.952,62.404L1.596,38.048M14.777,57.776L1.596,25.952M6.224,49.223L6.224,14.777M1.596,38.048L14.777,6.224M1.596,25.952L25.952,1.596M6.224,14.777L38.048,1.596M14.777,6.224L49.223,6.224M25.952,1.596L57.776,14.777M33.602,7.552L52.371,45.611M39.875,8.800L48.154,50.420M45.611,11.629L42.836,53.973M50.420,15.846L36.780,56.029M53.973,21.164L30.398,56.448M56.029,27.220L24.125,55.200M56.448,33.602L18.389,52.371M55.200,39.875L13.580,48.154M52.371,45.611L10.027,42.836M48.154,50.420L7.971,36.780M42.836,53.973L7.552,30.398M36.780,56.029L8.800,24.125M30.398,56.448L11.629,18.389M24.125,55.200L15.846,13.580M18.389,52.371L21.164,10.027M13.580,48.154L27.220,7.971M10.027,42.836L33.602,7.552M7.971,36.780L39.875,8.800M7.552,30.398L45.611,11.629M8.800,24.125L50.420,15.846M11.629,18.389L53.973,21.164M15.846,13.580L56.029,27.220M21.164,10.027L56.448,33.602M27.220,7.971L55.200,39.875',
  strokeWidth: 1.25,
  ring: { cx: 32, cy: 32, r: 11.5, strokeWidth: 3 },
  color: '#BB9765',
} as const;
