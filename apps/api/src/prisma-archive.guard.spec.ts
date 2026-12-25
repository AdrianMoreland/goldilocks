import { readFileSync } from 'fs';
import { join } from 'path';

const PRISMA = join(__dirname, '..', 'prisma');
const MIGRATION = '20261224200000_archive_unused_roadmap_tables';
const TABLES = ['roadmap_sync_state', 'roadmap_snapshot'];

describe('archived roadmap tables', () => {
    const statements = readFileSync(
        join(PRISMA, 'migrations', MIGRATION, 'migration.sql'),
        'utf8',
    )
        .replace(/--.*$/gm, '')
        .split(';')
        .map((s) => s.trim())
        .filter(Boolean);

    it('only creates the archive schema and moves the two tables into it', () => {
        expect(statements).toEqual([
            'CREATE SCHEMA IF NOT EXISTS "archive"',
            ...TABLES.map(
                (t) => `ALTER TABLE "public"."${t}" SET SCHEMA "archive"`,
            ),
        ]);
    });

    it.each(TABLES)('table %s is no longer a Prisma model', (table) => {
        const schema = readFileSync(join(PRISMA, 'schema.prisma'), 'utf8');
        expect(schema).not.toContain(`@@map("${table}")`);
    });
});
