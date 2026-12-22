import {
    BRAND,
    computeHoldings,
    recapRows,
    type HoldingsResult,
    type RecapReady,
} from '@goldilocks/shared-types';
import {
    PDFBool,
    PDFName,
    PDFString,
    StandardFonts,
    type PDFDocument,
    type PDFPage,
} from 'pdf-lib';
import { drawText, hex, wrapText } from './shell/layout';
import { createShell, type Shell } from './shell/pdf-shell';

const { margin, width: PAGE_W } = BRAND.page;
const RIGHT = PAGE_W - margin;

type Row = ReturnType<typeof recapRows<RecapReady['lots'][number]>>[number];

/**
 * Form script prefix: reads the spot field the way parseSpotInput does ("39,47", "39.47", "EUR45.10", "1,234.50";
 * empty, zero, negative or unreadable leaves the field blank) and defines the number formats.
 */
const JS_PRE =
    'var raw=String(this.getField("spot").value);var v=raw.replace(/[^0-9.,\\-]/g,"");var neg=v.indexOf("-")>=0;v=v.replace(/-/g,"");' +
    'if(v.indexOf(".")<0)v=v.replace(",",".");else v=v.replace(/,/g,"");var s=parseFloat(v);var ok=!(neg||isNaN(s)||s<=0);' +
    'function m(n,sg){var ng=n<0;var a=Math.abs(n);var p=a.toFixed(2).split(".");p[0]=p[0].replace(/\\B(?=(\\d{3})+(?!\\d))/g,",");return (ng?"-":(sg?"+":""))+p[0]+"."+p[1];}' +
    'function pc(n){return (n<0?"-":"+")+Math.abs(n).toFixed(1)+"%";}' +
    'function col(n){event.target.textColor=n<0?["RGB",0.78,0.16,0.16]:["RGB",0.09,0.53,0.24];}';
/** Tidies what is typed into the spot field when the person leaves it. */
const JS_FORMAT =
    'var v=String(event.value).replace(/[^0-9.,]/g,"");if(v.indexOf(".")<0)v=v.replace(",",".");else v=v.replace(/,/g,"");var s=parseFloat(v);event.value=isNaN(s)?"":s.toFixed(2);';

const body = (calc: string) => `${JS_PRE}if(!ok){event.value="";}else{${calc}}`;

interface CalcField {
    name: string;
    /** Calculate script. */
    js: string;
    /** The static value at the generation spot. */
    value: string;
}

/** The calculated fields and their scripts; the figures are the same ones computeHoldings returns. */
function calcFields(lots: Row[], r: HoldingsResult): CalcField[] {
    const fields: CalcField[] = [];
    lots.forEach((l, i) => {
        const oz = Number(l.fineOz);
        const cost = Number(l.cost);
        const res = r.lots[i];
        fields.push({
            name: `lot${i + 1}_val`,
            js: body(`event.value=m(${oz}*s);`),
            value: res.value,
        });
        fields.push({
            name: `lot${i + 1}_gain`,
            js: body(`var g=${oz}*s-${cost};col(g);event.value=m(g,true);`),
            value: res.gain,
        });
    });
    const oz = lots.reduce((a, l) => a + Number(l.fineOz), 0);
    const cost = lots.reduce((a, l) => a + Number(l.cost), 0);
    fields.push({
        name: 'tot_val',
        js: body(`event.value=m(${oz}*s);`),
        value: r.totalValue,
    });
    fields.push({
        name: 'tot_gain',
        js: body(`var g=${oz}*s-${cost};col(g);event.value=m(g,true);`),
        value: r.totalGain,
    });
    fields.push({
        name: 'tot_pct',
        js: body(
            `var g=${oz}*s-${cost};col(g);event.value=${cost === 0 ? '"\u2013"' : `pc(g/${cost}*100)`};`,
        ),
        value: r.totalGainPct,
    });
    fields.push({
        name: 'breakeven',
        js: body(
            `var val=${oz}*s;if(val>=${cost}){event.value="Spot is above your break-even price";}else if(val===0){event.value="\u2013";}else{event.value="Spot needs to rise "+((${cost}/val-1)*100).toFixed(1)+"% to break even";}`,
        ),
        value: r.breakEven,
    });
    return fields;
}

/** PDF literal string with the characters that would end or escape it protected. */
const lit = (t: string) =>
    PDFString.of(
        t.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)'),
    );

interface FieldSpec {
    page: PDFPage;
    name: string;
    rect: [number, number, number, number];
    value: string;
    size?: number;
    /** 2 = right-aligned. */
    align?: 0 | 2;
    js?: string;
    formatJs?: string;
}

/** Adds the text fields to their pages: static value in /V and in the appearance, calculate scripts in /AA, calculation order in /CO. */
async function addForm(shell: Shell, specs: FieldSpec[]): Promise<void> {
    const pdf: PDFDocument = shell.pdf;
    const ctx = pdf.context;
    const helv = await pdf.embedFont(StandardFonts.Helvetica);
    const all: ReturnType<typeof ctx.register>[] = [];
    const calc: ReturnType<typeof ctx.register>[] = [];
    const perPage = new Map<PDFPage, ReturnType<typeof ctx.register>[]>();
    for (const f of specs) {
        const [x1, y1, x2, y2] = f.rect;
        const w = x2 - x1;
        const h = y2 - y1;
        const size = f.size ?? 10;
        const tx =
            f.align === 2 ? w - 3 - helv.widthOfTextAtSize(f.value, size) : 3;
        const ap = ctx.flateStream(
            `/Tx BMC q BT /Helv ${size} Tf 0 g ${tx.toFixed(2)} ${((h - size) / 2 + 2).toFixed(2)} Td (${f.value.replace(/[()\\]/g, '\\$&')}) Tj ET Q EMC`,
            {
                Type: 'XObject',
                Subtype: 'Form',
                BBox: [0, 0, w, h],
                Resources: ctx.obj({ Font: { Helv: helv.ref } }),
            },
        );
        const dict: Record<string, unknown> = {
            Type: 'Annot',
            Subtype: 'Widget',
            FT: 'Tx',
            T: PDFString.of(f.name),
            Rect: f.rect,
            F: 4,
            P: f.page.ref,
            V: lit(f.value),
            DA: PDFString.of(`/Helv ${size} Tf 0 g`),
            Q: f.align ?? 0,
            // calculated fields are read-only; the spot field is the one a person edits
            Ff: f.js ? 1 : 0,
            MK: { BC: [0.8, 0.8, 0.8] },
            AP: { N: ctx.register(ap) },
        };
        const aa: Record<string, unknown> = {};
        if (f.js) aa.C = { S: 'JavaScript', JS: lit(f.js) };
        if (f.formatJs) aa.F = { S: 'JavaScript', JS: lit(f.formatJs) };
        if (Object.keys(aa).length) dict.AA = aa;
        const ref = ctx.register(ctx.obj(dict as never));
        all.push(ref);
        perPage.set(f.page, [...(perPage.get(f.page) ?? []), ref]);
        if (f.js) calc.push(ref);
    }
    pdf.catalog.set(
        PDFName.of('AcroForm'),
        ctx.register(
            ctx.obj({
                Fields: all,
                CO: calc,
                DA: PDFString.of('/Helv 0 Tf 0 g'),
                DR: ctx.obj({ Font: { Helv: helv.ref } }),
                NeedAppearances: PDFBool.False,
            }),
        ),
    );
    for (const [page, refs] of perPage)
        page.node.set(PDFName.of('Annots'), ctx.obj(refs));
}

/** Shortens text to a width with "..." when it does not fit. */
function fit(
    text: string,
    width: number,
    measure: (t: string) => number,
): string {
    if (measure(text) <= width) return text;
    let t = text;
    while (t.length > 1 && measure(`${t}...`) > width) t = t.slice(0, -1);
    return `${t.trimEnd()}...`;
}

const fmtDate = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-IE', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
    });
};

/** Rows stop here, above the footer and the note on page one. */
const ROWS_BOTTOM = 96;

/**
 * Holdings recap with an editable spot field and one row per bar, on as many pages as the rows need. Every figure is
 * printed at the spot typed when it was made (so a reader that runs no form scripts still prints correct numbers);
 * readers that do run them recalculate when the spot is changed.
 */
export async function renderRecap(
    draft: RecapReady,
    customerName: string,
): Promise<Uint8Array> {
    const rows = recapRows(draft.lots);
    const result = computeHoldings(
        rows.map((l) => ({ oz: l.fineOz, cost: l.cost })),
        draft.spot,
    );
    if (!result) throw new Error('Spot price is not usable');

    const shell = await createShell({
        title: 'Holdings recap',
        subtitle: `${customerName} · ${fmtDate(draft.date)} · all figures in ${draft.currency}`,
        documentName: 'Holdings recap',
        kind: 'RECAP',
        style: 'band',
    });
    const start = shell.addPage();
    let page = start.page;
    const { cursorY } = start;
    const { fonts } = shell;
    const T = (
        t: string,
        x: number,
        y: number,
        o: {
            size?: number;
            weight?: 'regular' | 'semibold' | 'bold';
            color?: string;
            align?: 'left' | 'right';
        } = {},
    ) =>
        drawText(page, t, {
            font: fonts.pick(t, o.weight ?? 'regular'),
            size: o.size ?? BRAND.sizes.body,
            color: o.color ?? BRAND.colors.ink,
            x,
            y,
            align: o.align,
        });
    const label = (t: string, x: number, y: number) =>
        T(t.toUpperCase(), x, y, {
            size: BRAND.sizes.section,
            weight: 'semibold',
            color: BRAND.colors.goldText,
        });

    const specs: FieldSpec[] = [];
    const calc = calcFields(rows, result);
    const cf = (name: string) => calc.find((c) => c.name === name) as CalcField;
    const calcSpec = (
        name: string,
        rect: FieldSpec['rect'],
        size: number,
        align: 0 | 2 = 0,
    ): FieldSpec => ({
        page,
        name,
        rect,
        size,
        align,
        value: cf(name).value,
        js: cf(name).js,
    });

    // spot input
    let y = cursorY;
    const metals = new Set(draft.lots.map((l) => l.metal));
    const metal = metals.size === 1 ? `${draft.lots[0]?.metal} ` : '';
    label(`${metal}Spot price per troy oz (${draft.currency})`, margin, y);
    specs.push({
        page,
        name: 'spot',
        rect: [margin, y - 26, margin + 110, y - 8],
        value: draft.spot,
        size: 11,
        formatJs: JS_FORMAT,
    });
    T(
        'Type today\u2019s spot, then press Tab: the figures below update.',
        margin + 124,
        y - 21,
        {
            size: 7.5,
            color: BRAND.colors.muted,
        },
    );

    // headline tiles
    y -= 62;
    label('Value today', margin, y);
    label('Gain / loss', margin + 190, y);
    label('Gain / loss %', margin + 360, y);
    specs.push(calcSpec('tot_val', [margin, y - 26, margin + 170, y - 6], 13));
    specs.push(
        calcSpec('tot_gain', [margin + 190, y - 26, margin + 340, y - 6], 13),
    );
    specs.push(
        calcSpec('tot_pct', [margin + 360, y - 26, margin + 470, y - 6], 13),
    );
    y -= 50;
    specs.push(calcSpec('breakeven', [margin, y - 4, margin + 330, y + 12], 9));

    // purchases, one row per bar
    y -= 34;
    const cols = {
        refiner: margin + 58,
        serial: margin + 112,
        product: margin + 200,
        oz: RIGHT - 190,
        cost: RIGHT - 130,
        valL: RIGHT - 126,
        valR: RIGHT - 66,
        gainL: RIGHT - 62,
    };
    const size = BRAND.sizes.table;
    const heading = (t: string, x: number, align?: 'right') =>
        T(t, x, y, {
            size: BRAND.sizes.section,
            weight: 'semibold',
            color: BRAND.colors.goldText,
            align,
        });
    const headings = () => {
        page.drawLine({
            start: { x: margin, y: y + 12 },
            end: { x: RIGHT, y: y + 12 },
            thickness: 0.8,
            color: hex(BRAND.colors.gold),
        });
        heading('INVOICE', margin);
        heading('REFINER', cols.refiner);
        heading('SERIAL', cols.serial);
        heading('PRODUCT', cols.product);
        heading('FINE OZ', cols.oz, 'right');
        heading('COST', cols.cost, 'right');
        heading('VALUE', cols.valR, 'right');
        heading('GAIN / LOSS', RIGHT, 'right');
        y -= 8;
    };
    /** Starts a new page when the next row would not fit. */
    const room = (height: number) => {
        if (y - height >= ROWS_BOTTOM) return;
        ({ page, cursorY: y } = shell.addPage());
        label('Purchases (continued)', margin, y);
        y -= 28;
        headings();
    };
    const cell = (text: string, x: number, width: number) => {
        const font = fonts.pick(text, 'regular');
        T(
            fit(text, width, (t) => font.widthOfTextAtSize(t, size)),
            x,
            y,
            { size },
        );
    };
    const num = (n: number) =>
        n.toLocaleString('en-IE', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        });

    headings();
    rows.forEach((l, i) => {
        // the total stays with the last row, so it never starts a page alone
        room(i === rows.length - 1 ? 42 : 20);
        y -= 20;
        page.drawLine({
            start: { x: margin, y: y - 6 },
            end: { x: RIGHT, y: y - 6 },
            thickness: 0.4,
            color: hex(BRAND.colors.line),
        });
        cell(l.invoiceRef, margin, cols.refiner - margin - 6);
        cell(l.refinery ?? '', cols.refiner, cols.serial - cols.refiner - 6);
        // a serial is never cut short while a smaller size can show all of it
        const serialWidth = cols.product - cols.serial - 6;
        const serialFont = fonts.pick(l.serial, 'regular');
        const serialSize = Math.max(
            5.5,
            Math.min(
                size,
                (size * serialWidth) /
                    (serialFont.widthOfTextAtSize(l.serial, size) || 1),
            ),
        );
        T(
            fit(l.serial, serialWidth, (t) =>
                serialFont.widthOfTextAtSize(t, serialSize),
            ),
            cols.serial,
            y,
            { size: serialSize },
        );
        cell(l.name, cols.product, cols.oz - cols.product - 38);
        T(Number(l.fineOz).toFixed(3), cols.oz, y, { size, align: 'right' });
        T(num(Number(l.cost)), cols.cost, y, { size, align: 'right' });
        specs.push(
            calcSpec(
                `lot${i + 1}_val`,
                [cols.valL, y - 4, cols.valR, y + 10],
                8,
                2,
            ),
        );
        specs.push(
            calcSpec(
                `lot${i + 1}_gain`,
                [cols.gainL, y - 4, RIGHT, y + 10],
                8,
                2,
            ),
        );
    });
    y -= 22;
    const total = { weight: 'semibold', size } as const;
    T('Total', cols.product, y, total);
    T(rows.reduce((a, l) => a + Number(l.fineOz), 0).toFixed(3), cols.oz, y, {
        ...total,
        align: 'right',
    });
    T(num(rows.reduce((a, l) => a + Number(l.cost), 0)), cols.cost, y, {
        ...total,
        align: 'right',
    });

    // notes, on page one under the table
    const first = shell.pdf.getPage(0);
    const note = `Figures are shown at the spot price of ${draft.spot} ${draft.currency} per troy oz used when this recap was made. Readers that run form scripts (Adobe Reader and similar) recalculate when you change the spot field; other readers keep these figures.`;
    wrapText(note, fonts.pick(note, 'regular'), 7, RIGHT - margin).forEach(
        (line, i) =>
            drawText(first, line, {
                font: fonts.pick(line, 'regular'),
                size: 7,
                color: BRAND.colors.muted,
                x: margin,
                y: 74 - i * 9,
            }),
    );

    await addForm(shell, specs);
    return shell.finish();
}
