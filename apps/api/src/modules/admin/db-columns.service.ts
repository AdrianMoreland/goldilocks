import { Injectable, NotFoundException } from '@nestjs/common';
import type { DbColumn } from '@goldilocks/shared-types';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { HIDDEN_COLUMNS } from './db-browser.tables';

interface ColumnRow {
    name: string;
    type: string;
    nullable: boolean;
    has_default: boolean;
    generated: boolean;
    is_pk: boolean;
}

/** What the Postgres catalogue says a public table holds. Reads and writes both take their names from here. */
@Injectable()
export class DbColumnsService {
    constructor(private readonly prisma: PrismaService) {}

    /** Looks the table up in the catalogue; a name that isn't a real public table is a 404, never SQL. */
    async columnsOf(table: string): Promise<DbColumn[]> {
        const rows = await this.prisma.$queryRawUnsafe<ColumnRow[]>(
            `SELECT a.attname AS name,
                    format_type(a.atttypid, a.atttypmod) AS type,
                    NOT a.attnotnull AS nullable,
                    (a.atthasdef OR a.attidentity <> '') AS has_default,
                    a.attgenerated <> '' AS generated,
                    COALESCE(i.indisprimary, false) AS is_pk
             FROM pg_class c
             JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
             JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
             LEFT JOIN pg_index i ON i.indrelid = c.oid AND i.indisprimary AND a.attnum = ANY (i.indkey)
             WHERE c.relname = $1 AND c.relkind = 'r'
             ORDER BY a.attnum`,
            table,
        );
        if (rows.length === 0) {
            throw new NotFoundException(`Table "${table}" not found.`);
        }
        const hidden = HIDDEN_COLUMNS[table] ?? [];
        const enums = await this.enumValues();
        return rows.map((r) => ({
            name: r.name,
            type: r.type,
            nullable: r.nullable,
            hasDefault: r.has_default,
            isPrimaryKey: r.is_pk,
            readOnly: r.generated || hidden.includes(r.name),
            enumValues: enums.get(r.type.replace(/"/g, '')),
        }));
    }

    /** Postgres enum name -> its labels in declared order, so the editor can offer a dropdown. */
    private async enumValues(): Promise<Map<string, string[]>> {
        const rows = await this.prisma.$queryRawUnsafe<
            { name: string; labels: string[] }[]
        >(
            `SELECT t.typname::text AS name, array_agg(e.enumlabel::text ORDER BY e.enumsortorder) AS labels
             FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid
             GROUP BY t.typname`,
        );
        return new Map(rows.map((r) => [r.name, r.labels]));
    }
}
