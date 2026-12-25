import { PRODUCTS_CACHE_KEY } from '../products/product-cache.store';
import { PUBLIC_CATALOG_CACHE_KEY } from '../public-catalog/public-catalog.store';

// What the database console may change, what it never shows, and what a write must clear.

// Tables the console may change. Everything else is browse-only: `users` rows
// must stay in step with Supabase Auth ids, and the fetch/AI logs are history
// that nothing should rewrite.
//
// Raw writes bypass the API's own caches (docs/ENGINEERING.md §8), so every writable table
// states here what its edit, insert or delete must clear. Adding a table without saying so
// is a type error, which is the point.
interface TableCaches {
    /** Redis keys that hold data derived from this table. */
    redisKeys: string[];
    /** The historic series also has a 10-minute in-process copy that a Redis delete alone leaves behind. */
    historicSpot?: true;
}

export const WRITABLE_TABLES_CACHES: Record<string, TableCaches> = {
    // The dashboard list, and the public shop catalogue that is priced from the same products.
    products: { redisKeys: [PRODUCTS_CACHE_KEY, PUBLIC_CATALOG_CACHE_KEY] },
    // Stock levels in the public catalogue are summed across branches.
    branches: { redisKeys: [PUBLIC_CATALOG_CACHE_KEY] },
    // An admin edit of the history must not wait out the six-hour cache or the in-process copy.
    historic_spot_prices: { redisKeys: [], historicSpot: true },
    // Nothing is cached from SOPs: the assistant's answer cache is keyed by a hash of the approved SOP set, so an edit
    // stops old answers being served by itself.
    kb_documents: { redisKeys: [] },
};
export const WRITABLE_TABLES = new Set(Object.keys(WRITABLE_TABLES_CACHES));

// Never sent to the browser, never writable.
// document_files.content is the stored PDF (F-57): customer data, never shown in the browser.
export const HIDDEN_COLUMNS: Record<string, string[]> = {
    users: ['password'],
    document_files: ['content'],
    // The Notebook is its author's alone, so an admin browsing the tables sees that rows exist, not what they say.
    // Website order requests: an admin browsing sees that rows exist, not who sent them or what they asked for.
    order_requests: ['name', 'email', 'phone', 'notes', 'lines'],
    notebook_contacts: ['name', 'email', 'phone', 'phoneKey', 'customerId'],
    notebook_notes: ['text', 'corrections'],
    notebook_tasks: ['text', 'dueAt'],
    notebook_quotes: ['total'],
    notebook_quote_lines: [
        'productId',
        'productName',
        'metal',
        'weight',
        'quantity',
        'percent',
        'spot',
        'unitPrice',
        'lineTotal',
    ],
};
