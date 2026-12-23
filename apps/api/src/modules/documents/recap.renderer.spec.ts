import { runInNewContext } from 'node:vm';
import { computeHoldings, type RecapReady } from '@goldilocks/shared-types';
import {
    PDFArray,
    PDFDict,
    PDFDocument,
    PDFHexString,
    PDFName,
    PDFString,
} from 'pdf-lib';
import { renderRecap } from './recap.renderer';
import { pageText, readPdf } from './testing/pdf-read';

const draft: RecapReady = {
    kind: 'RECAP',
    customerId: 5,
    invoiceRefs: ['INV-TEST-1', 'INV-TEST-2'],
    currency: 'EUR',
    spot: '39.47',
    date: '2026-12-21',
    lots: [
        {
            invoiceRef: 'INV-TEST-1',
            name: 'Silver Bar 100oz',
            metal: 'SILVER',
            fineOz: '100',
            cost: '3900',
            serials: [],
            refinery: '',
        },
        {
            invoiceRef: 'INV-TEST-2',
            name: 'Silver Bar 200oz',
            metal: 'SILVER',
            fineOz: '200',
            cost: '8550.50',
            serials: [],
            refinery: '',
        },
    ],
};

const text = (o: unknown) =>
    o instanceof PDFString || o instanceof PDFHexString
        ? o.decodeText()
        : String(o);

/** Every form field of the PDF: its name, stored value and calculate script, read back from the file. */
async function fieldsOf(bytes: Uint8Array) {
    const pdf = await PDFDocument.load(bytes);
    const acro = pdf.catalog.lookup(PDFName.of('AcroForm'), PDFDict);
    const refs = acro.lookup(PDFName.of('Fields'), PDFArray).asArray();
    return refs.map((r) => {
        const d = pdf.context.lookup(r, PDFDict);
        const c = d
            .lookupMaybe(PDFName.of('AA'), PDFDict)
            ?.lookupMaybe(PDFName.of('C'), PDFDict);
        return {
            name: text(d.get(PDFName.of('T'))),
            value: text(d.get(PDFName.of('V'))),
            js: c ? text(c.get(PDFName.of('JS'))) : null,
        };
    });
}

/** Runs a calculate script the way a reader does: `this` has getField, `event` is the field being calculated. */
function runScript(js: string, spot: string): string {
    const event = { value: '', target: { textColor: null } };
    const doc = { getField: () => ({ value: spot }) };
    runInNewContext(
        `(function(){${js}}).call(doc)`,
        { doc, event, String, Math, parseFloat, isNaN },
        { timeout: 1000 },
    );
    return event.value;
}

describe('renderRecap', () => {
    it('prints the customer, the lots and the static values at the generation spot', async () => {
        const bytes = await renderRecap(draft, 'Example Customer Ltd');
        const page = readPdf(bytes).pages[0];
        expect(readPdf(bytes).pages).toHaveLength(1);
        const t = pageText(page);
        expect(t).toContain('Holdings recap');
        expect(t).toContain('Example Customer Ltd');
        expect(t).toContain('INV-TEST-1');
        expect(t).toContain('Silver Bar 200oz');
        expect(t).toContain('EUR');
    });

    it('stores the static fallback in every field, at the spot typed at generation', async () => {
        const fields = await fieldsOf(
            await renderRecap(draft, 'Example Customer Ltd'),
        );
        const by = Object.fromEntries(fields.map((f) => [f.name, f.value]));
        expect(by.spot).toBe('39.47');
        expect(by.tot_val).toBe('11,841.00'); // 300 x 39.47
        expect(by.tot_gain).toBe('');
        expect(by.tot_loss).toBe('-609.50');
        expect(by.lot1_val).toBe('3,947.00');
    });

    it('calculates in the reader exactly what computeHoldings calculates', async () => {
        const fields = await fieldsOf(
            await renderRecap(draft, 'Example Customer Ltd'),
        );
        const calc = fields.filter((f) => f.js);
        expect(calc.map((f) => f.name)).toEqual(
            expect.arrayContaining([
                'lot1_val',
                'lot1_gain',
                'lot2_val',
                'lot2_gain',
                'tot_val',
                'tot_gain',
                'tot_pct',
                'average_note',
            ]),
        );
        const lots = draft.lots.map((l) => ({ oz: l.fineOz, cost: l.cost }));
        for (const spot of [
            '39,47',
            'EUR45.10',
            '1,234.50',
            '3,462',
            '3.462,33',
            '3462.33.1',
            '41.505',
            '',
            '-5',
            '0',
            'abc',
        ]) {
            const r = computeHoldings(lots, spot);
            const expected: Record<string, string> = r
                ? {
                      lot1_val: r.lots[0].value,
                      lot1_gain: r.lots[0].gain,
                      lot2_val: r.lots[1].value,
                      lot2_gain: r.lots[1].gain,
                      tot_val: r.totalValue,
                      ...(r.totalGain.startsWith('-')
                          ? {
                                tot_loss: r.totalGain,
                                tot_pct_loss: r.totalGainPct,
                            }
                          : { tot_gain: r.totalGain, tot_pct: r.totalGainPct }),
                      sum_value: r.totalValue,
                      sum_gain: r.totalGain,
                      average_note: r.averageNote,
                  }
                : {};
            for (const f of calc)
                expect([spot, f.name, runScript(f.js as string, spot)]).toEqual(
                    [spot, f.name, expected[f.name] ?? ''],
                );
        }
    });

    it('matches computeHoldings to the cent for awkward weights and many spots', async () => {
        const awkward: RecapReady = {
            ...draft,
            lots: ['2', '1', '0.642951', '3.214753', '0.333333'].map(
                (fineOz, i) => ({
                    ...draft.lots[0],
                    name: `Coin ${i}`,
                    fineOz,
                    cost: `${1000 * (i + 1)}.55`,
                }),
            ),
        };
        const calc = (await fieldsOf(await renderRecap(awkward, 'A'))).filter(
            (f) => f.js,
        );
        const js = (name: string) =>
            calc.find((f) => f.name === name)?.js as string;
        const lots = awkward.lots.map((l) => ({ oz: l.fineOz, cost: l.cost }));
        const amount = (t: string) =>
            Math.round(Number(t.replace(/,/g, '')) * 100);
        for (let n = 0; n < 60; n++) {
            const spot = (2000 + n * 37.13).toFixed(2);
            const r = computeHoldings(lots, spot);
            const values = lots.map((_, i) =>
                runScript(js(`lot${i + 1}_val`), spot),
            );
            expect(values).toEqual(r?.lots.map((l) => l.value));
            expect(runScript(js('sum_value'), spot)).toBe(r?.totalValue);
            expect(runScript(js('sum_gain'), spot)).toBe(r?.totalGain);
            expect(runScript(js('average_note'), spot)).toBe(r?.averageNote);
            expect(values.reduce((a, v) => a + amount(v), 0)).toBe(
                amount(r?.totalValue ?? ''),
            );
        }
    });

    it('keeps the script text intact: backslashes and brackets survive the PDF string', async () => {
        const fields = await fieldsOf(
            await renderRecap(draft, 'Example Customer Ltd'),
        );
        for (const f of fields.filter((x) => x.js))
            expect(f.js).toContain('\\B');
    });
});

describe('renderRecap one row per bar', () => {
    const bars = (n: number): RecapReady => ({
        ...draft,
        lots: [
            {
                ...draft.lots[0],
                qty: n,
                serials: Array.from(
                    { length: n },
                    (_, i) => `SN${String(i + 1).padStart(5, '0')}`,
                ),
            },
        ],
    });

    it('prints each bar with its serial on the first page and no separate register', async () => {
        const bytes = await renderRecap(bars(3), 'Example Customer Ltd');
        const out = readPdf(bytes);
        expect(out.pages).toHaveLength(1);
        const t = pageText(out.pages[0]);
        for (const s of ['SERIAL', 'SN00001', 'SN00002', 'SN00003'])
            expect(t).toContain(s);
        expect(t).not.toContain('BAR REGISTER');
        const by = Object.fromEntries(
            (await fieldsOf(bytes)).map((f) => [f.name, f.value]),
        );
        expect(by.lot3_val).toBe('1,315.67'); // 100 / 3 oz x 39.47
        expect(by.tot_val).toBe('3,947.01'); // the three printed rows added up
    });

    it('continues onto more pages, with working fields on each and no row lost', async () => {
        const bytes = await renderRecap(bars(90), 'Example Customer Ltd');
        const out = readPdf(bytes);
        expect(out.pages.length).toBeGreaterThan(1);
        const all = out.pages.map(pageText).join(' ');
        for (const s of ['SN00001', 'SN00045', 'SN00090', 'Total'])
            expect(all).toContain(s);
        expect(pageText(out.pages[1])).toContain('PURCHASES (CONTINUED)');
        const pdf = await PDFDocument.load(bytes);
        for (const page of pdf.getPages())
            expect(page.node.Annots()?.size()).toBeGreaterThan(0);
        expect(
            (await fieldsOf(bytes)).filter((f) => f.name.endsWith('_val')),
        ).toHaveLength(91); // 90 rows and the total
    }, 30_000); // renders several pages and reads them back: over the 5 s default on a busy CI machine

    it('prints coins as one row per purchase with their number, and graphs each purchase', async () => {
        const coins: RecapReady = {
            ...draft,
            lots: [
                {
                    ...draft.lots[0],
                    name: '1oz Silver Philharmonic',
                    qty: 500,
                    serials: [],
                },
            ],
        };
        const bytes = await renderRecap(coins, 'Example Customer Ltd');
        const t = pageText(readPdf(bytes).pages[0]);
        expect(t).toContain('500 x 1oz Silver Philharmonic');
        expect(t).toContain('PRICE PAID PER OUNCE, BY PURCHASE');
        expect(t).toContain('500 items');
        expect(
            (await fieldsOf(bytes)).filter((f) => f.name.endsWith('_val')),
        ).toHaveLength(2); // one row and the total
    });
});
