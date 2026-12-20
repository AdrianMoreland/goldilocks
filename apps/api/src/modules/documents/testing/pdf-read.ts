import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

export interface ReadItem {
    str: string;
    x: number;
    y: number;
}
export interface ReadPage {
    width: number;
    height: number;
    items: ReadItem[];
}
export interface ReadPdf {
    info: Record<string, string>;
    pages: ReadPage[];
}

/** Reads a generated PDF back with pdfjs, so tests assert on what a reader sees. */
export function readPdf(bytes: Uint8Array): ReadPdf {
    const out = execFileSync('node', [join(__dirname, 'pdf-read.mjs')], {
        input: Buffer.from(bytes),
        cwd: join(__dirname, '..', '..', '..', '..'),
        maxBuffer: 64 * 1024 * 1024,
    });
    return JSON.parse(out.toString('utf8')) as ReadPdf;
}

export const pageText = (page: ReadPage): string =>
    page.items.map((i) => i.str).join(' ');
