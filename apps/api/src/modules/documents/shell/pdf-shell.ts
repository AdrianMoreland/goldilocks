import { BRAND, BRAND_MARK, COMPANY } from '@goldilocks/shared-types';
import {
    PDFDocument,
    StandardFonts,
    type PDFFont,
    type PDFPage,
} from 'pdf-lib';
import { embedFonts, type ShellFonts } from './fonts';
import { drawText, hex, wrapText } from './layout';

const BAND_HEIGHT = 88;
const FOOTER_Y = 24;
const { margin, width: PAGE_W, height: PAGE_H } = BRAND.page;

export interface ShellOptions {
    /** Title in the header band. */
    title: string;
    /** Optional gold line under the title. */
    subtitle?: string;
    /** Short name used in the footer ("<name> · Page x of y"). */
    documentName: string;
    /** Stored in the PDF subject. */
    kind: string;
    /**
     * `band` is the dark header band (recap). `letterhead` is the serif wordmark with a gold rule and the title
     * below it (certificate).
     */
    style?: 'band' | 'letterhead';
}

/** One page being written: the pdf-lib page and a cursor that moves down as content is placed. */
export interface ShellPage {
    page: PDFPage;
    cursorY: number;
}

export interface Shell {
    pdf: PDFDocument;
    fonts: ShellFonts;
    addPage(): ShellPage;
    /** Adds the footer and page numbers to every page and returns the PDF bytes. */
    finish(): Promise<Uint8Array>;
}

/** The company mark, drawn as vector lines in the brand gold. `top` is the y of its top edge. */
function drawMark(page: PDFPage, x: number, top: number, size: number): void {
    const scale = size / BRAND_MARK.box;
    const { ring } = BRAND_MARK;
    const color = hex(BRAND_MARK.color);
    page.drawSvgPath(BRAND_MARK.path, {
        x,
        y: top,
        scale,
        borderColor: color,
        borderWidth: BRAND_MARK.strokeWidth,
    });
    page.drawSvgPath(
        `M ${ring.cx - ring.r} ${ring.cy} a ${ring.r} ${ring.r} 0 1 0 ${ring.r * 2} 0 a ${ring.r} ${ring.r} 0 1 0 ${-ring.r * 2} 0`,
        { x, y: top, scale, borderColor: color, borderWidth: ring.strokeWidth },
    );
}

/** Text with extra space between letters, for the wordmark. */
function drawSpaced(
    page: PDFPage,
    text: string,
    o: {
        font: PDFFont;
        size: number;
        color: string;
        x: number;
        y: number;
        tracking: number;
    },
): void {
    let x = o.x;
    for (const ch of text) {
        page.drawText(ch, {
            x,
            y: o.y,
            size: o.size,
            font: o.font,
            color: hex(o.color),
        });
        x += o.font.widthOfTextAtSize(ch, o.size) + o.tracking;
    }
}

const LETTERHEAD_HEIGHT = 128;

/**
 * Serif letterhead: the mark and the MERRION GOLD wordmark at the left, the company block at the right, a gold
 * rule, then the document title. Standard serif fonts, so nothing extra is embedded.
 */
async function drawLetterhead(
    pdf: PDFDocument,
    page: PDFPage,
    fonts: ShellFonts,
    o: ShellOptions,
): Promise<void> {
    const serifBold = await pdf.embedFont(StandardFonts.TimesRomanBold);
    const top = PAGE_H - 34;
    drawMark(page, margin, top, 38);
    drawSpaced(page, COMPANY.tradingName.toUpperCase(), {
        font: serifBold,
        size: 20,
        color: BRAND.colors.goldText,
        x: margin + 38 + 12,
        y: top - 26,
        tracking: 2.4,
    });
    const right = PAGE_W - margin;
    const block = [
        COMPANY.legalName,
        ...COMPANY.address,
        COMPANY.phone,
        COMPANY.email,
        COMPANY.website,
    ].filter((l): l is string => !!l);
    let by = top - 2;
    block.forEach((l, i) => {
        drawText(page, l, {
            font: fonts.pick(l, i === 0 ? 'semibold' : 'regular'),
            size: 7.5,
            color: BRAND.colors.muted,
            x: right,
            y: by,
            align: 'right',
        });
        by -= 9.5;
    });
    const ruleY = PAGE_H - 100;
    page.drawLine({
        start: { x: margin, y: ruleY },
        end: { x: right, y: ruleY },
        thickness: 1.2,
        color: hex(BRAND.colors.gold),
    });
    page.drawText(o.title, {
        x: margin,
        y: ruleY - 32,
        size: 22,
        font: serifBold,
        color: hex(BRAND.colors.ink),
    });
}

/** The header band, drawn on the first page only. Everything printed here comes from the company record. */
function drawHeader(page: PDFPage, fonts: ShellFonts, o: ShellOptions): void {
    const top = PAGE_H - BAND_HEIGHT;
    page.drawRectangle({
        x: 0,
        y: top,
        width: PAGE_W,
        height: BAND_HEIGHT,
        color: hex(BRAND.colors.band),
    });
    drawMark(page, margin, PAGE_H - 22, 44);

    const textX = margin + 44 + 14;
    const titleWidth = 300;
    const titleFont = fonts.pick(o.title, 'bold');
    const lines = wrapText(
        o.title,
        titleFont,
        BRAND.sizes.title,
        titleWidth,
    ).slice(0, 2);
    let y = top + BAND_HEIGHT / 2 + (lines.length === 2 ? 14 : 6);
    for (const l of lines) {
        drawText(page, l, {
            font: titleFont,
            size: BRAND.sizes.title,
            color: BRAND.colors.line,
            x: textX,
            y,
        });
        y -= 24;
    }
    if (o.subtitle) {
        drawText(page, o.subtitle, {
            font: fonts.pick(o.subtitle, 'regular'),
            size: 9,
            color: BRAND.colors.gold,
            x: textX,
            y: y + 2,
        });
    }

    const right = PAGE_W - margin;
    const block = [
        COMPANY.legalName,
        ...COMPANY.address,
        COMPANY.phone,
        COMPANY.email,
        COMPANY.website,
    ].filter((l): l is string => !!l);
    let by = PAGE_H - 22;
    block.forEach((l, i) => {
        drawText(page, l, {
            font: fonts.pick(l, i === 0 ? 'semibold' : 'regular'),
            size: 7.5,
            color: '#FFFFFF',
            x: right,
            y: by,
            align: 'right',
        });
        by -= 9.5;
    });
}

function drawFooter(
    page: PDFPage,
    fonts: ShellFonts,
    o: ShellOptions,
    n: number,
    total: number,
): void {
    const size = BRAND.sizes.footer;
    page.drawLine({
        start: { x: margin, y: FOOTER_Y + 12 },
        end: { x: PAGE_W - margin, y: FOOTER_Y + 12 },
        thickness: 0.5,
        color: hex(BRAND.colors.line),
    });
    const left = `${COMPANY.legalName} · ${COMPANY.website} · ${COMPANY.phone}`;
    const right = `${o.documentName} · Page ${n} of ${total}`;
    drawText(page, left, {
        font: fonts.pick(left, 'regular'),
        size,
        color: BRAND.colors.muted,
        x: margin,
        y: FOOTER_Y,
    });
    drawText(page, right, {
        font: fonts.pick(right, 'regular'),
        size,
        color: BRAND.colors.muted,
        x: PAGE_W - margin,
        y: FOOTER_Y,
        align: 'right',
    });
}

export async function createShell(o: ShellOptions): Promise<Shell> {
    const pdf = await PDFDocument.create();
    const fonts = await embedFonts(pdf);
    pdf.setTitle(o.title);
    pdf.setAuthor(COMPANY.tradingName);
    pdf.setSubject(o.kind);
    pdf.setCreator(COMPANY.tradingName);
    pdf.setProducer(COMPANY.tradingName);
    const now = new Date();
    pdf.setCreationDate(now);
    pdf.setModificationDate(now);

    const pending: Promise<void>[] = [];
    return {
        pdf,
        fonts,
        addPage() {
            const page = pdf.addPage([PAGE_W, PAGE_H]);
            const first = pdf.getPageCount() === 1;
            const letterhead = o.style === 'letterhead';
            if (first) {
                if (letterhead)
                    pending.push(drawLetterhead(pdf, page, fonts, o));
                else drawHeader(page, fonts, o);
            }
            const headerHeight = letterhead ? LETTERHEAD_HEIGHT : BAND_HEIGHT;
            return {
                page,
                cursorY: (first ? PAGE_H - headerHeight : PAGE_H) - 28,
            };
        },
        async finish() {
            await Promise.all(pending);
            const pages = pdf.getPages();
            pages.forEach((p, i) =>
                drawFooter(p, fonts, o, i + 1, pages.length),
            );
            return pdf.save();
        },
    };
}
