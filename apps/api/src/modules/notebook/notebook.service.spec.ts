import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PERMISSION_KEY } from '../../common/decorators/permission.decorator';
import { NotebookController } from './notebook.controller';
import { NotebookService } from './notebook.service';
import { phoneKey } from './notebook-contact';

type Row = Record<string, any>;

/**
 * A small in-memory stand-in for the notebook tables that really applies `where`, so a query that forgot the author
 * would return someone else's row and fail the test.
 */
function fakeDb() {
    const tables: Record<string, Row[]> = {
        notebookNote: [],
        notebookContact: [],
        notebookTask: [],
        notebookQuote: [],
        notebookQuoteLine: [],
        customer: [{ id: 5, name: 'Test Customer', missingFromImport: false }],
        trade: [],
        zohoInvoice: [],
    };
    let ids = 0;

    // Relations the service filters or includes: [table, foreign key on this row] or [table, key on the other row].
    const one: Record<string, [string, string]> = {
        'notebookNote.contact': ['notebookContact', 'contactId'],
        'notebookTask.note': ['notebookNote', 'noteId'],
        'notebookQuote.note': ['notebookNote', 'noteId'],
    };
    const many: Record<string, [string, string]> = {
        'notebookNote.tasks': ['notebookTask', 'noteId'],
        'notebookNote.quotes': ['notebookQuote', 'noteId'],
        'notebookQuote.lines': ['notebookQuoteLine', 'quoteId'],
        'notebookContact.notes': ['notebookNote', 'contactId'],
    };

    function matches(table: string, row: Row, where: Row = {}): boolean {
        return Object.entries(where).every(([key, want]) => {
            if (want === undefined) return true;
            if (key === 'OR')
                return (want as Row[]).some((w) => matches(table, row, w));
            const relation = `${table}.${key}`;
            if (one[relation]) {
                const [other, fk] = one[relation];
                const found = tables[other].find((r) => r.id === row[fk]);
                return !!found && matches(other, found, want);
            }
            if (many[relation]) {
                const [other, fk] = many[relation];
                const held = tables[other].filter((r) => r[fk] === row.id);
                if (want.some)
                    return held.some((r) => matches(other, r, want.some));
                if (want.none)
                    return !held.some((r) => matches(other, r, want.none));
            }
            if (want === null || typeof want !== 'object')
                return row[key] === want;
            if (want instanceof Date) return row[key] === want;
            const value = row[key];
            if ('not' in want) return value !== want.not;
            if ('in' in want) return want.in.includes(value);
            if ('notIn' in want) return !want.notIn.includes(value);
            if ('contains' in want)
                return String(value ?? '')
                    .toLowerCase()
                    .includes(String(want.contains).toLowerCase());
            if ('equals' in want)
                return (
                    String(value).toLowerCase() === want.equals.toLowerCase()
                );
            if ('lte' in want) return !!value && value <= want.lte;
            if ('gt' in want) return !!value && value > want.gt;
            return false;
        });
    }

    function shape(table: string, row: Row, include: Row = {}): Row {
        const out = { ...row };
        for (const [key, spec] of Object.entries(include)) {
            const relation = `${table}.${key}`;
            const nested = typeof spec === 'object' ? (spec as Row) : {};
            const deeper = nested.include ?? nested.select;
            if (one[relation]) {
                const [other, fk] = one[relation];
                const found = tables[other].find((r) => r.id === row[fk]);
                out[key] = found ? shape(other, found, deeper) : null;
            } else if (many[relation]) {
                const [other, fk] = many[relation];
                let held = tables[other].filter(
                    (r) => r[fk] === row.id && matches(other, r, nested.where),
                );
                if (nested.orderBy?.version === 'desc')
                    held = held.sort((a, b) => b.version - a.version);
                out[key] = held
                    .slice(0, nested.take)
                    .map((r) => shape(other, r, nested.include));
            }
        }
        return out;
    }

    function add(table: string, data: Row): Row {
        const { lines, ...rest } = data;
        const now = new Date();
        const row: Row = { id: ++ids, createdAt: now, updatedAt: now };
        for (const [k, v] of Object.entries(rest))
            if (v !== undefined) row[k] = v;
        if (table === 'notebookNote')
            row.corrections = data.corrections ?? null;
        if (table === 'notebookTask') {
            row.dueAt ??= null;
            row.doneAt ??= null;
        }
        tables[table].push(row);
        for (const line of lines?.create ?? [])
            add('notebookQuoteLine', { ...line, quoteId: row.id });
        return row;
    }

    const model = (table: string) => {
        const where = (w?: Row) =>
            tables[table].filter((r) => matches(table, r, w));
        const findMany = async (a: Row = {}) => {
            let rows = where(a.where);
            if (a.orderBy?.version === 'desc')
                rows = [...rows].sort((x, y) => y.version - x.version);
            return rows
                .slice(a.skip ?? 0, (a.skip ?? 0) + (a.take ?? rows.length))
                .map((r) => shape(table, r, a.include));
        };
        const remove = (w: Row) => {
            const gone = where(w);
            tables[table] = tables[table].filter((r) => !gone.includes(r));
            return { count: gone.length };
        };
        return {
            findMany: jest.fn(findMany),
            findFirst: jest.fn(
                async (a: Row) => (await findMany(a))[0] ?? null,
            ),
            findUnique: jest.fn(
                async (a: Row) => (await findMany(a))[0] ?? null,
            ),
            count: jest.fn(async (a: Row) => where(a.where).length),
            create: jest.fn(async (a: Row) =>
                shape(table, add(table, a.data), a.include),
            ),
            update: jest.fn(async (a: Row) => {
                const row = where(a.where)[0];
                for (const [k, v] of Object.entries(a.data as Row))
                    if (v !== undefined) row[k] = v;
                return shape(table, row, a.include);
            }),
            updateMany: jest.fn(async (a: Row) => {
                const rows = where(a.where);
                for (const row of rows) Object.assign(row, a.data);
                return { count: rows.length };
            }),
            deleteMany: jest.fn(async (a: Row) => remove(a.where)),
            groupBy: jest.fn(async () => []),
        };
    };

    const prisma: Row = Object.fromEntries(
        Object.keys(tables).map((t) => [t, model(t)]),
    );
    prisma.$transaction = jest.fn(async (run: (tx: unknown) => unknown) =>
        run(prisma),
    );
    return { prisma, tables };
}

const AUTHOR = { id: 'author', branchId: 1 };
// An admin is a user like any other here: the service is given no role at all.
const OTHERS = [
    ['another user', { id: 'colleague', branchId: 1 }],
    ['another admin', { id: 'admin', branchId: null, admin: true }],
] as const;

function build() {
    const db = fakeDb();
    const trade = {
        calculateCart: jest.fn(async (r: Row) => ({
            metalType: r.metalType,
            transactionType: r.transactionType,
            spot: r.customSpot ?? 3000,
            lines: r.items.map((i: Row) => ({
                productId: i.productId,
                product: `Product ${i.productId}`,
                sku: `SKU${i.productId}`,
                weight: 31.1035,
                quantity: i.quantity,
                percent: i.percent,
                unitPrice: 100.1,
                lineTotal: 100.1 * i.quantity,
            })),
        })),
    };
    const service = new NotebookService(db.prisma as never, trade as never);
    return { ...db, trade, service };
}

async function withNote() {
    const ctx = build();
    const note = await ctx.service.create(AUTHOR, {
        type: 'quote',
        text: 'quote\nTest Person\n087 123 4567\n3x 1oz bar',
        contact: { name: 'Test Person', phone: '087 123 4567' },
        tasks: [{ text: 'ring back' }],
    });
    const quote = await ctx.service.createQuote(AUTHOR, note.id, {
        side: 'buying',
        carts: [
            {
                metalType: 'GOLD',
                items: [{ productId: 1, quantity: 3, percent: 3.5 }],
            },
        ],
    });
    return { ...ctx, note, quote, taskId: note.tasks[0].id };
}

describe.each(OTHERS)('NotebookService refuses %s', (_who, other) => {
    it('cannot read, change or delete the note, its to-dos or its quotes', async () => {
        const { service, tables, trade, note, quote, taskId } =
            await withNote();
        const before = JSON.stringify(tables);
        trade.calculateCart.mockClear();

        for (const attempt of [
            () => service.get(other, note.id),
            () => service.update(other, note.id, { text: 'changed' }),
            () => service.update(other, note.id, { tasks: [] }),
            () => service.update(other, note.id, { contact: null }),
            () => service.remove(other, note.id),
            () => service.updateTask(other, taskId, { done: true }),
            () =>
                service.createQuote(other, note.id, {
                    side: 'buying',
                    carts: [
                        {
                            metalType: 'GOLD',
                            items: [{ productId: 1, quantity: 1, percent: 1 }],
                        },
                    ],
                }),
            () => service.reprice(other, quote.id, {}),
            () => service.markSent(other, quote.id),
        ]) {
            await expect(attempt()).rejects.toThrow(NotFoundException);
        }
        expect(JSON.stringify(tables)).toBe(before);
        expect(trade.calculateCart).not.toHaveBeenCalled();
    });

    it('sees nothing in search, today or the contact lookup', async () => {
        const { service } = await withNote();
        const all = { limit: 50, offset: 0 };
        expect(await service.search(other, all)).toEqual({
            total: 0,
            rows: [],
        });
        expect(await service.search(other, { ...all, q: 'Test' })).toEqual({
            total: 0,
            rows: [],
        });
        expect(await service.today(other)).toEqual({
            tasks: [],
            collections: [],
            waitingQuotes: [],
        });
        expect(
            await service.findContacts(other, { phone: '0871234567' }),
        ).toEqual([]);
    });

    it('cannot take over the contact by its id', async () => {
        const { service, tables, note } = await withNote();
        await expect(
            service.create(other, { contactId: note.contact!.id }),
        ).rejects.toThrow(NotFoundException);
        expect(tables.notebookNote).toHaveLength(1);
    });
});

describe('NotebookService for the author', () => {
    it('keeps the text exactly, finds the contact by phone however it is typed', async () => {
        const { service, note } = await withNote();
        expect(note.text).toBe('quote\nTest Person\n087 123 4567\n3x 1oz bar');
        expect(note.status).toBe('missing');
        const found = await service.findContacts(AUTHOR, {
            phone: '+353 87 123 4567',
        });
        expect(found.map((c) => c.name)).toEqual(['Test Person']);
        const hits = await service.search(AUTHOR, {
            q: '087 123',
            limit: 50,
            offset: 0,
        });
        expect(hits.total).toBe(1);
    });

    it.each([
        ['other corrections', { type: 'quote' }],
        ['no corrections', null],
    ])(
        'keeps the mark of a quote closed from the sheet when the window saves %s',
        async (_what, sent) => {
            const { service, tables, note } = await withNote();
            const sheetClosed = '2026-10-05T10:00:00.000Z';
            tables.notebookNote[0].corrections = { sheetClosed };
            const saved = await service.update(AUTHOR, note.id, {
                corrections: sent,
            });
            expect(saved.corrections).toEqual({ ...sent, sheetClosed });
        },
    );

    it('lists every note of a person by phone or linked customer, never another author’s', async () => {
        const { service, tables } = await withNote();
        tables.notebookNote.length = 0;
        tables.notebookContact.length = 0;
        const make = (who: typeof AUTHOR, text: string, contact: object) =>
            service.create(who, { text, contact });
        const first = await make(AUTHOR, 'first', {
            name: 'Test Person',
            phone: '087 123 4567',
        });
        await make(AUTHOR, 'by phone', {
            name: 'Test Person',
            phone: '+353 87 123 4567',
            customerId: 5,
        });
        const linked = await make(AUTHOR, 'by customer', {
            name: 'Test Person',
            customerId: 5,
        });
        await make(AUTHOR, 'same name only', { name: 'Test Person' });
        const other = { ...AUTHOR, id: 'someone-else' };
        const theirs = await make(other, 'theirs', {
            name: 'Test Person',
            phone: '087 123 4567',
            customerId: 5,
        });

        const texts = async (contactId: number) =>
            (await service.search(AUTHOR, { contactId } as any)).rows
                .map((r) => r.text)
                .sort();
        expect(await texts(first.contact!.id)).toEqual(['by phone', 'first']);
        expect(await texts(linked.contact!.id)).toEqual([
            'by customer',
            'by phone',
        ]);
        expect(await texts(theirs.contact!.id)).toEqual([]);
    });

    it('never overwrites a contact another note uses', async () => {
        const { service, tables, note } = await withNote();
        const second = await service.create(AUTHOR, {
            contactId: note.contact!.id,
        });
        await service.update(AUTHOR, second.id, {
            contact: { name: 'Somebody Else' },
        });
        expect((await service.get(AUTHOR, note.id)).contact!.name).toBe(
            'Test Person',
        );
        expect((await service.get(AUTHOR, second.id)).contact!.name).toBe(
            'Somebody Else',
        );
        expect(tables.notebookContact).toHaveLength(2);
    });

    it.each([
        ['linking', null, 5],
        ['relinking', 5, 6],
        ['unlinking', 5, null],
    ])(
        'leaves the other note alone when %s a customer on a shared contact',
        async (_what, before, after) => {
            const { service, tables, note } = await withNote();
            tables.customer.push({ id: 6, name: 'Second Customer' });
            await service.update(AUTHOR, note.id, {
                contact: { customerId: before },
            });
            const second = await service.create(AUTHOR, {
                contactId: note.contact!.id,
            });
            const changed = await service.update(AUTHOR, second.id, {
                contact: { customerId: after },
            });
            expect(changed.contact).toMatchObject({
                name: 'Test Person',
                phone: '087 123 4567',
                customerId: after,
            });
            expect(
                (await service.get(AUTHOR, note.id)).contact!.customerId,
            ).toBe(before);
        },
    );

    it.each([
        ['its own', false],
        ['a shared', true],
    ])(
        'does not carry the old details to a new name on %s contact',
        async (_what, shared) => {
            const { service, note } = await withNote();
            await service.update(AUTHOR, note.id, {
                contact: { email: 'test@example.com', customerId: 5 },
            });
            const edited = shared
                ? await service.create(AUTHOR, { contactId: note.contact!.id })
                : note;
            const renamed = await service.update(AUTHOR, edited.id, {
                contact: { name: 'Somebody Else' },
            });
            expect(renamed.contact).toMatchObject({
                name: 'Somebody Else',
                phone: null,
                email: null,
                customerId: null,
            });
            const found = await service.findContacts(AUTHOR, {
                phone: '0871234567',
            });
            expect(found.map((c) => c.name)).toEqual(
                shared ? ['Test Person'] : [],
            );
        },
    );

    it('removes contact details with the last note that used them', async () => {
        const { service, tables, note } = await withNote();
        await service.remove(AUTHOR, note.id);
        expect(tables.notebookContact).toHaveLength(0);
    });

    it('links a customer only when told to, and shows only name, last order and open orders', async () => {
        const { service, note } = await withNote();
        expect(note.customer).toBeNull();
        const linked = await service.update(AUTHOR, note.id, {
            contact: { customerId: 5 },
        });
        expect(linked.customer).toEqual({
            id: 5,
            name: 'Test Customer',
            lastOrder: null,
            openOrders: 0,
        });
        await expect(
            service.update(AUTHOR, note.id, { contact: { customerId: 99 } }),
        ).rejects.toThrow(BadRequestException);
    });

    it("leaves the trade sheet's quote rows out of the last order", async () => {
        const { service, prisma, tables } = build();
        tables.customer.push({ id: 5, name: 'Test Customer' });

        await service.findCustomers('Test');

        for (const [args] of prisma.trade.groupBy.mock.calls) {
            expect(args.where.state).toEqual({ not: 'QUOTE' });
        }
        expect(prisma.trade.groupBy).toHaveBeenCalledTimes(2);
    });

    it('prices through calculateCart, keeps the old version on re-price and marks a sent quote', async () => {
        const { service, trade, note, quote } = await withNote();
        expect(quote).toMatchObject({ version: 1, total: 300.3, sentAt: null });
        expect(trade.calculateCart).toHaveBeenLastCalledWith({
            metalType: 'GOLD',
            transactionType: 'buying',
            items: [{ productId: 1, quantity: 3, percent: 3.5 }],
        });

        const again = await service.reprice(AUTHOR, quote.id, {
            spots: { GOLD: 3100 },
        });
        expect(again.version).toBe(2);
        expect(again.lines[0].spot).toBe(3100);
        await service.markSent(AUTHOR, again.id);
        const saved = await service.get(AUTHOR, note.id);
        expect(saved.status).toBe('sent');
        expect(saved.quotes.map((q) => [q.version, q.lines[0].spot])).toEqual([
            [2, 3100],
            [1, 3000],
        ]);
    });

    it('asks for follow-up only two days after a quote went out', async () => {
        const { service, quote } = await withNote();
        await service.markSent(AUTHOR, quote.id);
        expect((await service.today(AUTHOR)).waitingQuotes).toHaveLength(0);
        const later = new Date(Date.now() + 3 * 86_400_000);
        const waiting = (await service.today(AUTHOR, later)).waitingQuotes;
        expect(waiting).toHaveLength(1);
        // What the Today view needs to show the total as the note does, with or without the fee.
        expect(waiting[0].latestQuote!.lines).toEqual(quote.lines);
        expect(waiting[0]).toHaveProperty('corrections');
    });

    it('ticks to-dos, replaces the list and rejects another note’s to-do', async () => {
        const { service, note, taskId } = await withNote();
        expect(
            (await service.updateTask(AUTHOR, taskId, { done: true })).done,
        ).toBe(true);
        const next = await service.update(AUTHOR, note.id, {
            tasks: [{ id: taskId, text: 'ring back at 3' }, { text: 'new' }],
        });
        expect(next.tasks.map((t) => [t.text, t.done])).toEqual([
            ['ring back at 3', true],
            ['new', false],
        ]);
        const other = await service.create(AUTHOR, { type: 'task' });
        await expect(
            service.update(AUTHOR, other.id, {
                tasks: [{ id: taskId, text: 'x' }],
            }),
        ).rejects.toThrow(BadRequestException);
    });

    it('keeps statuses to the ones of the note type', async () => {
        const { service } = build();
        const task = await service.create(AUTHOR, { type: 'task' });
        expect(task.status).toBe('open');
        await expect(
            service.update(AUTHOR, task.id, { status: 'won' }),
        ).rejects.toThrow(BadRequestException);
        const changed = await service.update(AUTHOR, task.id, {
            type: 'collect',
        });
        expect(changed.status).toBe('check_safe');
    });
});

describe('NotebookService while a note is handed over', () => {
    const cart = {
        metalType: 'GOLD' as const,
        items: [{ productId: 1, quantity: 1, percent: 1 }],
    };

    it('adds no quote to a note handed over while it was being priced', async () => {
        const { service, tables, trade, note } = await withNote();
        const price = trade.calculateCart.getMockImplementation()!;
        trade.calculateCart.mockImplementation(async (r: Row) => {
            tables.notebookNote[0].authorId = 'receiver';
            return price(r);
        });

        await expect(
            service.createQuote(AUTHOR, note.id, {
                side: 'buying',
                carts: [cart],
            }),
        ).rejects.toThrow(NotFoundException);
        expect(tables.notebookQuote).toHaveLength(1);
    });

    it('writes nothing from a save that read the note before the hand over', async () => {
        const { service, prisma, tables, note } = await withNote();
        const stale = { ...tables.notebookNote[0] };
        tables.notebookNote[0].authorId = 'receiver';
        prisma.notebookNote.findFirst.mockResolvedValueOnce(stale);
        const before = JSON.stringify(tables);

        await expect(
            service.update(AUTHOR, note.id, {
                text: 'late autosave',
                contact: { name: 'Somebody Else' },
                tasks: [],
            }),
        ).rejects.toThrow(NotFoundException);
        expect(JSON.stringify(tables)).toBe(before);
    });
});

describe('phoneKey', () => {
    it.each(['087 123 4567', '+353 87 123 4567', '00353871234567'])(
        'reads %s as the same number',
        (typed) => expect(phoneKey(typed)).toBe('0871234567'),
    );
});

describe('NotebookController', () => {
    it('needs page.notebook on every route', () => {
        expect(Reflect.getMetadata(PERMISSION_KEY, NotebookController)).toBe(
            'page.notebook',
        );
    });
});
