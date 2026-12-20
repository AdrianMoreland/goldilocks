import { COMPANY } from '@goldilocks/shared-types';
import { createShell } from './pdf-shell';
import { pageText, readPdf } from '../testing/pdf-read';

const base = {
    title: 'Gold Bullion Verification Statement',
    documentName: 'Verification statement INV-TEST-1',
    kind: 'CERTIFICATE',
};

describe('pdf shell', () => {
    it('draws the header band and the company block from the company record on an A4 page', async () => {
        const shell = await createShell({
            ...base,
            subtitle: 'Verified bullion',
        });
        shell.addPage();
        const read = readPdf(await shell.finish());
        const page = read.pages[0];
        expect(Math.round(page.width * 100) / 100).toBe(595.28);
        expect(Math.round(page.height * 100) / 100).toBe(841.89);
        const text = pageText(page);
        expect(text).toContain('Gold Bullion Verification Statement');
        expect(text).toContain(COMPANY.legalName);
        expect(text).toContain(COMPANY.address[0]);
        expect(text).toContain(COMPANY.phone);
    });

    it('puts the footer and Page x of y on every page', async () => {
        const shell = await createShell(base);
        shell.addPage();
        shell.addPage();
        shell.addPage();
        const read = readPdf(await shell.finish());
        expect(read.pages).toHaveLength(3);
        read.pages.forEach((p, i) => {
            const t = pageText(p);
            expect(t).toContain(
                `${COMPANY.legalName} · ${COMPANY.website} · ${COMPANY.phone}`,
            );
            expect(t).toContain(
                `Verification statement INV-TEST-1 · Page ${i + 1} of 3`,
            );
        });
    });

    it('sets the PDF metadata', async () => {
        const shell = await createShell(base);
        shell.addPage();
        const { info } = readPdf(await shell.finish());
        expect(info.Title).toBe(base.title);
        expect(info.Author).toBe(COMPANY.tradingName);
        expect(info.Subject).toBe('CERTIFICATE');
    });

    it('keeps the writing cursor below the header on the first page only', async () => {
        const shell = await createShell(base);
        const first = shell.addPage();
        const second = shell.addPage();
        expect(first.cursorY).toBeLessThan(841.89 - 88);
        expect(second.cursorY).toBeGreaterThan(first.cursorY);
    });
});
