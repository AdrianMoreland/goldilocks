import { describe, expect, it } from 'vitest';
import { queryKeys } from '@/lib/query-keys';
import { DB_WRITABLE_TABLES, queryKeysToInvalidate } from './db-cache';

describe('queryKeysToInvalidate', () => {
    it('always refreshes the browser, the overview and the audit trail', () => {
        const keys = queryKeysToInvalidate('anything');
        expect(keys).toContainEqual(['admin', 'db']);
        expect(keys).toContainEqual(queryKeys.admin.overview);
        expect(keys).toContainEqual(queryKeys.admin.audit);
    });

    it('covers the four tables the console can write', () => {
        expect(DB_WRITABLE_TABLES.sort()).toEqual(['branches', 'historic_spot_prices', 'kb_documents', 'products']);
    });

    it.each([
        ['products', [queryKeys.marketData.all, queryKeys.liveStock.all, queryKeys.review.all, queryKeys.admin.deletedProducts, queryKeys.admin.inactiveProducts, ['trade', 'bootstrap']]],
        ['branches', [queryKeys.admin.branches, queryKeys.liveStock.all, queryKeys.people.list]],
        ['historic_spot_prices', [queryKeys.marketData.all]],
        ['kb_documents', [queryKeys.knowledge.documents]],
    ])('%s refreshes the queries that read it', (table, expected) => {
        const keys = queryKeysToInvalidate(table);
        for (const key of expected) expect(keys).toContainEqual(key);
    });
});
