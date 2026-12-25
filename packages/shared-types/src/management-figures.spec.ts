import { describe, expect, it } from 'vitest';
import {
  conversionRate,
  managementFiguresCsv,
  ManagementFiguresQuerySchema,
  type ManagementFigure,
} from './management-figures.schema';

const figure = (label: string, over: Partial<ManagementFigure> = {}): ManagementFigure => ({
  label,
  trades: 2,
  pieces: 3,
  sales: 1000.005,
  profit: -12.3456,
  margin: 0.01234,
  quotes: 4,
  converted: 1,
  open: 1,
  ...over,
});

describe('management figures', () => {
  it('accepts a real month or none, and refuses anything else', () => {
    expect(ManagementFiguresQuerySchema.parse({})).toEqual({});
    expect(ManagementFiguresQuerySchema.parse({ month: '2026-12' })).toEqual({ month: '2026-12' });
    for (const month of ['2026-13', '2026-1', '12-2026', '2026-12-01', '']) {
      expect(ManagementFiguresQuerySchema.safeParse({ month }).success).toBe(false);
    }
  });

  it('has no conversion without quotes', () => {
    expect(conversionRate({ quotes: 0, converted: 0 })).toBeNull();
  });

  it('writes one row for the total and one per name, with numbers left as numbers', () => {
    const csv = managementFiguresCsv({
      month: '2026-12',
      total: figure('All'),
      byBranch: [figure('Dublin', { margin: null, quotes: 0, converted: 0, open: 0 })],
      byProduct: [],
      byPerson: [figure('=HYPERLINK("x","y")')],
    });
    const lines = csv.split('\r\n');
    expect(lines).toHaveLength(4);
    expect(lines[1]).toBe('2026-12,Total,All,2,3,1000.01,-12.35,1.2,4,1,1,25');
    expect(lines[2]).toBe('2026-12,Branch,Dublin,2,3,1000.01,-12.35,,0,0,0,');
    // The name cannot run as a formula when the file is opened.
    expect(lines[3]).toContain(`,Person,"'=HYPERLINK(""x"",""y"")",`);
  });
});
