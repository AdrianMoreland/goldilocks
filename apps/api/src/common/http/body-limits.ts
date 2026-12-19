import { json } from 'express';
import type { NestExpressApplication } from '@nestjs/platform-express';

/** Every route takes at most this much JSON. A normal request is a few kb; 1mb leaves room for long notes. */
export const DEFAULT_JSON_LIMIT = '1mb';

/** Spreadsheet imports send the whole sheet as JSON (a month of trade-sheet cells, a pasted stock sheet). */
export const IMPORT_JSON_LIMIT = '10mb';

/**
 * The only routes that may carry IMPORT_JSON_LIMIT. Each one takes a sheet the browser has already read; the
 * schemas cap rows, cells and pasted text, and every route needs a login. Add a path here only when a
 * legitimate request is larger than DEFAULT_JSON_LIMIT.
 */
export const IMPORT_BODY_ROUTES: readonly string[] = [
    '/tradesheet-import/preview',
    '/tradesheet-import/commit',
    '/imports/workbook/preview',
    '/imports/workbook/commit',
    '/imports/bc-awaiting/preview',
    '/imports/bc-awaiting/commit',
    '/imports/bc-history/preview',
    '/imports/bc-history/commit',
    '/customer-orders/import/preview',
    '/customer-orders/import',
    '/stocktake/:id/bars/import',
    '/stocktake/:id/coins/import',
    '/stocktake/:id/import-journal',
    '/live-stock/baseline/preview',
    '/live-stock/baseline',
];

type ParserHost = Pick<NestExpressApplication, 'use' | 'useBodyParser'>;

/**
 * Installs the JSON body parsers. The import routes get the larger limit first; a request they have parsed is
 * skipped by the default parser, which then caps everything else (413 over the limit).
 */
export function registerBodyParsers(app: ParserHost): void {
    for (const path of IMPORT_BODY_ROUTES) {
        app.use(path, json({ limit: IMPORT_JSON_LIMIT }));
    }
    app.useBodyParser('json', { limit: DEFAULT_JSON_LIMIT });
}
