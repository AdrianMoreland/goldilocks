import {
    BadRequestException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import {
    parseNote,
    productStockLevels,
    QUOTE_LINK_DAYS,
    readTargetPrice,
    type NotebookClosedQuotes,
    type NotebookColleague,
    type NotebookCorrections,
    type NotebookLastOrder,
    type NotebookNoteLinks,
    type NotebookRequestedItem,
    type NotebookStockResponse,
    type NotebookTarget,
} from '@goldilocks/shared-types';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { MetalsProvider } from '../metals/metals.provider';
import { PermissionsService } from '../permissions/permissions.service';
import { dropUnusedContacts } from './notebook-contact';
import { SHEET_CLOSED_KEY, type NotebookAuthor } from './notebook.service';
import { DAY_MS } from '../../common/utils/durations';
import { dayWindowStart } from '../../common/utils/date.utils';

const OPEN_ORDERS = 20;
const NOTES_CHECKED = 500;
/** Quotes older than this are not checked against the trade sheet again. */
const MATCH_BACK_DAYS = 90;

const day = (d: Date) => d.toISOString().slice(0, 10);
const clientKey = (name: string | null | undefined) =>
    name?.trim().toLowerCase() ?? '';

/** The date ranges in which a paid row answers these quotes, oldest first. `quotes` is in date order. */
function quoteSpans(
    quotes: { createdAt: Date; lines: { productId: number }[] }[],
) {
    const spans: { from: string; to: string; products: Set<number> }[] = [];
    for (const q of quotes) {
        const quoted = day(q.createdAt);
        let span = spans.at(-1);
        if (!span || quoted > span.to) {
            span = { from: quoted, to: quoted, products: new Set() };
            spans.push(span);
        }
        span.to = day(
            new Date(q.createdAt.getTime() + QUOTE_LINK_DAYS * DAY_MS),
        );
        for (const l of q.lines) span.products.add(l.productId);
    }
    return spans;
}

/**
 * The Notebook's links to stock, orders, the trade sheet, colleagues and the spot price. As in NotebookService,
 * anything read or changed through a note is limited to its author. Nothing here logs.
 */
@Injectable()
export class NotebookLinksService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly metals: MetalsProvider,
        private readonly permissions: PermissionsService,
    ) {}

    async stock(
        user: NotebookAuthor,
        productIds: number[],
    ): Promise<NotebookStockResponse> {
        const [products, lines, branches] = await Promise.all([
            this.prisma.product.findMany({
                where: { id: { in: productIds }, deletedAt: null },
                select: { id: true, name: true, metalType: true },
            }),
            this.prisma.liveStockLine.findMany({
                where: { metal: { in: ['GOLD', 'SILVER'] } },
                include: { branch: { select: { name: true } } },
            }),
            this.prisma.liveStockBranch.findMany({
                select: { code: true, name: true, branchId: true },
            }),
        ]);
        const branch =
            branches.find((b) => b.branchId === user.branchId && b.branchId) ??
            branches.find((b) => /dublin/i.test(b.name)) ??
            null;
        const levels = productStockLevels(
            products,
            lines.map((l) => ({ ...l, branchName: l.branch.name })),
        );
        return {
            branch: branch && { code: branch.code, name: branch.name },
            levels: levels.map((l) => ({
                productId: l.productId,
                here: l.branches.find((b) => b.code === branch?.code)?.qty ?? 0,
                total: l.total,
                state: l.state,
            })),
        };
    }

    /**
     * What own notes of the last MATCH_BACK_DAYS days asked for that no location has now. A priced note counts its quoted
     * products; an unpriced one, the products its text names. Products with no stock figure are left out, not guessed.
     */
    async requestedOutOfStock(
        user: NotebookAuthor,
        now = new Date(),
    ): Promise<NotebookRequestedItem[]> {
        const notes = await this.prisma.notebookNote.findMany({
            where: {
                authorId: user.id,
                type: { in: ['quote', 'collect', 'call', 'note'] },
                status: { notIn: ['won', 'done', 'collected'] },
                createdAt: {
                    gte: dayWindowStart(MATCH_BACK_DAYS, now),
                },
            },
            select: {
                id: true,
                text: true,
                createdAt: true,
                quotes: {
                    orderBy: { version: 'desc' },
                    take: 1,
                    select: {
                        side: true,
                        lines: {
                            select: { productId: true, quantity: true },
                        },
                    },
                },
            },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: NOTES_CHECKED,
        });
        if (notes.length === 0) return [];

        const products = await this.prisma.product.findMany({
            where: { deletedAt: null },
            select: {
                id: true,
                sku: true,
                name: true,
                metalType: true,
                category: true,
            },
        });
        const catalogue = {
            pricing: products.map((p) => ({
                id: p.id,
                sku: p.sku,
                name: p.name,
                metal: p.metalType,
                category: p.category,
            })),
        };
        const asked = new Map<number, Omit<NotebookRequestedItem, 'product'>>();
        for (const n of notes) {
            const quote = n.quotes[0];
            // A buyback is something offered to us, not something asked for.
            if (quote?.side === 'selling') continue;
            const lines =
                quote?.lines ??
                parseNote(n.text, { catalogue, now: n.createdAt }).products;
            const counted = new Set<number>();
            for (const line of lines) {
                if (!line.productId) continue;
                const item = asked.get(line.productId) ?? {
                    productId: line.productId,
                    notes: 0,
                    quantity: 0,
                    noteId: n.id,
                    lastAsked: n.createdAt.toISOString(),
                };
                item.quantity += line.quantity;
                if (!counted.has(line.productId)) item.notes += 1;
                counted.add(line.productId);
                asked.set(line.productId, item);
            }
        }
        if (asked.size === 0) return [];

        const stock = await this.stock(user, [...asked.keys()]);
        const names = new Map(products.map((p) => [p.id, p.name]));
        return stock.levels
            .filter((l) => l.state === 'OUT')
            .map((l) => ({
                ...asked.get(l.productId)!,
                product: names.get(l.productId) ?? '',
            }))
            .sort((a, b) => b.notes - a.notes || b.quantity - a.quantity);
    }

    /** The linked customer's orders not collected yet, and what they bought last. Empty until a link is confirmed. */
    async links(
        user: NotebookAuthor,
        noteId: number,
    ): Promise<NotebookNoteLinks> {
        const note = await this.prisma.notebookNote.findFirst({
            where: { id: noteId, authorId: user.id },
            select: { contact: { select: { customerId: true } } },
        });
        if (!note) throw new NotFoundException('Note not found.');
        const customerId = note.contact?.customerId;
        if (!customerId) return { openOrders: [], lastOrder: null };

        const sales = {
            customerId,
            missingFromImport: false,
            state: { not: 'QUOTE' as const },
        };
        const invoiced = {
            customerId,
            missingFromImport: false,
            status: { notIn: ['Draft', 'Void'] },
        };
        const [open, lastTrade, lastInvoice] = await Promise.all([
            this.prisma.trade.findMany({
                where: { ...sales, collected: false },
                select: {
                    reference: true,
                    date: true,
                    productText: true,
                    qty: true,
                    // Not lotId: that is the purchase line the sale was sourced from, not the customer safe.
                    events: {
                        where: { step: 'ALLOCATED' },
                        select: { id: true },
                    },
                    orderItems: {
                        where: { status: { in: ['ALLOCATED', 'BAGGED'] } },
                        select: { id: true },
                    },
                },
                orderBy: [{ date: 'desc' }, { id: 'desc' }],
                take: OPEN_ORDERS,
            }),
            this.prisma.trade.findFirst({
                where: { ...sales, date: { not: null } },
                orderBy: [{ date: 'desc' }, { id: 'desc' }],
                select: { date: true },
            }),
            this.prisma.zohoInvoice.findFirst({
                where: { ...invoiced, date: { not: null } },
                orderBy: [{ date: 'desc' }, { id: 'desc' }],
                select: { date: true },
            }),
        ]);
        // The same two sources as the customer's "last order" beside the note; the trade sheet wins a tie.
        const fromInvoice =
            !!lastInvoice?.date &&
            (!lastTrade?.date || lastInvoice.date > lastTrade.date);
        const date = fromInvoice ? lastInvoice.date : lastTrade?.date;
        let lines: NotebookLastOrder['lines'] = [];
        if (date && fromInvoice) {
            const rows = await this.prisma.zohoInvoiceLine.findMany({
                where: {
                    missingFromImport: false,
                    invoice: { ...invoiced, date },
                },
                select: {
                    itemName: true,
                    qty: true,
                    salesProduct: {
                        select: {
                            pricingProduct: {
                                select: {
                                    id: true,
                                    name: true,
                                    metalType: true,
                                },
                            },
                        },
                    },
                },
                orderBy: [{ invoiceId: 'asc' }, { lineNo: 'asc' }],
            });
            lines = rows.map((l) => {
                const product = l.salesProduct?.pricingProduct;
                return {
                    productId: product?.id ?? null,
                    product: product?.name ?? l.itemName,
                    metalType: product?.metalType ?? null,
                    quantity: Math.max(1, Math.round(Number(l.qty ?? 1))),
                };
            });
        } else if (date) {
            const rows = await this.prisma.trade.findMany({
                where: { ...sales, date },
                select: {
                    productId: true,
                    productText: true,
                    qty: true,
                    product: { select: { name: true, metalType: true } },
                },
                orderBy: { id: 'asc' },
            });
            lines = rows.map((l) => ({
                productId: l.productId,
                product: l.product?.name ?? l.productText,
                metalType: l.product?.metalType ?? null,
                quantity: l.qty ?? 1,
            }));
        }
        return {
            openOrders: open.map((t) => ({
                reference: t.reference,
                date: t.date && day(t.date),
                product: t.productText,
                quantity: t.qty,
                allocated: t.events.length > 0 || t.orderItems.length > 0,
            })),
            lastOrder: date ? { date: day(date), lines } : null,
        };
    }

    /**
     * Marks own quotes won when the trade sheet shows them paid: same customer (or typed name), one of the quoted
     * products, from a quote to QUOTE_LINK_DAYS after it. Re-quotes within that span extend it, as in the quote
     * analytics; a later one starts a new span. A paid row counts for one note only.
     * A quote is closed from the sheet once: a status the person sets afterwards stays, until they quote again.
     * Buybacks are not sales, so they are left to the person.
     */
    async closePaidQuotes(
        user: NotebookAuthor,
        now = new Date(),
    ): Promise<NotebookClosedQuotes> {
        const notes = await this.prisma.notebookNote.findMany({
            where: {
                authorId: user.id,
                type: 'quote',
                status: { in: ['ready', 'sent', 'won'] },
                quotes: {
                    some: {
                        side: 'buying',
                        createdAt: {
                            gte: dayWindowStart(MATCH_BACK_DAYS, now),
                        },
                    },
                },
            },
            select: {
                id: true,
                status: true,
                corrections: true,
                updatedAt: true,
                contact: { select: { name: true, customerId: true } },
                quotes: {
                    where: { side: 'buying' },
                    orderBy: { createdAt: 'asc' },
                    select: {
                        createdAt: true,
                        lines: { select: { productId: true } },
                    },
                },
            },
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
            take: NOTES_CHECKED,
        });
        const wanted = notes.flatMap((n) => {
            const name = clientKey(n.contact?.name);
            const customerId = n.contact?.customerId ?? null;
            if (!name && !customerId) return [];
            const held = n.corrections as NotebookCorrections | null;
            const quoted = n.quotes.at(-1)!.createdAt.toISOString();
            // Closed once and then set back by the person: it stays as they set it, and takes no row.
            const closed = held?.[SHEET_CLOSED_KEY];
            if (n.status !== 'won' && closed && closed >= quoted) return [];
            return [
                {
                    id: n.id,
                    status: n.status,
                    updatedAt: n.updatedAt,
                    corrections: { ...held, [SHEET_CLOSED_KEY]: quoted },
                    name,
                    customerId,
                    spans: quoteSpans(n.quotes),
                },
            ];
        });
        if (!wanted.some((n) => n.status !== 'won')) return { noteIds: [] };

        const paid = await this.prisma.trade.findMany({
            where: {
                missingFromImport: false,
                state: { not: 'QUOTE' },
                receipt: { gt: 0 },
                productId: {
                    in: wanted.flatMap((n) =>
                        n.spans.flatMap((s) => [...s.products]),
                    ),
                },
                date: {
                    gte: new Date(
                        `${wanted.map((n) => n.spans[0].from).sort()[0]}T00:00:00Z`,
                    ),
                },
            },
            select: {
                id: true,
                client: true,
                customerId: true,
                productId: true,
                date: true,
            },
        });
        const used = new Set<number>();
        const matched: typeof wanted = [];
        // Notes already won take their rows first, so one order never closes a second note.
        const ordered = [...wanted].sort(
            (a, b) => Number(b.status === 'won') - Number(a.status === 'won'),
        );
        for (const n of ordered) {
            const rows = paid.filter((t) => {
                if (used.has(t.id) || !t.date || t.productId === null) {
                    return false;
                }
                const date = day(t.date);
                const productId = t.productId;
                return (
                    n.spans.some(
                        (s) =>
                            date >= s.from &&
                            date <= s.to &&
                            s.products.has(productId),
                    ) &&
                    // A linked note takes a row by name only when the row names no customer at all.
                    ((!!n.customerId && t.customerId === n.customerId) ||
                        ((!n.customerId || t.customerId === null) &&
                            !!n.name &&
                            clientKey(t.client) === n.name))
                );
            });
            rows.forEach((t) => used.add(t.id));
            if (rows.length > 0 && n.status !== 'won') matched.push(n);
        }
        const noteIds: number[] = [];
        for (const n of matched) {
            // A note saved since it was read is left for the next run, so that the save is not overwritten.
            const { count } = await this.prisma.notebookNote.updateMany({
                where: {
                    id: n.id,
                    authorId: user.id,
                    status: { in: ['ready', 'sent'] },
                    updatedAt: n.updatedAt,
                },
                data: { status: 'won', corrections: n.corrections },
            });
            if (count > 0) noteIds.push(n.id);
        }
        return { noteIds };
    }

    /** The people a note can be handed to: active, and allowed to use the Notebook. */
    async colleagues(user: NotebookAuthor): Promise<NotebookColleague[]> {
        const people = await this.prisma.user.findMany({
            where: { isActive: true, id: { not: user.id } },
            select: {
                id: true,
                firstName: true,
                lastName: true,
                role: true,
                admin: true,
            },
            orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
        });
        const held = await Promise.all(
            people.map((p) => this.permissions.forUser(p)),
        );
        return people
            .filter((_, i) => held[i].includes('page.notebook'))
            .map((p) => ({
                id: p.id,
                name: `${p.firstName} ${p.lastName}`.trim(),
            }));
    }

    /** A deliberate transfer: the note, its to-dos and quotes leave the sender and belong to the receiver. */
    async handOver(
        user: NotebookAuthor,
        noteId: number,
        toUserId: string,
    ): Promise<void> {
        const allowed = await this.colleagues(user);
        if (!allowed.some((c) => c.id === toUserId)) {
            throw new BadRequestException(
                'The note cannot be handed to that person.',
            );
        }
        const receiver = await this.prisma.user.findUniqueOrThrow({
            where: { id: toUserId },
            select: { branchId: true },
        });
        await this.prisma.$transaction(async (tx) => {
            const note = await tx.notebookNote.findFirst({
                where: { id: noteId, authorId: user.id },
                select: { contact: true },
            });
            if (!note) throw new NotFoundException('Note not found.');
            // Contacts belong to one person, so the receiver gets their own copy.
            let contactId: number | null = null;
            if (note.contact) {
                const { name, email, phone, phoneKey, customerId } =
                    note.contact;
                const details = { name, email, phone, phoneKey, customerId };
                const data = { ...details, authorId: toUserId };
                const held = await tx.notebookContact.findFirst({
                    where: data,
                    select: { id: true },
                });
                contactId = (
                    held ??
                    (await tx.notebookContact.create({
                        data,
                        select: { id: true },
                    }))
                ).id;
            }
            const { count } = await tx.notebookNote.updateMany({
                where: { id: noteId, authorId: user.id },
                data: {
                    authorId: toUserId,
                    branchId: receiver.branchId,
                    contactId,
                },
            });
            if (count === 0) throw new NotFoundException('Note not found.');
            await dropUnusedContacts(tx, user.id);
        });
    }

    /** Own unfinished notes that name a target price, and whether the spot is there. */
    async targets(user: NotebookAuthor): Promise<NotebookTarget[]> {
        const notes = await this.prisma.notebookNote.findMany({
            where: {
                authorId: user.id,
                status: { notIn: ['won', 'lost', 'done', 'collected'] },
            },
            select: {
                id: true,
                text: true,
                contact: { select: { name: true } },
            },
            orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
            take: NOTES_CHECKED,
        });
        const wanted = notes.flatMap((n) => {
            const target = readTargetPrice(n.text);
            return target ? [{ ...target, note: n }] : [];
        });
        const metals = [...new Set(wanted.map((w) => w.metalType))];
        const spots = new Map(
            await Promise.all(
                metals.map(
                    async (m) => [m, await this.metals.getLatest(m)] as const,
                ),
            ),
        );
        return wanted.map(({ note, ...target }) => {
            const latest = spots.get(target.metalType);
            const spot = latest?.priceEur ?? null;
            return {
                ...target,
                noteId: note.id,
                contactName: note.contact?.name ?? null,
                spot,
                spotAt: latest
                    ? new Date(latest.timestamp).toISOString()
                    : null,
                reached:
                    spot !== null &&
                    (target.direction === 'below'
                        ? spot <= target.price
                        : spot >= target.price),
            };
        });
    }
}
