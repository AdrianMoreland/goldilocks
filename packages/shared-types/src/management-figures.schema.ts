import { z } from 'zod';
import { toCsv } from './stocktake';

/** Management figures (F-24): one calendar month, by branch, product and person. Read from stored trades. */
export const ManagementFiguresQuerySchema = z.object({
  /** YYYY-MM; the current month (Dublin) when left out. */
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use the form YYYY-MM')
    .optional(),
});
export type ManagementFiguresQuery = z.infer<typeof ManagementFiguresQuerySchema>;

export interface ManagementFigure {
  label: string;
  /** Trades with money received, their pieces and their receipts. */
  trades: number;
  pieces: number;
  sales: number;
  /** Profit as stored on the tradesheet. */
  profit: number;
  /** profit ÷ receipts over paid trades that have a profit; null when there is none. */
  margin: number | null;
  /** Quote episodes (see QUOTE_LINK_DAYS), those that were paid, and those still within the window. */
  quotes: number;
  converted: number;
  open: number;
}

export interface ManagementFigures {
  month: string;
  total: ManagementFigure;
  byBranch: ManagementFigure[];
  byProduct: ManagementFigure[];
  byPerson: ManagementFigure[];
}

export const conversionRate = (f: Pick<ManagementFigure, 'quotes' | 'converted'>): number | null =>
  f.quotes > 0 ? f.converted / f.quotes : null;

const HEADERS = [
  'Month',
  'Group',
  'Name',
  'Paid trades',
  'Pieces',
  'Sales EUR',
  'Profit EUR',
  'Margin %',
  'Quotes',
  'Converted',
  'Still open',
  'Conversion %',
];

/** The month as one CSV file. Text cells that a spreadsheet would run as a formula are escaped by toCsv. */
export function managementFiguresCsv(data: ManagementFigures): string {
  const cents = (n: number) => Math.round(n * 100) / 100;
  const pct = (n: number | null) => (n === null ? '' : Math.round(n * 1000) / 10);
  const row = (group: string, f: ManagementFigure) => [
    data.month,
    group,
    f.label,
    f.trades,
    f.pieces,
    cents(f.sales),
    cents(f.profit),
    pct(f.margin),
    f.quotes,
    f.converted,
    f.open,
    pct(conversionRate(f)),
  ];
  return toCsv(HEADERS, [
    row('Total', data.total),
    ...data.byBranch.map((f) => row('Branch', f)),
    ...data.byProduct.map((f) => row('Product', f)),
    ...data.byPerson.map((f) => row('Person', f)),
  ]);
}
