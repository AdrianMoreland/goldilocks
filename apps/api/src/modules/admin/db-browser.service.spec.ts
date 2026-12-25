import {
    BadRequestException,
    ForbiddenException,
    NotFoundException,
} from '@nestjs/common';
import { DbBrowserService } from './db-browser.service';
import { DbColumnsService } from './db-columns.service';
import { DbRowWriterService } from './db-row-writer.service';

interface Col {
    name: string;
    type: string;
    nullable?: boolean;
    has_default?: boolean;
    generated?: boolean;
    is_pk?: boolean;
}

const col = (c: Col) => ({
    nullable: false,
    has_default: false,
    generated: false,
    is_pk: false,
    ...c,
});

/** What the Postgres catalogue would report. Anything not listed here does not exist. */
const CATALOGUE: Record<string, ReturnType<typeof col>[]> = {
    products: [
        col({ name: 'id', type: 'integer', is_pk: true, has_default: true }),
        col({ name: 'sku', type: 'text' }),
        col({ name: 'name', type: 'text' }),
        col({ name: 'spreadSell', type: 'numeric(10,4)' }),
        col({ name: 'updatedAt', type: 'timestamp with time zone' }),
        col({ name: 'total', type: 'integer', generated: true }),
    ],
    kb_documents: [
        col({ name: 'slug', type: 'text', is_pk: true }),
        col({ name: 'title', type: 'text' }),
    ],
    users: [
        col({ name: 'id', type: 'text', is_pk: true }),
        col({ name: 'email', type: 'text' }),
        col({ name: 'password', type: 'text' }),
    ],
    no_pk_but_writable_like: [col({ name: 'a', type: 'text' })],
    ...Object.fromEntries(
        [
            'notebook_notes',
            'notebook_contacts',
            'notebook_tasks',
            'notebook_quotes',
            'notebook_quote_lines',
        ].map((t) => [t, [col({ name: 'id', type: 'integer', is_pk: true })]]),
    ),
};

interface Call {
    sql: string;
    params: unknown[];
}

function build(
    options: {
        writeRows?: Record<string, unknown>[];
        catalogue?: typeof CATALOGUE;
    } = {},
) {
    const calls: Call[] = [];
    const events: string[] = [];
    const catalogue = options.catalogue ?? CATALOGUE;

    const queryRawUnsafe = jest.fn((sql: string, ...params: unknown[]) => {
        calls.push({ sql, params });
        if (sql.includes('a.attname')) {
            return Promise.resolve(catalogue[params[0] as string] ?? []);
        }
        if (sql.includes('pg_enum')) return Promise.resolve([]);
        if (/^\s*(INSERT|UPDATE|DELETE)/.test(sql)) {
            events.push('write');
            return Promise.resolve(
                (options.writeRows ?? [{ id: 7, sku: 'GB-1' }]).map((row) => ({
                    row,
                })),
            );
        }
        if (sql.includes('count(*)')) return Promise.resolve([{ count: 0 }]);
        return Promise.resolve([]);
    });
    const prisma = {
        $queryRawUnsafe: queryRawUnsafe,
        $transaction: jest.fn(async (run: (tx: unknown) => unknown) => {
            const result = await run(prisma);
            events.push('commit');
            return result;
        }),
    };
    const redis = {
        del: jest.fn(() => {
            events.push('cache');
            return Promise.resolve();
        }),
    };
    const audit = {
        record: jest.fn(() => {
            events.push('audit');
            return Promise.resolve();
        }),
    };
    const historicSpot = {
        invalidate: jest.fn(() => {
            events.push('historic-cache');
            return Promise.resolve();
        }),
    };
    const columns = new DbColumnsService(prisma as never);
    const service = new DbBrowserService(prisma as never, columns);
    const writer = new DbRowWriterService(
        prisma as never,
        redis as never,
        audit as never,
        historicSpot as never,
        columns,
    );
    const sqlOf = (pattern: RegExp) => calls.filter((c) => pattern.test(c.sql));
    const writes = () => sqlOf(/^\s*(INSERT|UPDATE|DELETE)/);
    return {
        service,
        writer,
        prisma,
        redis,
        audit,
        historicSpot,
        calls,
        events,
        writes,
        sqlOf,
    };
}

const page = {
    page: 1,
    pageSize: 50,
    dir: 'asc' as const,
};

describe('DbBrowserService', () => {
    describe('unknown and read-only tables', () => {
        it('answers 404 for a table the catalogue does not list', async () => {
            const { service } = build();
            await expect(service.getRows('nope', page)).rejects.toThrow(
                NotFoundException,
            );
        });

        it.each(['insert', 'update', 'remove'] as const)(
            'refuses to %s on a read-only table and sends no write SQL',
            async (op) => {
                const { writer, writes } = build();
                const run = () => {
                    if (op === 'insert')
                        return writer.insert('users', { email: 'x' }, 'a');
                    if (op === 'update')
                        return writer.update(
                            'users',
                            { id: 'u1' },
                            { email: 'x' },
                            'a',
                        );
                    return writer.remove('users', { id: 'u1' }, 'a');
                };
                await expect(run()).rejects.toThrow(ForbiddenException);
                expect(writes()).toHaveLength(0);
            },
        );

        it('treats a table that is neither listed nor writable as read-only, not as a lookup', async () => {
            const { writer, calls } = build();
            await expect(
                writer.insert('not_a_table', { a: 1 }, 'a'),
            ).rejects.toThrow(ForbiddenException);
            expect(calls).toHaveLength(0);
        });
    });

    describe('hidden columns', () => {
        it('strips the password from the projection and from the column list', async () => {
            const { service, sqlOf } = build();

            const result = await service.getRows('users', page);

            const select = sqlOf(/SELECT to_jsonb|SELECT .*AS row FROM/)[0];
            expect(select.sql).toContain("- ARRAY['password']::text[]");
            expect(result.columns.map((c) => c.name)).toEqual(['id', 'email']);
        });

        it('neither searches nor sorts on a hidden column', async () => {
            const { service, sqlOf } = build();

            await service.getRows('users', {
                ...page,
                sort: 'password',
                search: 'secret',
            });

            const [select] = sqlOf(/AS row FROM/);
            expect(select.sql).toContain(
                "WHERE (to_jsonb(t) - ARRAY['password']::text[])::text ILIKE $1",
            );
            expect(select.sql).not.toContain('ORDER BY "password"');
        });

        it.each([
            ['notebook_notes', 'text'],
            ['notebook_contacts', 'phone'],
            ['notebook_tasks', 'text'],
            ['notebook_tasks', 'dueAt'],
            ['notebook_quotes', 'total'],
            ['notebook_quote_lines', 'unitPrice'],
        ])('strips the content of %s', async (table, column) => {
            const { service, sqlOf } = build();

            await service.getRows(table, page);

            const [select] = sqlOf(/AS row FROM/);
            expect(select.sql).toContain('to_jsonb(t) - ARRAY[');
            expect(select.sql).toContain(`'${column}'`);
        });

        it('lists a hidden column as read-only if it is ever shown', async () => {
            const { service } = build();
            const { columns } = await service.getRows('products', page);
            const total = columns.find((c) => c.name === 'total');
            expect(total?.readOnly).toBe(true);
        });
    });

    describe('identifiers come only from the catalogue', () => {
        const hostile = 'products"; DROP TABLE users; --';

        it('looks a hostile table name up as a bound parameter and 404s', async () => {
            const { service, calls } = build();

            await expect(service.getRows(hostile, page)).rejects.toThrow(
                NotFoundException,
            );

            expect(calls.every((c) => !c.sql.includes('DROP TABLE'))).toBe(
                true,
            );
            expect(calls[0].params).toEqual([hostile]);
        });

        it('never interpolates a sort column from the request', async () => {
            const { service, sqlOf } = build();

            await service.getRows('products', {
                ...page,
                sort: 'id"; DROP TABLE users; --',
            });

            const select = sqlOf(/LIMIT/)[0].sql;
            expect(select).toContain('ORDER BY "id" ASC');
            expect(select).not.toContain('DROP');
        });

        it('sorts by a real column when asked', async () => {
            const { service, sqlOf } = build();
            await service.getRows('products', {
                ...page,
                sort: 'sku',
                dir: 'desc',
            });
            expect(sqlOf(/LIMIT/)[0].sql).toContain(
                'ORDER BY "sku" DESC NULLS LAST',
            );
        });

        it('rejects a hostile column name on insert and update without writing', async () => {
            const { writer, writes } = build();
            const bad = { 'name"; DROP TABLE users; --': 'x' };

            await expect(writer.insert('products', bad, 'a')).rejects.toThrow(
                BadRequestException,
            );
            await expect(
                writer.update('products', { id: 1 }, bad, 'a'),
            ).rejects.toThrow(BadRequestException);
            expect(writes()).toHaveLength(0);
        });

        it('rejects a read-only (generated) column', async () => {
            const { writer, writes } = build();
            await expect(
                writer.insert('products', { total: 5 }, 'a'),
            ).rejects.toThrow(/can't be set/);
            expect(writes()).toHaveLength(0);
        });

        it('quotes identifiers and binds values, so a hostile value cannot reach the SQL text', async () => {
            const { writer, writes } = build();
            const evil = "x'); DROP TABLE users; --";

            await writer.insert('products', { sku: evil, name: 'n' }, 'a');

            const [insert] = writes();
            expect(insert.sql).toContain('INSERT INTO "products"');
            expect(insert.sql).toContain('("sku", "name"');
            expect(insert.sql).not.toContain('DROP');
            expect(insert.params).toContain(evil);
        });
    });

    describe('browsing', () => {
        it('clamps the page size to 200 and the page to 1', async () => {
            const { service, sqlOf } = build();

            const result = await service.getRows('products', {
                ...page,
                page: 0,
                pageSize: 100_000,
            });

            expect(result.pageSize).toBe(200);
            expect(result.page).toBe(1);
            expect(sqlOf(/LIMIT/)[0].sql).toContain('LIMIT 200 OFFSET 0');
        });

        it('binds the search term and escapes LIKE wildcards in it', async () => {
            const { service, sqlOf } = build();

            await service.getRows('products', {
                ...page,
                search: ' 100%_gold\\ ',
            });

            const select = sqlOf(/ILIKE/)[0];
            expect(select.sql).not.toContain('gold');
            expect(select.params).toEqual(['%100\\%\\_gold\\\\%']);
        });
    });

    describe('keys', () => {
        it('requires every primary key column', async () => {
            const { writer, writes } = build();
            await expect(
                writer.update('products', {}, { name: 'x' }, 'a'),
            ).rejects.toThrow(/Missing primary key value "id"/);
            expect(writes()).toHaveLength(0);
        });

        it('refuses a table with no primary key', async () => {
            const { writer } = build({
                catalogue: {
                    ...CATALOGUE,
                    products: [col({ name: 'a', type: 'text' })],
                },
            });
            await expect(
                writer.remove('products', { a: 'x' }, 'a'),
            ).rejects.toThrow(/no primary key/);
        });

        it('casts the key and sets updatedAt on an update', async () => {
            const { writer, writes } = build();

            await writer.update(
                'products',
                { id: 7 },
                { spreadSell: 2.5 },
                'a',
            );

            const [update] = writes();
            expect(update.sql).toContain(
                '"spreadSell" = CAST($1 AS numeric(10,4))',
            );
            expect(update.sql).toContain('"updatedAt" = now()');
            expect(update.sql).toContain('t."id" = CAST($2 AS integer)');
            expect(update.params).toEqual(['2.5', '7']);
        });

        it('refuses an update with nothing to change', async () => {
            const { writer } = build();
            await expect(
                writer.update('products', { id: 1 }, {}, 'a'),
            ).rejects.toThrow(/Nothing to change/);
        });
    });

    describe('writes, audit and cache', () => {
        it('writes, audits inside the transaction, commits, then clears the product cache', async () => {
            const { writer, audit, redis, events, prisma } = build();

            const row = await writer.insert(
                'products',
                { sku: 'GB-1', name: 'Bar' },
                'boss@example.com',
            );

            expect(row).toEqual({ id: 7, sku: 'GB-1' });
            expect(audit.record).toHaveBeenCalledWith(
                'boss@example.com',
                'db',
                'inserted a row into products (7)',
                prisma,
            );
            expect(redis.del).toHaveBeenCalledWith(
                'products:all',
                'public:catalog',
            );
            expect(events).toEqual(['write', 'audit', 'commit', 'cache']);
        });

        it('does not touch any cache for a table that has none', async () => {
            const { writer, redis, historicSpot } = build({
                writeRows: [{ slug: 'pricing' }],
            });
            await writer.update(
                'kb_documents',
                { slug: 'pricing' },
                { title: 'T' },
                'a',
            );
            expect(redis.del).not.toHaveBeenCalled();
            expect(historicSpot.invalidate).not.toHaveBeenCalled();
        });

        // Every writable table, every kind of write: what must be cleared once the commit is done.
        const caches: Record<string, { redis: string[]; historic: boolean }> = {
            products: {
                redis: ['products:all', 'public:catalog'],
                historic: false,
            },
            branches: { redis: ['public:catalog'], historic: false },
            historic_spot_prices: { redis: [], historic: true },
            kb_documents: { redis: [], historic: false },
        };
        const catalogue = {
            ...CATALOGUE,
            branches: [col({ name: 'id', type: 'integer', is_pk: true })],
            historic_spot_prices: [
                col({ name: 'id', type: 'integer', is_pk: true }),
            ],
        };
        const keyOf = (table: string): Record<string, string | number> =>
            table === 'kb_documents' ? { slug: 'pricing' } : { id: 1 };
        const rowOf = (table: string) =>
            table === 'kb_documents' ? { slug: 'pricing' } : { id: 1 };

        describe.each(Object.keys(caches))('%s', (table) => {
            const expected = caches[table];
            const check = async (
                run: (writer: DbRowWriterService) => Promise<unknown>,
            ) => {
                const { writer, redis, historicSpot, events } = build({
                    catalogue,
                    writeRows: [rowOf(table)],
                });
                await run(writer);
                if (expected.redis.length > 0) {
                    expect(redis.del).toHaveBeenCalledWith(...expected.redis);
                    expect(events.indexOf('cache')).toBeGreaterThan(
                        events.indexOf('commit'),
                    );
                } else {
                    expect(redis.del).not.toHaveBeenCalled();
                }
                expect(historicSpot.invalidate).toHaveBeenCalledTimes(
                    expected.historic ? 1 : 0,
                );
            };

            it('clears its caches after an insert', () =>
                check((w) => w.insert(table, {}, 'a')));
            it('clears its caches after an update', () =>
                check((w) =>
                    w.update(
                        table,
                        keyOf(table),
                        table === 'kb_documents' ? { title: 'T' } : { id: 1 },
                        'a',
                    ),
                ));
            it('clears its caches after a delete', () =>
                check((w) => w.remove(table, keyOf(table), 'a')));
        });

        it('has a cache entry for exactly the tables the console can write', async () => {
            const { service, prisma } = build();
            const names = [...Object.keys(caches), 'users'];
            (prisma.$queryRawUnsafe as jest.Mock)
                .mockReset()
                .mockResolvedValueOnce(
                    names.map((name) => ({ name, bytes: 1, estimate: 1 })),
                )
                .mockResolvedValueOnce(
                    names.map((name) => ({ name, count: 1 })),
                );

            const tables = await service.listTables();

            expect(tables.filter((t) => t.writable).map((t) => t.name)).toEqual(
                Object.keys(caches),
            );
        });

        it('answers 404, audits nothing and keeps the cache when no row matched', async () => {
            const { writer, audit, redis } = build({ writeRows: [] });

            await expect(
                writer.remove('products', { id: 99 }, 'a'),
            ).rejects.toThrow(NotFoundException);

            expect(audit.record).not.toHaveBeenCalled();
            expect(redis.del).not.toHaveBeenCalled();
        });

        it('fails the change and keeps the cache when the audit entry cannot be written', async () => {
            const { writer, audit, redis } = build();
            audit.record.mockRejectedValueOnce(new Error('audit down'));

            await expect(
                writer.remove('products', { id: 7 }, 'a'),
            ).rejects.toThrow('audit down');

            expect(redis.del).not.toHaveBeenCalled();
        });

        it('stamps updatedAt on insert when the caller does not give one', async () => {
            const { writer, writes } = build();
            await writer.insert('products', { sku: 'S', name: 'N' }, 'a');
            expect(writes()[0].sql).toContain('now()');
        });

        it('serialises object values as JSON text and null as a real null', async () => {
            const { writer, writes } = build();
            await writer.insert(
                'products',
                { sku: 'S', name: null, spreadSell: { a: 1 } },
                'a',
            );
            expect(writes()[0].params).toEqual(['S', null, '{"a":1}']);
        });
    });

    describe('listTables', () => {
        it('marks only the allow-listed tables writable', async () => {
            const { service, prisma } = build();
            const query = prisma.$queryRawUnsafe as jest.Mock;
            query.mockReset();
            query
                .mockResolvedValueOnce([
                    { name: 'products', bytes: 10, estimate: 3 },
                    { name: 'users', bytes: 20, estimate: -1 },
                ])
                .mockResolvedValueOnce([
                    { name: 'products', count: 3 },
                    { name: 'users', count: 3 },
                ]);

            const tables = await service.listTables();

            expect(tables).toEqual([
                { name: 'products', rows: 3, bytes: 10, writable: true },
                { name: 'users', rows: 3, bytes: 20, writable: false },
            ]);
        });

        it('uses one catalogue read plus one UNION of exact counts for small tables, and the estimate for large ones', async () => {
            const { service, prisma } = build();
            const query = prisma.$queryRawUnsafe as jest.Mock;
            query.mockReset();
            query
                .mockResolvedValueOnce([
                    { name: 'small', bytes: 1, estimate: 12 },
                    { name: 'big"t', bytes: 2, estimate: 2_500_000.4 },
                ])
                .mockResolvedValueOnce([{ name: 'small', count: 14 }]);

            const tables = await service.listTables();

            expect(query).toHaveBeenCalledTimes(2);
            const sql = query.mock.calls[1][0] as string;
            expect(sql).toContain('FROM "small"');
            expect(sql).not.toContain('big');
            expect(tables.map((t) => t.rows)).toEqual([14, 2_500_000]);
        });
    });
});
