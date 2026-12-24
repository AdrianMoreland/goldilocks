import {
    BRAND,
    computeHoldings,
    recapRows,
    recapRowCount,
    parseSpotInput,
    isBarLine,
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

/** Form script function P: reads a typed spot exactly the way parseSpotInput does; 0 when it is not usable. */
const JS_PARSE =
    'function P(raw){var v=String(raw).replace(/[^0-9.,\\-]/g,"");if(v.indexOf("-")>=0)return 0;var d=v.lastIndexOf("."),c=v.lastIndexOf(",");' +
    'if(d>=0&&c>=0){v=d>c?v.replace(/,/g,""):v.replace(/\\./g,"").replace(",",".");}' +
    'else if(/^[1-9]\\d{0,2}((,\\d{3})+|(\\.\\d{3}){2,})$/.test(v)){v=v.replace(/[.,]/g,"");}else{v=v.replace(",",".");}' +
    'return /^\\d*\\.?\\d+$|^\\d+\\.$/.test(v)?parseFloat(v):0;}';

/** Script prefix of every calculated field: the spot, and the same rounding and number formats as computeHoldings. */
const JS_PRE =
    JS_PARSE +
    'var s=P(this.getField("spot").value);' +
    // the small addition keeps an exact half cent from being lost to floating point
    'function R(n){return n<0?-Math.floor(-n+0.5000001):Math.floor(n+0.5000001);}' +
    'function m(c,sg){var a=Math.abs(c);var w=String(Math.floor(a/100)).replace(/\\B(?=(\\d{3})+(?!\\d))/g,",");var f=String(a%100);return (c<0?"-":(sg?"+":""))+w+"."+(f.length<2?"0":"")+f;}' +
    'function T(n){var a=Math.abs(n);return Math.floor(a/10)+"."+a%10;}';
/** Tidies what is typed into the spot field when the person leaves it. */
const JS_FORMAT = `${JS_PARSE}var s=P(event.value);event.value=s>0?s.toFixed(2):"";`;

const body = (calc: string) =>
    `${JS_PRE}if(!(s>0)){event.value="";}else{${calc}}`;

interface CalcField {
    name: string;
    /** Calculate script. */
    js: string;
    /** The static value at the generation spot. */
    value: string;
}

/** Whole cents of a decimal string. */
const cents = (v: string) => Math.round(Number(v) * 100);

/**
 * The calculated fields and their scripts; the figures are the same ones computeHoldings returns. The total gain is
 * two fields in one place, green for a gain and red for a loss, with one always empty: some readers (Chrome) ignore a
 * script that changes a field's colour.
 */
function calcFields(lots: Row[], r: HoldingsResult): CalcField[] {
    const fields: CalcField[] = [];
    lots.forEach((l, i) => {
        const value = `R(${Number(l.fineOz)}*s*100)`;
        const res = r.lots[i];
        fields.push({
            name: `lot${i + 1}_val`,
            js: body(`event.value=m(${value});`),
            value: res.value,
        });
        fields.push({
            name: `lot${i + 1}_gain`,
            js: body(`event.value=m(${value}-${cents(l.cost)},true);`),
            value: res.gain,
        });
    });
    const cost = lots.reduce((a, l) => a + cents(l.cost), 0);
    // the total is the sum of the rounded rows, so the printed column adds up
    const sum = `var z=[${lots.map((l) => Number(l.fineOz)).join(',')}];var t=0;for(var i=0;i<z.length;i++)t+=R(z[i]*s*100);var g=t-${cost};`;
    const total = (name: string, calc: string, value: string) =>
        fields.push({ name, js: body(`${sum}event.value=${calc};`), value });
    const tenths = `R(g*1000/${cost})`;
    const pct =
        cost === 0 ? '"\u2013"' : `((${tenths}<0?"-":"+")+T(${tenths})+"%")`;
    const loss = r.totalGain.startsWith('-');
    total('tot_val', 'm(t)', r.totalValue);
    total('tot_gain', 'g<0?"":m(g,true)', loss ? '' : r.totalGain);
    total('tot_loss', 'g<0?m(g,true):""', loss ? r.totalGain : '');
    total('tot_pct', `g<0?"":${pct}`, loss ? '' : r.totalGainPct);
    total('tot_pct_loss', `g<0?${pct}:""`, loss ? r.totalGainPct : '');
    total('sum_value', 'm(t)', r.totalValue);
    total('sum_gain', 'm(g,true)', r.totalGain);
    total(
        'average_note',
        `g>=0?"Spot is at or above your average cost":t===0?"\u2013":"Spot needs to rise "+T(R(-g*1000/t))+"% to reach your average cost"`,
        r.averageNote,
    );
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
    bold?: boolean;
    /** Text colour, black when absent. */
    rgb?: [number, number, number];
}

/** Adds the text fields to their pages: static value in /V and in the appearance, calculate scripts in /AA, calculation order in /CO. */
async function addForm(shell: Shell, specs: FieldSpec[]): Promise<void> {
    const pdf: PDFDocument = shell.pdf;
    const ctx = pdf.context;
    const helv = await pdf.embedFont(StandardFonts.Helvetica);
    const heavy = await pdf.embedFont(StandardFonts.HelveticaBold);
    const all: ReturnType<typeof ctx.register>[] = [];
    const calc: ReturnType<typeof ctx.register>[] = [];
    const perPage = new Map<PDFPage, ReturnType<typeof ctx.register>[]>();
    for (const f of specs) {
        const [x1, y1, x2, y2] = f.rect;
        const w = x2 - x1;
        const h = y2 - y1;
        const size = f.size ?? 10;
        const face = f.bold ? heavy : helv;
        const name = f.bold ? 'HeBo' : 'Helv';
        const ink = f.rgb ? `${f.rgb.join(' ')} rg` : '0 g';
        const tx =
            f.align === 2 ? w - 3 - face.widthOfTextAtSize(f.value, size) : 3;
        const ap = ctx.flateStream(
            `/Tx BMC q BT /${name} ${size} Tf ${ink} ${tx.toFixed(2)} ${((h - size) / 2 + 2).toFixed(2)} Td (${f.value.replace(/[()\\]/g, '\\$&')}) Tj ET Q EMC`,
            {
                Type: 'XObject',
                Subtype: 'Form',
                BBox: [0, 0, w, h],
                Resources: ctx.obj({ Font: { [name]: face.ref } }),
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
            DA: PDFString.of(`/${name} ${size} Tf ${ink}`),
            Q: f.align ?? 0,
            // calculated fields are read-only; the spot field is the one a person edits
            Ff: f.js ? 1 : 0,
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
                DR: ctx.obj({ Font: { Helv: helv.ref, HeBo: heavy.ref } }),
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

/** Behind the spot price: the logo's tan, pale enough for dark ink. */
const PANEL = '#F7F0E2';
const WHITE = '#FFFFFF';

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

    const num = (n: number) =>
        n.toLocaleString('en-IE', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        });
    /** Four decimals when they say something ("0.9999"), so ounces times spot matches the value beside them. */
    const ounces = (n: number) =>
        n.toLocaleString('en-IE', {
            minimumFractionDigits: 3,
            maximumFractionDigits: 4,
        });
    const rect = (
        x: number,
        top: number,
        width: number,
        height: number,
        fill: string,
        border?: string,
    ) =>
        page.drawRectangle({
            x,
            y: top - height,
            width,
            height,
            color: hex(fill),
            ...(border ? { borderColor: hex(border), borderWidth: 1 } : {}),
        });
    const width = RIGHT - margin;
    const metals = new Set(draft.lots.map((l) => l.metal));
    const metal = metals.size === 1 ? `${draft.lots[0]?.metal} ` : '';
    const totalOz = rows.reduce((a, l) => a + Number(l.fineOz), 0);
    const totalCost = rows.reduce((a, l) => a + Number(l.cost), 0);
    const average = totalOz > 0 ? totalCost / totalOz : 0;
    const spot = Number(parseSpotInput(draft.spot));
    const spotText = spot.toLocaleString('en-IE', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 6,
    });

    // the spot price, in a gold panel that is hard to miss
    let y = cursorY + 12;
    rect(margin, y, width, 62, PANEL, BRAND.colors.gold);
    label(`${metal}Spot price (${draft.currency} / oz)`, margin + 14, y - 20);
    T(
        `Recap made at ${spotText} on ${fmtDate(draft.date)}.`,
        margin + 14,
        y - 35,
        {
            size: 8,
        },
    );
    T(
        'Type today\u2019s spot in the box, then press Tab: the figures update.',
        margin + 14,
        y - 48,
        { size: 8, color: BRAND.colors.muted },
    );
    rect(RIGHT - 164, y - 12, 150, 38, WHITE, BRAND.colors.gold);
    specs.push({
        page,
        name: 'spot',
        rect: [RIGHT - 160, y - 46, RIGHT - 18, y - 16],
        value: spotText.replace(/,/g, ''),
        size: 18,
        formatJs: JS_FORMAT,
    });

    // four figures, then the average cost line
    y -= 72;
    const gap = 8;
    const tile = (width - 3 * gap) / 4;
    const at = (i: number) => margin + i * (tile + gap);
    const bars = draft.lots.filter(isBarLine);
    const items = draft.lots.reduce(
        (a, l) => a + (isBarLine(l) ? recapRowCount(l) : (l.qty ?? 1)),
        0,
    );
    const noun = bars.length === draft.lots.length ? 'bars' : 'items';
    const tiles = [
        `${metal ? `${metal.trim().toLowerCase()} ` : ''}held`,
        'Total invested',
        'Value at spot',
        'Unrealised gain / loss',
    ];
    tiles.forEach((t, i) => {
        rect(at(i), y, tile, 66, BRAND.colors.panel);
        T(t.toUpperCase(), at(i) + 10, y - 15, {
            size: 7,
            weight: 'semibold',
            color: BRAND.colors.muted,
        });
    });
    const big = { size: 15, weight: 'bold' } as const;
    const small = { size: 7.5, color: BRAND.colors.muted };
    T(
        `${totalOz.toLocaleString('en-IE', { maximumFractionDigits: 3 })} oz`,
        at(0) + 10,
        y - 40,
        big,
    );
    T(`${items} ${noun}`, at(0) + 10, y - 57, small);
    T(num(totalCost), at(1) + 10, y - 40, big);
    T(`Average ${num(average)} / oz`, at(1) + 10, y - 57, small);
    const inTile = (i: number): FieldSpec['rect'] => [
        at(i) + 8,
        y - 47,
        at(i) + tile - 6,
        y - 25,
    ];
    const green: FieldSpec['rgb'] = [0.09, 0.53, 0.24];
    const red: FieldSpec['rgb'] = [0.78, 0.16, 0.16];
    const pctRect: FieldSpec['rect'] = [
        at(3) + 8,
        y - 62,
        at(3) + tile - 6,
        y - 50,
    ];
    specs.push(
        { ...calcSpec('tot_val', inTile(2), 15), bold: true },
        { ...calcSpec('tot_gain', inTile(3), 15), bold: true, rgb: green },
        { ...calcSpec('tot_loss', inTile(3), 15), bold: true, rgb: red },
        { ...calcSpec('tot_pct', pctRect, 8), rgb: green },
        { ...calcSpec('tot_pct_loss', pctRect, 8), rgb: red },
    );
    y -= 74;
    T('Average cost per ounce', margin, y - 12, {
        size: 8,
        weight: 'semibold',
    });
    T(`${num(average)} / oz`, margin + 104, y - 12, {
        size: 8,
    });
    specs.push(
        calcSpec('average_note', [RIGHT - 230, y - 16, RIGHT, y - 2], 8, 2),
    );
    y -= 36;

    // purchases, one row per bar
    y -= 34;
    // the three text columns share the space between the invoice number and the ounces by what they hold
    const TEXT_LEFT = margin + 58;
    const held = (l: Row) =>
        `${!isBarLine(l) && (l.qty ?? 1) > 1 ? `${l.qty} x ` : ''}${l.name}`;
    const wanted = [
        ['PRODUCT', ...rows.map(held)],
        ['REFINERY / MINT', ...rows.map((l) => l.refinery ?? '')],
        ['SERIAL', ...rows.map((l) => l.serial)],
    ].map(([title = '', ...texts]) => {
        const least =
            10 +
            fonts
                .pick(title, 'semibold')
                .widthOfTextAtSize(title, BRAND.sizes.section);
        const widest = Math.max(
            ...texts.map((t) =>
                fonts
                    .pick(t, 'regular')
                    .widthOfTextAtSize(t, BRAND.sizes.table),
            ),
        );
        // over its heading's width, a column can shrink: its text is then set smaller
        return { least, more: Math.max(0, Math.min(160, 10 + widest) - least) };
    });
    const spare =
        RIGHT - 228 - TEXT_LEFT - wanted.reduce((a, w) => a + w.least, 0);
    const more = wanted.reduce((a, w) => a + w.more, 0);
    const [productW = 0, refineryW = 0, serialW = 0] = wanted.map((w) =>
        more > spare
            ? w.least + (w.more * spare) / more
            : w.least + w.more + (spare - more) / 3,
    );
    const cols = {
        product: TEXT_LEFT,
        refinery: TEXT_LEFT + productW,
        serial: TEXT_LEFT + productW + refineryW,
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
        heading('PRODUCT', cols.product);
        heading('REFINERY / MINT', cols.refinery);
        heading('SERIAL', cols.serial);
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
        // smaller type first, so a refiner or coin name is read in full
        let at = size;
        while (at > 5.5 && font.widthOfTextAtSize(text, at) > width) at -= 0.5;
        T(
            fit(text, width, (t) => font.widthOfTextAtSize(t, at)),
            x,
            y,
            { size: at },
        );
    };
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
        cell(l.invoiceRef, margin, cols.product - margin - 6);
        cell(held(l), cols.product, productW - 6);
        cell(l.refinery ?? '', cols.refinery, refineryW - 6);
        // a serial is never cut short while a smaller size can show all of it
        const serialWidth = serialW - 6;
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
        T(ounces(Number(l.fineOz)), cols.oz, y, { size, align: 'right' });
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
    T(ounces(totalOz), cols.oz, y, {
        ...total,
        align: 'right',
    });
    T(num(totalCost), cols.cost, y, {
        ...total,
        align: 'right',
    });
    specs.push(
        {
            ...calcSpec(
                'sum_value',
                [cols.valL, y - 4, cols.valR, y + 10],
                8,
                2,
            ),
            bold: true,
        },
        {
            ...calcSpec('sum_gain', [cols.gainL, y - 4, RIGHT, y + 10], 8, 2),
            bold: true,
        },
    );

    // what was paid per ounce on each invoice, against the average and the spot it was made at
    const paid = [...new Set(rows.map((l) => l.invoiceRef))].map((ref) => {
        const own = rows.filter((l) => l.invoiceRef === ref);
        const oz = own.reduce((a, l) => a + Number(l.fineOz), 0);
        return {
            ref,
            oz,
            price:
                oz > 0 ? own.reduce((a, l) => a + Number(l.cost), 0) / oz : 0,
        };
    });
    const CHART = 140;
    if (y - CHART - 24 < ROWS_BOTTOM) {
        ({ page, cursorY: y } = shell.addPage());
    } else {
        y -= 24;
    }
    label('Price paid per ounce, by purchase', margin, y);
    T(`Spot line: ${spotText} on ${fmtDate(draft.date)}`, RIGHT, y, {
        size: 7,
        color: BRAND.colors.muted,
        align: 'right',
    });
    page.drawLine({
        start: { x: margin, y: y - 6 },
        end: { x: RIGHT, y: y - 6 },
        thickness: 0.8,
        color: hex(BRAND.colors.gold),
    });
    const base = y - CHART + 22;
    const top_ = y - 26;
    const highest = Math.max(spot, average, ...paid.map((p) => p.price), 1);
    const left = margin + 60;
    const at_ = (v: number) => base + ((top_ - base) * v) / (highest * 1.12);
    const rule = (
        v: number,
        color: string,
        thickness: number,
        dash?: number[],
    ) =>
        page.drawLine({
            start: { x: left, y: at_(v) },
            end: { x: RIGHT, y: at_(v) },
            thickness,
            color: hex(color),
            ...(dash ? { dashArray: dash } : {}),
        });
    rule(0, BRAND.colors.muted, 0.6);
    const slot = (RIGHT - left) / paid.length;
    const bar = Math.min(34, slot * 0.6);
    const tick = Math.min(7, slot / 8);
    paid.forEach((p, i) => {
        const mid = left + slot * (i + 0.5);
        page.drawRectangle({
            x: mid - bar / 2,
            y: base,
            width: bar,
            height: at_(p.price) - base,
            color: hex(BRAND.colors.line),
        });
        const centred = (
            t: string,
            at2: number,
            size_: number,
            color?: string,
        ) =>
            T(
                t,
                mid - fonts.pick(t, 'regular').widthOfTextAtSize(t, size_) / 2,
                at2,
                {
                    size: size_,
                    color,
                },
            );
        centred(p.ref, base - 10, Math.max(4.5, tick - 0.5));
        centred(
            `${p.oz.toLocaleString('en-IE', { maximumFractionDigits: 2 })} oz`,
            base - 18,
            Math.max(4.5, tick - 1),
            BRAND.colors.muted,
        );
    });
    rule(average, BRAND.colors.gold, 1.4, [4, 3]);
    rule(spot, BRAND.colors.band, 1.4);
    paid.forEach((p, i) => {
        const text = num(p.price);
        const size_ = Math.max(5, tick);
        const w = fonts.pick(text, 'regular').widthOfTextAtSize(text, size_);
        const x = left + slot * (i + 0.5) - w / 2;
        const at2 = at_(p.price) + 3;
        rect(x - 1.5, at2 + size_, w + 3, size_ + 2, WHITE);
        T(text, x, at2, { size: size_ });
    });
    // the two labels are kept apart when the lines are close
    const apart = Math.max(0, 8 - Math.abs(at_(spot) - at_(average))) / 2;
    const lift = spot > average ? apart : -apart;
    T(`Average ${num(average)}`, margin, at_(average) - lift - 2, {
        size: 6.5,
        color: BRAND.colors.goldText,
    });
    T(`Spot ${num(spot)}`, margin, at_(spot) + lift - 2, {
        size: 6.5,
    });

    // notes, on page one under the chart
    const first = shell.pdf.getPage(0);
    const note = `This recap was made at a spot price of ${spotText} ${draft.currency} per troy oz. Readers that run form scripts (Adobe Reader and similar) recalculate the figures when you change the spot field, but not the chart; other readers keep the original figures. Cost is what was paid, including any premium. Value is the fine metal at the spot price: it is an estimate, not an offer to buy, and a buyback price can be lower.`;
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
