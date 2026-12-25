import {
    BadRequestException,
    ForbiddenException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import type { DbColumn } from '@goldilocks/shared-types';
import type { Prisma } from '../../../prisma/generated/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { RedisService } from '../../infrastructure/redis/redis.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import { HistoricSpotCacheStore } from '../metals/historic-spot-cache.store';
import { quote, toParam, type Json } from './db-browser.sql';
import { WRITABLE_TABLES, WRITABLE_TABLES_CACHES } from './db-browser.tables';
import { DbColumnsService } from './db-columns.service';

// Raw SQL skips Prisma's client-side `@updatedAt`, so it is set here.
const UPDATED_AT = 'updatedAt';

type Key = Record<string, string | number>;

/** Insert, update and delete on the writable tables, each audited and followed by its cache clearing. */
@Injectable()
export class DbRowWriterService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly redis: RedisService,
        private readonly audit: AuditLogService,
        private readonly historicSpot: HistoricSpotCacheStore,
        private readonly columns: DbColumnsService,
    ) {}

    async insert(table: string, values: Json, actor: string): Promise<Json> {
        const columns = await this.writableColumns(table);
        const names = this.settableNames(columns, values);
        if (
            columns.some((c) => c.name === UPDATED_AT) &&
            !names.includes(UPDATED_AT)
        ) {
            names.push(UPDATED_AT);
        }

        const params: (string | null)[] = [];
        const placeholders = names.map((name) => {
            if (name === UPDATED_AT && !(name in values)) return 'now()';
            params.push(toParam(values[name]));
            return `CAST($${params.length} AS ${this.typeOf(columns, name)})`;
        });

        const sql = names.length
            ? `INSERT INTO ${quote(table)} AS t (${names.map(quote).join(', ')})
               VALUES (${placeholders.join(', ')}) RETURNING to_jsonb(t) AS row`
            : `INSERT INTO ${quote(table)} AS t DEFAULT VALUES RETURNING to_jsonb(t) AS row`;

        const [{ row }] = await this.audited(
            table,
            actor,
            'inserted a row into',
            (tx) => tx.$queryRawUnsafe<{ row: Json }[]>(sql, ...params),
        );
        return row;
    }

    async update(
        table: string,
        key: Key,
        values: Json,
        actor: string,
    ): Promise<Json> {
        const columns = await this.writableColumns(table);
        const names = this.settableNames(columns, values);
        if (names.length === 0) {
            throw new BadRequestException('Nothing to change.');
        }

        const params: (string | null)[] = [];
        const assignments = names.map((name) => {
            params.push(toParam(values[name]));
            return `${quote(name)} = CAST($${params.length} AS ${this.typeOf(columns, name)})`;
        });
        if (
            columns.some((c) => c.name === UPDATED_AT) &&
            !names.includes(UPDATED_AT)
        ) {
            assignments.push(`${quote(UPDATED_AT)} = now()`);
        }
        const where = this.keyClause(columns, key, params);

        const rows = await this.audited(table, actor, 'edited a row in', (tx) =>
            tx.$queryRawUnsafe<{ row: Json }[]>(
                `UPDATE ${quote(table)} AS t SET ${assignments.join(', ')}
                 WHERE ${where} RETURNING to_jsonb(t) AS row`,
                ...params,
            ),
        );
        return rows[0].row;
    }

    async remove(table: string, key: Key, actor: string): Promise<void> {
        const columns = await this.writableColumns(table);
        const params: (string | null)[] = [];
        const where = this.keyClause(columns, key, params);

        await this.audited(table, actor, 'deleted a row from', (tx) =>
            tx.$queryRawUnsafe<{ row: Json }[]>(
                `DELETE FROM ${quote(table)} AS t WHERE ${where} RETURNING to_jsonb(t) AS row`,
                ...params,
            ),
        );
    }

    // ── internals ──────────────────────────────────────────────────────────

    private async writableColumns(table: string): Promise<DbColumn[]> {
        if (!WRITABLE_TABLES.has(table)) {
            throw new ForbiddenException(
                `"${table}" is read-only in the console.`,
            );
        }
        return this.columns.columnsOf(table);
    }

    private settableNames(columns: DbColumn[], values: Json): string[] {
        const names = Object.keys(values);
        for (const name of names) {
            const column = columns.find((c) => c.name === name);
            if (!column) {
                throw new BadRequestException(`Unknown column "${name}".`);
            }
            if (column.readOnly) {
                throw new BadRequestException(`Column "${name}" can't be set.`);
            }
        }
        return names;
    }

    private typeOf(columns: DbColumn[], name: string): string {
        return columns.find((c) => c.name === name)!.type;
    }

    private keyClause(
        columns: DbColumn[],
        key: Key,
        params: (string | null)[],
    ) {
        const pk = columns.filter((c) => c.isPrimaryKey);
        if (pk.length === 0) {
            throw new BadRequestException('This table has no primary key.');
        }
        return pk
            .map((c) => {
                if (!(c.name in key)) {
                    throw new BadRequestException(
                        `Missing primary key value "${c.name}".`,
                    );
                }
                params.push(String(key[c.name]));
                return `t.${quote(c.name)} = CAST($${params.length} AS ${c.type})`;
            })
            .join(' AND ');
    }

    /**
     * Runs a write and its audit entry in one transaction, so a committed edit always has its entry
     * (and a failed audit insert undoes the edit). The cache is cleared only after the commit,
     * otherwise a rolled-back write would still have evicted good data.
     */
    private async audited(
        table: string,
        actor: string,
        verb: string,
        write: (tx: Prisma.TransactionClient) => Promise<{ row: Json }[]>,
    ): Promise<{ row: Json }[]> {
        const rows = await this.prisma.$transaction(async (tx) => {
            const written = await write(tx);
            if (written.length === 0)
                throw new NotFoundException('Row not found.');

            const { row } = written[0];
            const id = [row.id, row.sku, row.slug].find(
                (v): v is string | number =>
                    typeof v === 'string' || typeof v === 'number',
            );
            await this.audit.record(
                actor,
                'db',
                `${verb} ${table}${id !== undefined ? ` (${id})` : ''}`,
                tx,
            );
            return written;
        });

        const caches = WRITABLE_TABLES_CACHES[table];
        if (caches.redisKeys.length > 0) {
            await this.redis.del(...caches.redisKeys);
        }
        if (caches.historicSpot) await this.historicSpot.invalidate();
        return rows;
    }
}
