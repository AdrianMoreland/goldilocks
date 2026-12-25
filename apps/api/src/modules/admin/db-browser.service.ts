import { Injectable } from '@nestjs/common';
import type { DbRowsResponse, DbTableSummary } from '@goldilocks/shared-types';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { quote, type Json } from './db-browser.sql';
import { HIDDEN_COLUMNS, WRITABLE_TABLES } from './db-browser.tables';
import { DbColumnsService } from './db-columns.service';

const MAX_PAGE_SIZE = 200;

// Tables the planner thinks hold fewer rows than this get an exact count; bigger ones show the estimate.
const EXACT_COUNT_BELOW = 10_000;

/**
 * The read side of a Supabase-style table browser over the `public` schema; the write side is
 * DbRowWriterService. Table and column names are only ever taken from the Postgres catalogue - a name
 * from the request is looked up there, never interpolated - and every value is a bound parameter.
 */
@Injectable()
export class DbBrowserService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly columns: DbColumnsService,
    ) {}

    /**
     * Two round trips however many tables there are: one catalogue read (size + planner estimate), then one
     * UNION ALL of exact counts for the tables the estimate says are small. Large tables keep the estimate
     * (reltuples), which avoids a full scan per table on every poll; -1 means never analysed, so it counts as small.
     */
    async listTables(): Promise<DbTableSummary[]> {
        const tables = await this.prisma.$queryRawUnsafe<
            { name: string; bytes: number; estimate: number }[]
        >(
            `SELECT c.relname AS name, pg_total_relation_size(c.oid)::float8 AS bytes,
                    c.reltuples::float8 AS estimate
             FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
             WHERE n.nspname = 'public' AND c.relkind = 'r'
             ORDER BY c.relname`,
        );

        // Names come from the catalogue above and are quoted; the literal is bound-free but only ever a catalogue name.
        const small = tables.filter((t) => t.estimate < EXACT_COUNT_BELOW);
        const exact = new Map<string, number>();
        if (small.length > 0) {
            const rows = await this.prisma.$queryRawUnsafe<
                { name: string; count: number }[]
            >(
                small
                    .map(
                        (t) =>
                            `SELECT '${t.name.replace(/'/g, "''")}' AS name, count(*)::int AS count FROM ${quote(t.name)}`,
                    )
                    .join(' UNION ALL '),
            );
            for (const r of rows) exact.set(r.name, Number(r.count));
        }

        return tables.map((t) => ({
            name: t.name,
            rows: exact.get(t.name) ?? Math.max(0, Math.round(t.estimate)),
            bytes: Number(t.bytes),
            writable: WRITABLE_TABLES.has(t.name),
        }));
    }

    async databaseBytes(): Promise<number> {
        const [{ bytes }] = await this.prisma.$queryRawUnsafe<
            { bytes: number }[]
        >(`SELECT pg_database_size(current_database())::float8 AS bytes`);
        return Number(bytes);
    }

    async getRows(
        table: string,
        options: {
            page: number;
            pageSize: number;
            sort?: string;
            dir: 'asc' | 'desc';
            search?: string;
        },
    ): Promise<DbRowsResponse> {
        const columns = await this.columns.columnsOf(table);
        const pageSize = Math.min(Math.max(options.pageSize, 1), MAX_PAGE_SIZE);
        const page = Math.max(options.page, 1);

        const hidden = HIDDEN_COLUMNS[table] ?? [];
        const projection = hidden.length
            ? `to_jsonb(t) - ARRAY[${hidden.map((h) => `'${h.replace(/'/g, "''")}'`).join(',')}]::text[]`
            : 'to_jsonb(t)';

        // A hidden column can be neither sorted nor searched: the order or the match count would give it away.
        const visible = columns.filter((c) => !hidden.includes(c.name));
        const sortColumn =
            visible.find((c) => c.name === options.sort) ??
            visible.find((c) => c.isPrimaryKey) ??
            visible[0];
        const direction = options.dir === 'asc' ? 'ASC' : 'DESC';

        const search = options.search?.trim();
        const searched = hidden.length ? `(${projection})::text` : 't::text';
        const where = search ? `WHERE ${searched} ILIKE $1` : '';
        const searchParams = search
            ? [`%${search.replace(/[\\%_]/g, '\\$&')}%`]
            : [];

        const [rows, [{ count }]] = await Promise.all([
            this.prisma.$queryRawUnsafe<{ row: Json }[]>(
                `SELECT ${projection} AS row FROM ${quote(table)} t ${where}
                 ORDER BY ${quote(sortColumn.name)} ${direction} NULLS LAST
                 LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
                ...searchParams,
            ),
            this.prisma.$queryRawUnsafe<{ count: number }[]>(
                `SELECT count(*)::int AS count FROM ${quote(table)} t ${where}`,
                ...searchParams,
            ),
        ]);

        return {
            table,
            writable: WRITABLE_TABLES.has(table),
            columns: visible,
            rows: rows.map((r) => r.row),
            total: count,
            page,
            pageSize,
        };
    }
}
