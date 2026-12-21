import {
    BRAND,
    computeHoldings,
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

type Lot = RecapReady['lots'][number];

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
function calcFields(lots: Lot[], r: HoldingsResult): CalcField[] {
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
    name: string;
    rect: [number, number, number, number];
    value: string;
    size?: number;
    /** 2 = right-aligned. */
    align?: 0 | 2;
    js?: string;
    formatJs?: string;
}

/** Adds text fields on one page: static value in /V and in the appearance, calculate scripts in /AA, calculation order in /CO. */
async function addForm(
    shell: Shell,
    page: PDFPage,
    specs: FieldSpec[],
): Promise<void> {
    const pdf: PDFDocument = shell.pdf;
    const ctx = pdf.context;
    const helv = await pdf.embedFont(StandardFonts.Helvetica);
    const all: ReturnType<typeof ctx.register>[] = [];
    const calc: ReturnType<typeof ctx.register>[] = [];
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
            P: page.ref,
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
    page.node.set(PDFName.of('Annots'), ctx.obj(all));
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

/**
 * One-page holdings recap with an editable spot field. The page already shows every figure at the spot typed when it
 * was made (so a reader that runs no form scripts still prints correct numbers); readers that do run them recalculate
 * when the spot is changed.
 */
export async function renderRecap(
    draft: RecapReady,
    customerName: string,
): Promise<Uint8Array> {
    const result = computeHoldings(
        draft.lots.map((l) => ({ oz: l.fineOz, cost: l.cost })),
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
    const { page, cursorY } = shell.addPage();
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
    const calc = calcFields(draft.lots, result);
    const cf = (name: string) => calc.find((c) => c.name === name) as CalcField;
    const calcSpec = (
        name: string,
        rect: FieldSpec['rect'],
        size: number,
        align: 0 | 2 = 0,
    ): FieldSpec => ({
        name,
        rect,
        size,
        align,
        value: cf(name).value,
        js: cf(name).js,
    });

    // spot input
    let y = cursorY;
    label(`Spot price per troy oz (${draft.currency})`, margin, y);
    specs.push({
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

    // purchases
    y -= 34;
    const cols = {
        oz: RIGHT - 235,
        cost: RIGHT - 160,
        valL: RIGHT - 150,
        valR: RIGHT - 78,
        gainL: RIGHT - 70,
    };
    page.drawLine({
        start: { x: margin, y: y + 12 },
        end: { x: RIGHT, y: y + 12 },
        thickness: 0.8,
        color: hex(BRAND.colors.gold),
    });
    label('Invoice', margin, y);
    label('Product', margin + 78, y);
    T('FINE OZ', cols.oz, y, {
        size: BRAND.sizes.section,
        weight: 'semibold',
        color: BRAND.colors.goldText,
        align: 'right',
    });
    T('COST', cols.cost, y, {
        size: BRAND.sizes.section,
        weight: 'semibold',
        color: BRAND.colors.goldText,
        align: 'right',
    });
    label('Value', cols.valL + 30, y);
    label('Gain / loss', cols.gainL + 8, y);
    y -= 8;
    let ozTotal = 0;
    let costTotal = 0;
    draft.lots.forEach((l, i) => {
        y -= 20;
        page.drawLine({
            start: { x: margin, y: y - 6 },
            end: { x: RIGHT, y: y - 6 },
            thickness: 0.4,
            color: hex(BRAND.colors.line),
        });
        const font = fonts.pick(l.name, 'regular');
        T(
            fit(l.invoiceRef, 72, (t) =>
                font.widthOfTextAtSize(t, BRAND.sizes.table),
            ),
            margin,
            y,
            { size: BRAND.sizes.table },
        );
        T(
            fit(l.name, cols.oz - margin - 78 - 60, (t) =>
                font.widthOfTextAtSize(t, BRAND.sizes.table),
            ),
            margin + 78,
            y,
            {
                size: BRAND.sizes.table,
            },
        );
        T(Number(l.fineOz).toFixed(3), cols.oz, y, {
            size: BRAND.sizes.table,
            align: 'right',
        });
        T(
            Number(l.cost).toLocaleString('en-IE', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
            }),
            cols.cost,
            y,
            {
                size: BRAND.sizes.table,
                align: 'right',
            },
        );
        specs.push(
            calcSpec(
                `lot${i + 1}_val`,
                [cols.valL, y - 4, cols.valR, y + 10],
                9,
                2,
            ),
        );
        specs.push(
            calcSpec(
                `lot${i + 1}_gain`,
                [cols.gainL, y - 4, RIGHT, y + 10],
                9,
                2,
            ),
        );
        ozTotal += Number(l.fineOz);
        costTotal += Number(l.cost);
    });
    y -= 22;
    T('Total', margin + 78, y, { weight: 'semibold', size: BRAND.sizes.table });
    T(ozTotal.toFixed(3), cols.oz, y, {
        weight: 'semibold',
        size: BRAND.sizes.table,
        align: 'right',
    });
    T(
        costTotal.toLocaleString('en-IE', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        }),
        cols.cost,
        y,
        {
            weight: 'semibold',
            size: BRAND.sizes.table,
            align: 'right',
        },
    );

    // notes
    const note = `Figures are shown at the spot price of ${draft.spot} ${draft.currency} per troy oz used when this recap was made. Readers that run form scripts (Adobe Reader and similar) recalculate when you change the spot field; other readers keep these figures.`;
    wrapText(note, fonts.pick(note, 'regular'), 7, RIGHT - margin).forEach(
        (line, i) =>
            T(line, margin, 74 - i * 9, { size: 7, color: BRAND.colors.muted }),
    );

    await addForm(shell, page, specs);
    drawRegister(shell, draft.lots);
    return shell.finish();
}

const REGISTER_COL_W = 118;
const REGISTER_BOTTOM = 56;

/**
 * Bar register: the serial numbers printed on the invoice, listed per purchase, on as many continuation pages as
 * they need. Nothing is drawn when no lot has serials.
 */
function drawRegister(shell: Shell, lots: Lot[]): void {
    const withSerials = lots.filter((l) => l.serials.length > 0);
    if (withSerials.length === 0) return;
    const { fonts } = shell;
    const perRow = Math.max(1, Math.floor((RIGHT - margin) / REGISTER_COL_W));
    let { page, cursorY: y } = shell.addPage();
    const text = (
        t: string,
        x: number,
        yy: number,
        o: {
            size?: number;
            weight?: 'regular' | 'semibold';
            color?: string;
        } = {},
    ) =>
        drawText(page, t, {
            font: fonts.pick(t, o.weight ?? 'regular'),
            size: o.size ?? BRAND.sizes.body,
            color: o.color ?? BRAND.colors.ink,
            x,
            y: yy,
        });
    const fresh = () => {
        ({ page, cursorY: y } = shell.addPage());
        text('BAR REGISTER (CONTINUED)', margin, y, {
            size: BRAND.sizes.section,
            weight: 'semibold',
            color: BRAND.colors.goldText,
        });
        y -= 22;
    };
    text('BAR REGISTER', margin, y, {
        size: BRAND.sizes.section,
        weight: 'semibold',
        color: BRAND.colors.goldText,
    });
    y -= 14;
    text('Serial numbers as printed on the invoice.', margin, y, {
        size: 7.5,
        color: BRAND.colors.muted,
    });
    y -= 22;
    for (const lot of withSerials) {
        if (y < REGISTER_BOTTOM + 40) fresh();
        const count = lot.serials.length;
        text(
            `${lot.name} · ${lot.invoiceRef} · ${count} ${count === 1 ? 'bar' : 'bars'}`,
            margin,
            y,
            { weight: 'semibold', size: BRAND.sizes.table },
        );
        y -= 6;
        page.drawLine({
            start: { x: margin, y },
            end: { x: RIGHT, y },
            thickness: 0.4,
            color: hex(BRAND.colors.line),
        });
        y -= 14;
        lot.serials.forEach((serial, i) => {
            if (i > 0 && i % perRow === 0) y -= 13;
            if (y < REGISTER_BOTTOM) {
                fresh();
            }
            text(serial, margin + (i % perRow) * REGISTER_COL_W, y, {
                size: BRAND.sizes.table,
            });
        });
        y -= 26;
    }
}
