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

describe('role preset seed', () => {
    it('seeds exactly DEFAULT_ROLE_PERMISSIONS across the migrations', () => {
        const map = keyMap();
        const actual = [
            ...seeded(
                migration('20261121180000_permissions_snapshots_ai_feedback'),
            ),
            ...seeded(migration('20261122120000_page_permissions')),
            ...seeded(migration('20261123120000_stock_levels_feature')),
        ]
            .map((row) => {
                const [role, key] = row.split(':');
                return map.has(key) ? [role, map.get(key)] : [role, key];
            })
            .filter(([, key]) => key !== null)
            .map(([role, key]) => `${role}:${key}`);
        const expected = Object.entries(DEFAULT_ROLE_PERMISSIONS)
            .flatMap(([role, keys]) => keys.map((k) => `${role}:${k}`))
            .sort();
        expect([...new Set(actual)].sort()).toEqual(expected);
    });
});
