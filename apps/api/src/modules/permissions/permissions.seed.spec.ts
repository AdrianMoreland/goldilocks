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

const ASSISTANT_ACCESS = '20261218210000_assistant_access_permissions';
const DOCUMENTS_ACCESS = '20261220210000_documents_permissions';
const RULES_ACCESS = '20261224170000_rules';
const ORDER_REQUEST_QUEUE = '20261224170000_order_request_queue';
const NEWS_ACCESS = '20261224232000_news_page_permission';

/** Rows a plain preset migration inserts: `('ROLE'::"UserRole", 'key', CURRENT_TIMESTAMP)`. */
const presetRows = (sql: string) =>
    [
        ...sql.matchAll(
            /\('([A-Z]+)'::"UserRole", '([a-z.-]+)', CURRENT_TIMESTAMP\)/g,
        ),
    ].map((m) => `${m[1]}:${m[2]}`);

// Keys with no ADMIN preset row in a migration. An admin holds every key through the admin flag; the Notebook's
// migration creates tables only and the morning brief has none. An admin adds the key to a role in Roles & permissions.
const UNSEEDED = new Set(['ADMIN:page.notebook', 'ADMIN:page.morning-brief']);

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
            .map(([role, key]) => `${role}:${key}`)
            // Added after the merge, so the rewrite above does not apply to them.
            .concat(presetRows(migration(ASSISTANT_ACCESS)))
            .concat(presetRows(migration(DOCUMENTS_ACCESS)))
            .concat(presetRows(migration(RULES_ACCESS)))
            .concat(presetRows(migration(ORDER_REQUEST_QUEUE)))
            .concat(seeded(migration(NEWS_ACCESS)));
        const expected = Object.entries(DEFAULT_ROLE_PERMISSIONS)
            .flatMap(([role, keys]) => keys.map((k) => `${role}:${k}`))
            .filter((row) => !UNSEEDED.has(row))
            .sort();
        expect([...new Set(actual)].sort()).toEqual(expected);
    });

    // F-47, decision D-24: every role asks about procedures; drafting is preset for ADMIN, MANAGER and SALES only.
    it('seeds the assistant keys per the agreed policy, additively and idempotently', () => {
        const sql = migration(ASSISTANT_ACCESS);
        expect(presetRows(sql).sort()).toEqual(
            [
                'ACCOUNTING:assistant.use',
                'ADMIN:assistant.draft',
                'ADMIN:assistant.use',
                'AUDITOR:assistant.use',
                'MANAGER:assistant.draft',
                'MANAGER:assistant.use',
                'SALES:assistant.draft',
                'SALES:assistant.use',
            ].sort(),
        );
        expect(sql).toContain('ON CONFLICT ("role", "key") DO NOTHING');
        // Nothing is taken away from anyone.
        expect(sql.replace(/^--.*$/gm, '')).not.toMatch(
            /\b(DELETE|UPDATE|DROP|ALTER)\b/i,
        );
    });

    it('seeds the sales rule keys for ADMIN and MANAGER only (F-53)', () => {
        const sql = migration(RULES_ACCESS);
        expect(presetRows(sql).sort()).toEqual([
            'ADMIN:rules.edit',
            'ADMIN:rules.publish',
            'MANAGER:rules.edit',
            'MANAGER:rules.publish',
        ]);
        expect(sql.replace(/^--.*$/gm, '')).not.toMatch(
            /\b(DELETE|DROP)\b\s+(FROM|TABLE|COLUMN)/i,
        );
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
