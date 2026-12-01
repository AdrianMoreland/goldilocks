import { readFileSync } from 'fs';
import { join } from 'path';
import { DEFAULT_ROLE_PERMISSIONS } from '@goldilocks/shared-types';

const migration = (name: string) =>
    readFileSync(
        join(__dirname, '../../../prisma/migrations', name, 'migration.sql'),
        'utf8',
    );

const seeded = (sql: string) =>
    [...sql.matchAll(/\('([A-Z]+)', '([a-z.-]+)'\)/g)].map(
        (m) => `${m[1]}:${m[2]}`,
    );

/** The old-key to new-key rewrite the analytics merge migration applies; NULL drops the key. */
const keyMap = () =>
    new Map(
        [
            ...migration('20261201120000_analytics_permission_keys').matchAll(
                /\('([a-z.-]+)', (?:'([a-z.-]+)'|NULL)\)/g,
            ),
        ].map((m) => [m[1], m[2] ?? null] as const),
    );

/** Keys the analytics migration adds after the merge: only ADMIN gets a row (new pages start admin-only). */
const addedKeys = () =>
    [
        ...migration('20261201120000_analytics_permission_keys').matchAll(
            /VALUES \('([A-Z]+)'::"UserRole", '([a-z.-]+)', CURRENT_TIMESTAMP\)\s+ON CONFLICT \("role", "key"\) DO NOTHING/g,
        ),
    ].map((m) => `${m[1]}:${m[2]}`);

const MERGED_KEYS = new Set([
    'analytics.market',
    'analytics.trade',
    'analytics.stock',
    'assistant.usage',
]);

describe('role preset seed', () => {
    it('seeds exactly DEFAULT_ROLE_PERMISSIONS across the migrations', () => {
        const map = keyMap();
        const actual = [
            ...seeded(
                migration('20261121180000_permissions_snapshots_ai_feedback'),
            ),
            ...seeded(migration('20261122120000_page_permissions')),
            ...seeded(migration('20261123120000_stock_levels_feature')),
            ...addedKeys(),
        ]
            .map((row) => {
                const [role, key] = row.split(':');
                return map.has(key) ? [role, map.get(key)] : [role, key];
            })
            // The four merged keys are admin-only: the migration keeps ADMIN's rows and drops everyone else's.
            .filter(
                ([role, key]) =>
                    key !== null &&
                    (role === 'ADMIN' || !MERGED_KEYS.has(key as string)),
            )
            .map(([role, key]) => `${role}:${key}`);
        const expected = Object.entries(DEFAULT_ROLE_PERMISSIONS)
            .flatMap(([role, keys]) => keys.map((k) => `${role}:${k}`))
            .sort();
        expect([...new Set(actual)].sort()).toEqual(expected);
    });

    it('adds the Assistant page for ADMIN only, and idempotently', () => {
        expect(addedKeys()).toEqual(['ADMIN:page.assistant']);
    });

    it('writes only ADMIN rows for the merged keys, and deletes the other roles’ rows', () => {
        const sql = migration('20261201120000_analytics_permission_keys');
        expect(sql).toContain(
            `WHERE m."new_key" IS NOT NULL AND rp."role" = 'ADMIN'`,
        );
        expect(sql).toMatch(
            /DELETE FROM "role_permissions"\s+WHERE "role" <> 'ADMIN' AND "key" IN \('analytics.market', 'analytics.trade', 'analytics.stock', 'assistant.usage'\)/,
        );
    });
});
