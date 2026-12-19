import { queryKeys } from '@/lib/query-keys';

type QueryKey = readonly unknown[];

/** Everything the DB browser itself shows, whichever table was written. */
const ALWAYS: QueryKey[] = [['admin', 'db'], queryKeys.admin.overview, queryKeys.admin.audit];

/**
 * Web queries that read a writable table through their own endpoints, so a console edit, insert or delete
 * must refetch them. Every writable table is listed (an empty list is a decision, not an omission); the
 * API's own caches for the same tables are in db-browser.service.ts.
 */
const BY_TABLE: Record<string, QueryKey[]> = {
    products: [
        queryKeys.marketData.all,
        queryKeys.liveStock.all,
        queryKeys.review.all,
        ['trade', 'bootstrap'],
        queryKeys.admin.deletedProducts,
        queryKeys.admin.inactiveProducts,
    ],
    branches: [queryKeys.admin.branches, queryKeys.liveStock.all, queryKeys.people.list],
    historic_spot_prices: [queryKeys.marketData.all],
    kb_documents: [queryKeys.knowledge.documents],
};

export const DB_WRITABLE_TABLES = Object.keys(BY_TABLE);

/** The query keys to invalidate after a write to `table`. An unknown table still refreshes the browser itself. */
export function queryKeysToInvalidate(table: string): QueryKey[] {
    return [...ALWAYS, ...(BY_TABLE[table] ?? [])];
}
