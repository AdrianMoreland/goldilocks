import { Injectable } from '@nestjs/common';
import { SECOND_MS } from '../../../common/utils/durations';

/** One piece of text on a page. y counts up from the bottom, and later pages sit below earlier ones. */
export interface TextBox {
    str: string;
    x: number;
    y: number;
}

export interface PageText {
    width: number;
    height: number;
    items: TextBox[];
}

/** A PDF cannot be read. The message is safe to show to staff. */
export class ImportRefused extends Error {}

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const MAX_PAGES = 3;
const PAGE_GAP = 10_000;
const READ_TIMEOUT_MS = 15 * SECOND_MS;

interface PdfJs {
    getDocument(options: Record<string, unknown>): {
        promise: Promise<{
            numPages: number;
            getPage(n: number): Promise<{
                view: number[];
                getTextContent(): Promise<{
                    items: { str?: string; transform?: number[] }[];
                }>;
            }>;
            destroy(): Promise<void>;
        }>;
        destroy(): Promise<void>;
    };
}

/**
 * pdfjs is an ES module and this build is CommonJS, where the compiler would turn import() into a require that
 * cannot load it. The Function wrapper keeps a real dynamic import. The module name is a constant, never input.
 */
// eslint-disable-next-line @typescript-eslint/no-implied-eval
const dynamicImport = new Function('s', 'return import(s)') as (
    s: string,
) => Promise<unknown>;
const loadPdfJs = async (): Promise<PdfJs> =>
    (await dynamicImport('pdfjs-dist/legacy/build/pdf.mjs')) as PdfJs;

/** Reads the text of an uploaded PDF with its positions. Nothing is stored; the bytes live in memory only. */
@Injectable()
export class PdfTextReader {
    async read(bytes: Uint8Array): Promise<PageText> {
        if (bytes.length > MAX_IMPORT_BYTES) {
            throw new ImportRefused('The file is larger than 5 MB.');
        }
        if (Buffer.from(bytes.subarray(0, 5)).toString('latin1') !== '%PDF-') {
            throw new ImportRefused('The file is not a PDF.');
        }
        const pdfjs = await loadPdfJs();
        const task = pdfjs.getDocument({
            data: new Uint8Array(bytes),
            verbosity: 0,
            isEvalSupported: false,
            disableFontFace: true,
            useSystemFonts: false,
        });
        const timer = setTimeout(() => void task.destroy(), READ_TIMEOUT_MS);
        try {
            const doc = await task.promise;
            if (doc.numPages > MAX_PAGES) {
                throw new ImportRefused(
                    `Only documents of up to ${MAX_PAGES} pages can be imported.`,
                );
            }
            const out: PageText = { width: 0, height: 0, items: [] };
            for (let n = 1; n <= doc.numPages; n += 1) {
                const page = await doc.getPage(n);
                const [, , w, h] = page.view as [
                    number,
                    number,
                    number,
                    number,
                ];
                if (n === 1) {
                    out.width = w;
                    out.height = h;
                }
                const text = await page.getTextContent();
                for (const t of text.items) {
                    const str = (t.str ?? '').trim();
                    if (str === '' || !t.transform) continue;
                    out.items.push({
                        str,
                        x: t.transform[4] ?? 0,
                        y: (t.transform[5] ?? 0) - (n - 1) * PAGE_GAP,
                    });
                }
            }
            return out;
        } catch (e) {
            if (e instanceof ImportRefused) throw e;
            throw new ImportRefused(
                'The PDF could not be read. It may be damaged or password protected.',
            );
        } finally {
            clearTimeout(timer);
            void task.destroy().catch(() => undefined);
        }
    }
}
