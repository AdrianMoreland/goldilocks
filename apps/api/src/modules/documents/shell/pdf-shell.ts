import { BRAND, COMPANY } from '@goldilocks/shared-types';
import { PDFDocument, type PDFPage } from 'pdf-lib';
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
    // Monogram square standing in for the logo until the vector logo is supplied. Dark ink on gold, never white.
    page.drawRectangle({
        x: margin,
        y: top + 22,
        width: 44,
        height: 44,
        color: hex(BRAND.colors.gold),
    });
    const mono = COMPANY.tradingName
        .split(/\s+/)
        .map((w) => w[0])
        .join('');
    const monoFont = fonts.pick(mono, 'bold');
    drawText(page, mono, {
        font: monoFont,
        size: 16,
        color: BRAND.colors.ink,
        x: margin + 22 - monoFont.widthOfTextAtSize(mono, 16) / 2,
        y: top + 38,
    });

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

    return {
        pdf,
        fonts,
        addPage() {
            const page = pdf.addPage([PAGE_W, PAGE_H]);
            const first = pdf.getPageCount() === 1;
            if (first) drawHeader(page, fonts, o);
            return {
                page,
                cursorY: (first ? PAGE_H - BAND_HEIGHT : PAGE_H) - 28,
            };
        },
        async finish() {
            const pages = pdf.getPages();
            pages.forEach((p, i) =>
                drawFooter(p, fonts, o, i + 1, pages.length),
            );
            return pdf.save();
        },
    };
}
