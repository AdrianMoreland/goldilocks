import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

const PRISMA = join(__dirname, '..', 'prisma');
const SWEEP = '20261218130000_enable_rls_all_tables';
// Tables that exist in production but were never created by a migration file (pre-baseline); covered by the sweep's DO block.
const LEGACY_UNMIGRATED = [
    'branches',
    'fetch_attempts',
    'kb_documents',
    'ai_question_logs',
    'ai_answer_cache',
    'market_mode_state',
    'roadmap_document',
    'audit_log',
];

describe('RLS guard', () => {
    const schema = readFileSync(join(PRISMA, 'schema.prisma'), 'utf8');
    const tables = [
        ...schema.matchAll(/^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm),
    ].map((m) => /@@map\("([^"]+)"\)/.exec(m[2])?.[1] ?? m[1]);
    const folders = readdirSync(join(PRISMA, 'migrations'))
        .filter((f) => /^\d+_/.test(f))
        .sort();
    const sql = new Map(
        folders.map((f) => [
            f,
            readFileSync(
                join(PRISMA, 'migrations', f, 'migration.sql'),
                'utf8',
            ),
        ]),
    );

    it('has the sweep migration covering all existing public tables', () => {
        const s = sql.get(SWEEP) ?? '';
        expect(s).toMatch(/FROM pg_tables WHERE schemaname = 'public'/);
        expect(s).toMatch(/ENABLE ROW LEVEL SECURITY/);
    });

    it('parses models', () => {
        expect(tables.length).toBeGreaterThan(20);
    });

    it.each(tables)('table %s has RLS enabled', (table) => {
        const created = folders.find((f) =>
            new RegExp(`CREATE TABLE\\s+"?${table}"?[\\s(]`, 'i').test(
                sql.get(f)!,
            ),
        );
        const explicit = [...sql.values()].some((s) =>
            new RegExp(
                `ALTER TABLE\\s+(?:ONLY\\s+)?(?:"?public"?\\.)?"?${table}"?\\s+ENABLE ROW LEVEL SECURITY`,
                'i',
            ).test(s),
        );
        const coveredBySweep =
            created === undefined
                ? LEGACY_UNMIGRATED.includes(table)
                : created <= SWEEP;
        expect(explicit || coveredBySweep).toBe(true);
    });
});
