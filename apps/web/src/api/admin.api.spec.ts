import { describe, expect, it } from 'vitest';
import { deleteDbRowPath } from './admin.api';

describe('deleteDbRowPath', () => {
    it('puts the primary key in the query string as JSON', () => {
        expect(deleteDbRowPath('products', { id: 7 })).toBe('/admin/db/tables/products/rows?key=%7B%22id%22%3A7%7D');
    });

    it('escapes the table name and keeps a composite key in one value', () => {
        const path = deleteDbRowPath('odd name', { a: 'x&y', b: 2 });
        expect(path.startsWith('/admin/db/tables/odd%20name/rows?key=')).toBe(true);
        const key = new URL(path, 'http://x').searchParams.get('key');
        expect(JSON.parse(key as string)).toEqual({ a: 'x&y', b: 2 });
    });
});
