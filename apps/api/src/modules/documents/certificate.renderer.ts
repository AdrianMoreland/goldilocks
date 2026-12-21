import {
    BRAND,
    COMPANY,
    certificateTotals,
    type CertificateReady,
    type ProductFamily,
} from '@goldilocks/shared-types';
import type { PDFPage } from 'pdf-lib';
import { drawText, hex, wrapText } from './shell/layout';
import { createShell, type Shell, type ShellPage } from './shell/pdf-shell';

type Product = CertificateReady['products'][number];

const { margin, width: PAGE_W } = BRAND.page;
const CONTENT_W = PAGE_W - margin * 2;
/** Lowest y a block may reach before a new page starts; the footer sits below this. */
const BOTTOM = 60;
const LABEL_W = 150;

const FAMILY_ORDER: ProductFamily[] = [
    'GOLD_COIN',
    'GOLD_BAR',
    'SILVER_COIN',
    'SILVER_BAR',
];
const FAMILY_HEADING: Record<ProductFamily, string> = {
    GOLD_COIN: 'Gold coins',
    GOLD_BAR: 'Gold bars',
    SILVER_COIN: 'Silver coins',
    SILVER_BAR: 'Silver bars',
};

/** 2 dp, trailing zeros dropped, thousands separated. */
const num = (n: number) =>
    Number(n.toFixed(2)).toLocaleString('en-IE', { maximumFractionDigits: 2 });

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

const isGold = (f: ProductFamily) => f.startsWith('GOLD');
const isCoin = (f: ProductFamily) => f.endsWith('COIN');

function longDate(iso: string): string {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-IE', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
    });
}

function titleFor(products: Product[]): string {
    const gold = products.some((p) => isGold(p.family));
    const silver = products.some((p) => !isGold(p.family));
    if (gold && silver) return 'Precious Metals Verification Statement';
    return `${gold ? 'Gold' : 'Silver'} Bullion Verification Statement`;
}

function weightLine(p: Product): string {
    const noun = isCoin(p.family) ? 'coin' : 'bar';
    return p.unit === 'oz'
        ? `${num(p.unitWeight)} troy ${plural(p.unitWeight, 'ounce', 'ounces')} per ${noun}`
        : `${num(p.unitWeight)} ${plural(p.unitWeight, 'gram', 'grams')} per ${noun}`;
}

function purityLine(p: Product): string {
    const fine = `${num(p.purityPermille)} fine ${isGold(p.family) ? 'gold' : 'silver'}`;
    if (!isGold(p.family)) return fine;
    const carat = (p.purityPermille / 1000) * 24;
    const shown =
        Math.abs(carat - Math.round(carat)) < 0.05
            ? Math.round(carat)
            : Number(carat.toFixed(1));
    return `${fine} (${shown} carat)`;
}

function join(items: string[]): string {
    return items.length <= 1
        ? (items[0] ?? '')
        : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** "both of the coins", "all 3 of the bars", "the coin". Mixed coins and bars are "items". */
function countPhrase(products: Product[]): string {
    const n = products.reduce((s, p) => s + p.quantity, 0);
    const coins = products.every((p) => isCoin(p.family));
    const bars = products.every((p) => !isCoin(p.family));
    const noun = coins ? 'coin' : bars ? 'bar' : 'item';
    if (n === 1) return `the ${noun}`;
    if (n === 2) return `both of the ${noun}s`;
    return `all ${n} of the ${noun}s`;
}

function mintPhrase(products: Product[]): string {
    const names = (coins: boolean) => [
        ...new Set(
            products
                .filter((p) => isCoin(p.family) === coins)
                .map((p) => p.mint.trim()),
        ),
    ];
    // A coin's issuer is a mint ("the Austrian Mint"); a bar's maker is a refiner, named as it is.
    return join([...names(true).map((m) => `the ${m}`), ...names(false)]);
}

/** Cursor-based writing on the shell's pages; starts a page when a block would run into the footer. */
class Flow {
    private current: ShellPage;

    constructor(private readonly shell: Shell) {
        this.current = shell.addPage();
    }

    get page(): PDFPage {
        return this.current.page;
    }

    get y(): number {
        return this.current.cursorY;
    }

    set y(v: number) {
        this.current.cursorY = v;
    }

    ensure(height: number): void {
        if (this.y - height < BOTTOM) this.current = this.shell.addPage();
    }

    text(
        s: string,
        o: {
            x?: number;
            width?: number;
            size?: number;
            weight?: 'regular' | 'semibold' | 'bold';
            color?: string;
            lead?: number;
        } = {},
    ): void {
        const size = o.size ?? BRAND.sizes.body;
        const lead = o.lead ?? size * 1.5;
        const font = this.shell.fonts.pick(s, o.weight ?? 'regular');
        for (const line of wrapText(s, font, size, o.width ?? CONTENT_W)) {
            this.ensure(lead);
            drawText(this.page, line, {
                font,
                size,
                color: o.color ?? BRAND.colors.ink,
                x: o.x ?? margin,
                y: this.y - size,
            });
            this.y -= lead;
        }
    }

    rule(): void {
        this.page.drawLine({
            start: { x: margin, y: this.y },
            end: { x: PAGE_W - margin, y: this.y },
            thickness: 0.5,
            color: hex(BRAND.colors.line),
        });
    }
}

function field(f: Flow, label: string, value: string): void {
    f.ensure(30);
    f.text(label.toUpperCase(), {
        size: BRAND.sizes.section,
        weight: 'semibold',
        color: BRAND.colors.muted,
        lead: 12,
    });
    f.text(value, { weight: 'semibold', lead: 16 });
}

function productBlock(f: Flow, p: Product): void {
    const totals = certificateTotals(p);
    const total =
        p.unit === 'oz'
            ? `${num(totals.totalOz)} troy ${plural(totals.totalOz, 'ounce', 'ounces')} (${num(totals.totalGrams)} grams)`
            : `${num(totals.totalGrams)} grams (${num(totals.totalOz)} troy ounces)`;
    const rows: [string, string][] = [
        ['Product', p.name],
        ['Quantity', String(p.quantity)],
        ['Weight', weightLine(p)],
        ['Purity', purityLine(p)],
        ['Total weight', total],
        [
            `Total fine ${isGold(p.family) ? 'gold' : 'silver'} content`,
            `${num(totals.fineGrams)} grams (${num(totals.fineOz)} troy ounces)`,
        ],
    ];
    f.ensure(rows.length * 17 + 10);
    for (const [label, value] of rows) {
        f.text(label, {
            width: LABEL_W,
            weight: 'semibold',
            color: BRAND.colors.muted,
            lead: 0,
        });
        f.text(value, {
            x: margin + LABEL_W,
            width: CONTENT_W - LABEL_W,
            lead: 17,
        });
    }
    f.y -= 4;
    f.rule();
    f.y -= 10;
}

/** The Verification Statement PDF. The customer's legal name is passed in, read from the customer record by the caller. */
export async function renderCertificate(
    draft: CertificateReady,
    customerName: string,
): Promise<Uint8Array> {
    const products = FAMILY_ORDER.flatMap((fam) =>
        draft.products.filter((p) => p.family === fam),
    );
    const title = titleFor(products);
    const shell = await createShell({
        title,
        documentName: `Verification statement ${draft.invoiceRefs[0]}`,
        kind: 'CERTIFICATE',
        style: 'letterhead',
    });
    const f = new Flow(shell);

    field(f, "Customer's full legal name", customerName);
    field(f, 'Date of verification', longDate(draft.verificationDate));
    field(f, 'Invoice reference', draft.invoiceRefs.join(', '));
    f.y -= 6;

    f.text('Product details', { size: 13, weight: 'bold', lead: 22 });
    const families = FAMILY_ORDER.filter((fam) =>
        products.some((p) => p.family === fam),
    );
    for (const fam of families) {
        if (families.length > 1) {
            f.ensure(30);
            f.text(FAMILY_HEADING[fam], {
                weight: 'semibold',
                color: BRAND.colors.goldText,
                lead: 18,
            });
        }
        for (const p of products.filter((x) => x.family === fam))
            productBlock(f, p);
    }

    f.y -= 6;
    f.ensure(120);
    f.text('Statement of verification', { size: 13, weight: 'bold', lead: 22 });
    f.text(
        `${COMPANY.tradingName} confirms that it has fully tested and verified ${countPhrase(products)} described above, purchased by the customer named in this statement. ${COMPANY.tradingName} confirms the authenticity of ${countPhrase(products)} and confirms that their weight and purity are as specified in the product details above.`,
        { lead: 14 },
    );
    f.y -= 6;
    f.text(
        `This statement is issued by ${COMPANY.tradingName} and is provided to the customer together with the purchase invoice and payment receipt referenced above. It is not a certificate issued by ${mintPhrase(products)}.`,
        { lead: 14 },
    );

    f.y -= 14;
    f.ensure(110);
    f.text(`Authorised on behalf of ${COMPANY.tradingName}`, {
        size: 11,
        weight: 'bold',
        lead: 28,
    });
    const lineY = f.y - 16;
    const half = (CONTENT_W - 30) / 2;
    f.text(draft.representative, { width: half, lead: 0 });
    f.y = lineY;
    for (const [label, x] of [
        ["Authorised representative's name", margin],
        ['Signature', margin + half + 30],
    ] as const) {
        f.page.drawLine({
            start: { x, y: lineY + 4 },
            end: { x: x + half, y: lineY + 4 },
            thickness: 0.5,
            color: hex(BRAND.colors.muted),
        });
        drawText(f.page, label.toUpperCase(), {
            font: shell.fonts.pick(label, 'semibold'),
            size: BRAND.sizes.section,
            color: BRAND.colors.muted,
            x,
            y: lineY - 8,
        });
    }
    f.y = lineY - 20;

    return shell.finish();
}
