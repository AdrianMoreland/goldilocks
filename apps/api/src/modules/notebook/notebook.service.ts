import {
    BadRequestException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import {
    NOTEBOOK_FOLLOW_UP_DAYS,
    NOTEBOOK_STATUSES,
    NotebookSearchRequestSchema,
    type NotebookContact,
    type NotebookContactLookup,
    type NotebookCorrections,
    type NotebookCustomer,
    type NotebookNote,
    type NotebookNoteCreate,
    type NotebookNoteSummary,
    type NotebookNoteType,
    type NotebookNoteUpdate,
    type NotebookQuote,
    type NotebookQuoteCreate,
    type NotebookRepriceRequest,
    type NotebookSearchRequest,
    type NotebookSearchResponse,
    type NotebookStatus,
    type NotebookTask,
    type NotebookTaskInput,
    type NotebookTaskUpdate,
    type NotebookTodayResponse,
    type NotebookWaitingQuote,
    type TradeTransactionType,
} from '@goldilocks/shared-types';
import { Prisma } from '../../../prisma/generated/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { TradeService } from '../trade/trade.service';
import {
    dropUnusedContacts,
    phoneKey,
    resolveContact,
} from './notebook-contact';

export interface NotebookAuthor {
    id: string;
    branchId: number | null;
}

const DAY_MS = 86_400_000;
const CUSTOMER_MATCHES = 8;
const TODAY_ROWS = 200;

const noteInclude = {
    contact: true,
    tasks: { orderBy: { position: 'asc' } },
    quotes: {
        orderBy: { version: 'desc' },
        include: { lines: { orderBy: { position: 'asc' } } },
    },
} satisfies Prisma.NotebookNoteInclude;

const summaryInclude = {
    contact: true,
    tasks: { where: { doneAt: null }, select: { id: true } },
    quotes: { orderBy: { version: 'desc' }, take: 1 },
} satisfies Prisma.NotebookNoteInclude;

const waitingInclude = {
    ...summaryInclude,
    quotes: {
        ...summaryInclude.quotes,
        include: { lines: { orderBy: { position: 'asc' } } },
    },
} satisfies Prisma.NotebookNoteInclude;

type NoteRow = Prisma.NotebookNoteGetPayload<{ include: typeof noteInclude }>;
type SummaryRow = Prisma.NotebookNoteGetPayload<{
    include: typeof summaryInclude;
}>;
type WaitingRow = Prisma.NotebookNoteGetPayload<{
    include: typeof waitingInclude;
}>;
type QuoteRow = NoteRow['quotes'][number];

const toContact = (
    c: {
        id: number;
        name: string | null;
        email: string | null;
        phone: string | null;
        customerId: number | null;
    } | null,
): NotebookContact | null =>
    c && {
        id: c.id,
        name: c.name,
        email: c.email,
        phone: c.phone,
        customerId: c.customerId,
    };

const toTask = (t: {
    id: number;
    text: string;
    dueAt: Date | null;
    doneAt: Date | null;
}): NotebookTask => ({
    id: t.id,
    text: t.text,
    dueAt: t.dueAt?.toISOString() ?? null,
    done: t.doneAt !== null,
});

const toQuoteHead = (
    q: Omit<QuoteRow, 'lines'>,
): Omit<NotebookQuote, 'lines'> => ({
    id: q.id,
    noteId: q.noteId,
    version: q.version,
    side: q.side as TradeTransactionType,
    total: Number(q.total),
    createdAt: q.createdAt.toISOString(),
    sentAt: q.sentAt?.toISOString() ?? null,
});

const toQuote = (q: QuoteRow): NotebookQuote => ({
    ...toQuoteHead(q),
    lines: q.lines.map((l) => ({
        productId: l.productId,
        product: l.productName,
        metalType: l.metal,
        weight: Number(l.weight),
        quantity: l.quantity,
        percent: Number(l.percent),
        spot: Number(l.spot),
        unitPrice: Number(l.unitPrice),
        lineTotal: Number(l.lineTotal),
    })),
});

const toSummary = (n: SummaryRow): NotebookNoteSummary => ({
    id: n.id,
    type: n.type,
    status: n.status as NotebookStatus,
    text: n.text,
    contact: toContact(n.contact),
    openTasks: n.tasks.length,
    latestQuote: n.quotes[0] ? toQuoteHead(n.quotes[0]) : null,
    createdAt: n.createdAt.toISOString(),
    updatedAt: n.updatedAt.toISOString(),
});

const toWaiting = (n: WaitingRow): NotebookWaitingQuote => ({
    ...toSummary(n),
    latestQuote: n.quotes[0] ? toQuote(n.quotes[0]) : null,
    corrections: n.corrections as NotebookCorrections | null,
});

function checkStatus(type: NotebookNoteType, status: NotebookStatus) {
    if (!NOTEBOOK_STATUSES[type].includes(status)) {
        throw new BadRequestException(
            `A ${type} note cannot have the status "${status}".`,
        );
    }
}

/**
 * A correction the server owns: the date of the newest quote the trade sheet has closed. It outlives whatever the
 * window saves, so a quote is closed from the sheet only once.
 */
export const SHEET_CLOSED_KEY = 'sheetClosed';

const corrections = (
    value: NotebookCorrections | null | undefined,
    held?: unknown,
) => {
    if (value === undefined) return undefined;
    const closed = (held as NotebookCorrections | null | undefined)?.[
        SHEET_CLOSED_KEY
    ];
    if (closed) return { ...value, [SHEET_CLOSED_KEY]: closed };
    return value ?? Prisma.DbNull;
};

/**
 * Every read and write is limited to the signed-in author: a note that belongs to someone else is "not found",
 * whoever asks, admins included. To-dos and quotes are reached only through their note's author. Nothing here logs.
 */
@Injectable()
export class NotebookService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly trade: TradeService,
    ) {}

    // --- notes -------------------------------------------------------------------------------------

    async create(
        user: NotebookAuthor,
        body: NotebookNoteCreate,
    ): Promise<NotebookNote> {
        const type = body.type ?? 'note';
        const status = body.status ?? NOTEBOOK_STATUSES[type][0];
        checkStatus(type, status);
        const id = await this.prisma.$transaction(async (tx) => {
            const contactId = await resolveContact(
                tx,
                user.id,
                { noteId: null, contactId: null },
                body,
            );
            const note = await tx.notebookNote.create({
                data: {
                    authorId: user.id,
                    branchId: user.branchId,
                    type,
                    status,
                    text: body.text ?? '',
                    corrections: corrections(body.corrections),
                    contactId: contactId ?? null,
                },
                select: { id: true },
            });
            if (body.tasks) await this.saveTasks(tx, note.id, body.tasks);
            return note.id;
        });
        return this.get(user, id);
    }

    async get(user: NotebookAuthor, id: number): Promise<NotebookNote> {
        const n = await this.prisma.notebookNote.findFirst({
            where: { id, authorId: user.id },
            include: noteInclude,
        });
        if (!n) throw new NotFoundException('Note not found.');
        const customerId = n.contact?.customerId;
        const [customer] = customerId
            ? await this.customerSummaries({ id: customerId })
            : [];
        return {
            id: n.id,
            type: n.type,
            status: n.status as NotebookStatus,
            text: n.text,
            corrections: n.corrections as NotebookCorrections | null,
            contact: toContact(n.contact),
            customer: customer ?? null,
            tasks: n.tasks.map(toTask),
            quotes: n.quotes.map(toQuote),
            createdAt: n.createdAt.toISOString(),
            updatedAt: n.updatedAt.toISOString(),
        };
    }

    async update(
        user: NotebookAuthor,
        id: number,
        body: NotebookNoteUpdate,
    ): Promise<NotebookNote> {
        await this.prisma.$transaction(async (tx) => {
            await this.claim(tx, id, user.id);
            const note = await tx.notebookNote.findFirst({
                where: { id, authorId: user.id },
                select: {
                    id: true,
                    type: true,
                    status: true,
                    contactId: true,
                    corrections: true,
                },
            });
            if (!note) throw new NotFoundException('Note not found.');

            const type = body.type ?? note.type;
            let status = body.status ?? (note.status as NotebookStatus);
            if (body.status) checkStatus(type, status);
            else if (!NOTEBOOK_STATUSES[type].includes(status)) {
                status = NOTEBOOK_STATUSES[type][0];
            }
            const contactId = await resolveContact(
                tx,
                user.id,
                { noteId: id, contactId: note.contactId },
                body,
            );
            if (body.tasks) await this.saveTasks(tx, id, body.tasks);
            await tx.notebookNote.update({
                where: { id },
                data: {
                    type,
                    status,
                    text: body.text,
                    corrections: corrections(
                        body.corrections,
                        note.corrections,
                    ),
                    contactId,
                    // To-dos and contact details count as a change too.
                    updatedAt: new Date(),
                },
            });
            if (contactId !== undefined) await dropUnusedContacts(tx, user.id);
        });
        return this.get(user, id);
    }

    async remove(user: NotebookAuthor, id: number): Promise<void> {
        await this.prisma.$transaction(async (tx) => {
            const { count } = await tx.notebookNote.deleteMany({
                where: { id, authorId: user.id },
            });
            if (count === 0) throw new NotFoundException('Note not found.');
            await dropUnusedContacts(tx, user.id);
        });
    }

    async search(
        user: NotebookAuthor,
        body: NotebookSearchRequest,
    ): Promise<NotebookSearchResponse> {
        const { q, type, status, contactId, customerId, limit, offset } =
            NotebookSearchRequestSchema.parse(body);
        const like = { contains: q, mode: 'insensitive' as const };
        const digits = q && /^[\d\s+()-]{5,}$/.test(q) ? phoneKey(q) : null;
        const where: Prisma.NotebookNoteWhereInput = {
            authorId: user.id,
            type,
            status,
            contactId: contactId
                ? { in: await this.samePerson(user.id, contactId) }
                : undefined,
            ...(customerId ? { contact: { customerId } } : {}),
            ...(q
                ? {
                      OR: [
                          { text: like },
                          { contact: { name: like } },
                          { contact: { email: like } },
                          { contact: { phone: like } },
                          ...(digits
                              ? [
                                    {
                                        contact: {
                                            phoneKey: { contains: digits },
                                        },
                                    },
                                ]
                              : []),
                          { tasks: { some: { text: like } } },
                          {
                              quotes: {
                                  some: {
                                      lines: { some: { productName: like } },
                                  },
                              },
                          },
                      ],
                  }
                : {}),
        };
        const [total, rows] = await Promise.all([
            this.prisma.notebookNote.count({ where }),
            this.prisma.notebookNote.findMany({
                where,
                include: summaryInclude,
                orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
                skip: offset,
                take: limit,
            }),
        ]);
        return { total, rows: rows.map(toSummary) };
    }

    /**
     * A contact record belongs to a note or a few, so one person has several: all of the author's own with the same
     * phone number or linked customer. An id that is not the author's is left as it is and matches none of their notes.
     */
    private async samePerson(
        authorId: string,
        contactId: number,
    ): Promise<number[]> {
        const held = await this.prisma.notebookContact.findFirst({
            where: { id: contactId, authorId },
        });
        const by: Prisma.NotebookContactWhereInput[] = [
            { id: contactId },
            ...(held?.phoneKey ? [{ phoneKey: held.phoneKey }] : []),
            ...(held?.customerId ? [{ customerId: held.customerId }] : []),
        ];
        if (by.length === 1) return [contactId];
        const same = await this.prisma.notebookContact.findMany({
            where: { authorId, OR: by },
            select: { id: true },
        });
        return same.map((c) => c.id);
    }

    /**
     * First write of a transaction that changes a note: it matches only the author's own row and locks it, so a
     * hand over cannot move the note to someone else before the rest is written.
     */
    private async claim(
        tx: Prisma.TransactionClient,
        noteId: number,
        authorId: string,
    ): Promise<void> {
        const { count } = await tx.notebookNote.updateMany({
            where: { id: noteId, authorId },
            data: { updatedAt: new Date() },
        });
        if (count === 0) throw new NotFoundException('Note not found.');
    }

    // --- to-dos ------------------------------------------------------------------------------------

    private async saveTasks(
        tx: Prisma.TransactionClient,
        noteId: number,
        tasks: NotebookTaskInput[],
    ): Promise<void> {
        const held = await tx.notebookTask.findMany({ where: { noteId } });
        const byId = new Map(held.map((t) => [t.id, t]));
        const kept = tasks.flatMap((t) => (t.id ? [t.id] : []));
        if (kept.some((id) => !byId.has(id))) {
            throw new BadRequestException('A to-do is not on this note.');
        }
        await tx.notebookTask.deleteMany({
            where: { noteId, id: { notIn: kept } },
        });
        for (const [position, task] of tasks.entries()) {
            const was = task.id ? byId.get(task.id) : undefined;
            const data = {
                position,
                text: task.text,
                dueAt: toDate(task.dueAt),
                doneAt: doneAt(task.done, was?.doneAt ?? null),
            };
            if (was) {
                await tx.notebookTask.update({ where: { id: was.id }, data });
            } else {
                await tx.notebookTask.create({ data: { ...data, noteId } });
            }
        }
    }

    async updateTask(
        user: NotebookAuthor,
        id: number,
        body: NotebookTaskUpdate,
    ): Promise<NotebookTask> {
        return this.prisma.$transaction(async (tx) => {
            const task = await tx.notebookTask.findFirst({
                where: { id, note: { authorId: user.id } },
            });
            if (!task) throw new NotFoundException('To-do not found.');
            await this.claim(tx, task.noteId, user.id);
            const saved = await tx.notebookTask.update({
                where: { id },
                data: {
                    text: body.text,
                    dueAt: toDate(body.dueAt),
                    doneAt: doneAt(body.done, task.doneAt),
                },
            });
            return toTask(saved);
        });
    }

    async today(
        user: NotebookAuthor,
        now = new Date(),
    ): Promise<NotebookTodayResponse> {
        const cutoff = new Date(
            now.getTime() - NOTEBOOK_FOLLOW_UP_DAYS * DAY_MS,
        );
        const notes = (where: Prisma.NotebookNoteWhereInput) =>
            this.prisma.notebookNote.findMany({
                where: { ...where, authorId: user.id },
                include: summaryInclude,
                orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
                take: TODAY_ROWS,
            });
        const [tasks, collections, waiting] = await Promise.all([
            this.prisma.notebookTask.findMany({
                where: { doneAt: null, note: { authorId: user.id } },
                include: {
                    note: { select: { type: true, contact: true } },
                },
                orderBy: [
                    { dueAt: { sort: 'asc', nulls: 'last' } },
                    { id: 'asc' },
                ],
                take: TODAY_ROWS,
            }),
            notes({ type: 'collect', status: { not: 'collected' } }),
            this.prisma.notebookNote.findMany({
                where: {
                    authorId: user.id,
                    status: 'sent',
                    quotes: {
                        some: { sentAt: { lte: cutoff } },
                        none: { sentAt: { gt: cutoff } },
                    },
                },
                include: waitingInclude,
                orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
                take: TODAY_ROWS,
            }),
        ]);
        return {
            tasks: tasks.map((t) => ({
                ...toTask(t),
                noteId: t.noteId,
                noteType: t.note.type,
                contactName: t.note.contact?.name ?? null,
            })),
            collections: collections.map(toSummary),
            waitingQuotes: waiting.map(toWaiting),
        };
    }

    // --- quotes ------------------------------------------------------------------------------------

    async createQuote(
        user: NotebookAuthor,
        noteId: number,
        body: NotebookQuoteCreate,
    ): Promise<NotebookQuote> {
        // Checked before pricing, so nothing is computed for someone else's note.
        const note = await this.prisma.notebookNote.findFirst({
            where: { id: noteId, authorId: user.id },
            select: { id: true, status: true },
        });
        if (!note) throw new NotFoundException('Note not found.');

        const priced = await Promise.all(
            body.carts.map((cart) =>
                this.trade.calculateCart({
                    ...cart,
                    transactionType: body.side,
                }),
            ),
        );
        const lines = priced
            .flatMap((cart) =>
                cart.lines.map((l) => ({
                    productId: l.productId,
                    productName: l.product,
                    metal: cart.metalType,
                    weight: new Prisma.Decimal(l.weight),
                    quantity: l.quantity,
                    percent: new Prisma.Decimal(l.percent),
                    spot: new Prisma.Decimal(cart.spot),
                    unitPrice: new Prisma.Decimal(l.unitPrice).toDecimalPlaces(
                        4,
                    ),
                    lineTotal: new Prisma.Decimal(l.lineTotal).toDecimalPlaces(
                        4,
                    ),
                })),
            )
            .map((l, position) => ({ ...l, position }));
        const total = lines.reduce(
            (sum, l) => sum.plus(l.lineTotal),
            new Prisma.Decimal(0),
        );

        const quote = await this.prisma.$transaction(async (tx) => {
            await this.claim(tx, noteId, user.id);
            const last = await tx.notebookQuote.findFirst({
                where: { noteId },
                orderBy: { version: 'desc' },
                select: { version: true },
            });
            const made = await tx.notebookQuote.create({
                data: {
                    noteId,
                    version: (last?.version ?? 0) + 1,
                    side: body.side,
                    total,
                    sentAt: body.sent ? new Date() : null,
                    lines: { create: lines },
                },
                include: { lines: { orderBy: { position: 'asc' } } },
            });
            await this.touch(tx, noteId, body.sent ? note.status : null);
            return made;
        });
        return toQuote(quote);
    }

    async reprice(
        user: NotebookAuthor,
        quoteId: number,
        body: NotebookRepriceRequest,
    ): Promise<NotebookQuote> {
        const old = await this.ownQuote(user, quoteId);
        const metals = [...new Set(old.lines.map((l) => l.metal))];
        return this.createQuote(user, old.noteId, {
            side: old.side as TradeTransactionType,
            carts: metals.map((metalType) => ({
                metalType,
                customSpot: body.spots?.[metalType],
                items: old.lines
                    .filter((l) => l.metal === metalType)
                    .map((l) => ({
                        productId: l.productId,
                        quantity: l.quantity,
                        percent: Number(l.percent),
                    })),
            })),
        });
    }

    async markSent(
        user: NotebookAuthor,
        quoteId: number,
    ): Promise<NotebookQuote> {
        const quote = await this.ownQuote(user, quoteId);
        const saved = await this.prisma.$transaction(async (tx) => {
            await this.claim(tx, quote.noteId, user.id);
            const updated = await tx.notebookQuote.update({
                where: { id: quoteId },
                // The first time it went out is the one that counts.
                data: { sentAt: quote.sentAt ?? new Date() },
                include: { lines: { orderBy: { position: 'asc' } } },
            });
            await this.touch(tx, quote.noteId, quote.note.status);
            return updated;
        });
        return toQuote(saved);
    }

    private async ownQuote(user: NotebookAuthor, id: number) {
        const quote = await this.prisma.notebookQuote.findFirst({
            where: { id, note: { authorId: user.id } },
            include: {
                lines: { orderBy: { position: 'asc' } },
                note: { select: { status: true } },
            },
        });
        if (!quote) throw new NotFoundException('Quote not found.');
        return quote;
    }

    /** Marks the note changed; a quote going out also moves a quote that was not sent yet to "sent". */
    private async touch(
        tx: Prisma.TransactionClient,
        noteId: number,
        sentFrom: string | null,
    ): Promise<void> {
        await tx.notebookNote.update({
            where: { id: noteId },
            data: {
                updatedAt: new Date(),
                ...(sentFrom === 'missing' || sentFrom === 'ready'
                    ? { status: 'sent' }
                    : {}),
            },
        });
    }

    // --- contacts and customers --------------------------------------------------------------------

    async findContacts(
        user: NotebookAuthor,
        body: NotebookContactLookup,
    ): Promise<NotebookContact[]> {
        const key = phoneKey(body.phone);
        const by: Prisma.NotebookContactWhereInput[] = [
            ...(key ? [{ phoneKey: key }] : []),
            ...(body.email
                ? [
                      {
                          email: {
                              equals: body.email,
                              mode: 'insensitive' as const,
                          },
                      },
                  ]
                : []),
        ];
        if (by.length === 0) return [];
        const rows = await this.prisma.notebookContact.findMany({
            where: { authorId: user.id, OR: by },
            orderBy: { updatedAt: 'desc' },
            take: CUSTOMER_MATCHES,
        });
        return rows.map((c) => toContact(c)!);
    }

    findCustomers(q: string): Promise<NotebookCustomer[]> {
        return this.customerSummaries({
            missingFromImport: false,
            name: { contains: q, mode: 'insensitive' },
        });
    }

    /** Colleagues have no Customers page: name, last order and open orders are all that leaves here. */
    private async customerSummaries(
        where: Prisma.CustomerWhereInput,
    ): Promise<NotebookCustomer[]> {
        const customers = await this.prisma.customer.findMany({
            where,
            select: { id: true, name: true },
            orderBy: { name: 'asc' },
            take: CUSTOMER_MATCHES,
        });
        if (customers.length === 0) return [];
        const ids = customers.map((c) => c.id);
        const sales = { customerId: { in: ids }, missingFromImport: false };
        // A quote on the trade sheet is not an order.
        const trades = { ...sales, state: { not: 'QUOTE' as const } };
        const [open, lastSale, lastInvoice] = await Promise.all([
            this.prisma.trade.groupBy({
                by: ['customerId'],
                where: { ...trades, collected: false },
                _count: { _all: true },
            }),
            this.prisma.trade.groupBy({
                by: ['customerId'],
                where: trades,
                _max: { date: true },
            }),
            this.prisma.zohoInvoice.groupBy({
                by: ['customerId'],
                where: { ...sales, status: { notIn: ['Draft', 'Void'] } },
                _max: { date: true },
            }),
        ]);
        return customers.map((c) => {
            const dates = [...lastSale, ...lastInvoice]
                .filter((g) => g.customerId === c.id && g._max.date)
                .map((g) => g._max.date!.toISOString().slice(0, 10))
                .sort();
            return {
                id: c.id,
                name: c.name,
                lastOrder: dates.at(-1) ?? null,
                openOrders:
                    open.find((g) => g.customerId === c.id)?._count._all ?? 0,
            };
        });
    }
}

/** undefined leaves the field, null clears it. */
function toDate(value: string | null | undefined): Date | null | undefined {
    if (value === undefined) return undefined;
    return value === null ? null : new Date(value);
}

/** Ticking again keeps the first time; left out, nothing changes. */
function doneAt(done: boolean | undefined, was: Date | null): Date | null {
    if (done === undefined) return was;
    return done ? (was ?? new Date()) : null;
}
