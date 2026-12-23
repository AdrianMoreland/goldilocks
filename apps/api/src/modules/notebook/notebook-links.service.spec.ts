import { BadRequestException, NotFoundException } from '@nestjs/common';
import { readTargetPrice } from '@goldilocks/shared-types';
import { NotebookLinksService } from './notebook-links.service';

const me = { id: 'me', branchId: null };
const at = (d: string) => new Date(`${d}T10:00:00Z`);

function build() {
    const prisma = {
        product: { findMany: jest.fn() },
        liveStockLine: { findMany: jest.fn() },
        liveStockBranch: { findMany: jest.fn() },
        notebookNote: {
            findFirst: jest.fn(),
            findMany: jest.fn(),
            updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        },
        notebookContact: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue({ id: 9 }),
            deleteMany: jest.fn(),
        },
        trade: { findMany: jest.fn(), findFirst: jest.fn() },
        zohoInvoice: { findFirst: jest.fn() },
        zohoInvoiceLine: { findMany: jest.fn() },
        user: {
            findMany: jest.fn().mockResolvedValue([
                { id: 'ann', firstName: 'Ann', lastName: 'Test', admin: false },
                { id: 'bob', firstName: 'Bob', lastName: 'Test', admin: false },
            ]),
            findUniqueOrThrow: jest.fn().mockResolvedValue({ branchId: 2 }),
        },
        $transaction: jest.fn(),
    };
    prisma.$transaction.mockImplementation((run: (tx: unknown) => unknown) =>
        run(prisma),
    );
    const metals = { getLatest: jest.fn() };
    const permissions = {
        forUser: jest.fn((u: { id: string }) =>
            Promise.resolve(u.id === 'ann' ? ['page.notebook'] : []),
        ),
    };
    const service = new NotebookLinksService(
        prisma as never,
        metals as never,
        permissions as never,
    );
    return { service, prisma, metals };
}

const note = (id: number, status: string, name: string, productId = 1) => ({
    id,
    status,
    corrections: null,
    updatedAt: at('2026-10-05'),
    contact: { name, customerId: null },
    quotes: [{ createdAt: at('2026-10-05'), lines: [{ productId }] }],
});
const sale = (id: number, client: string, date: string, productId = 1) => ({
    id,
    client,
    customerId: null,
    productId,
    date: at(date),
});

describe('NotebookLinksService access', () => {
    it("refuses the links of someone else's note", async () => {
        const { service, prisma } = build();
        prisma.notebookNote.findFirst.mockResolvedValue(null);

        await expect(service.links(me, 4)).rejects.toThrow(NotFoundException);
        expect(prisma.notebookNote.findFirst).toHaveBeenCalledWith(
            expect.objectContaining({ where: { id: 4, authorId: 'me' } }),
        );
        expect(prisma.trade.findMany).not.toHaveBeenCalled();
    });

    it('shows no orders before a customer is linked', async () => {
        const { service, prisma } = build();
        prisma.notebookNote.findFirst.mockResolvedValue({ contact: null });

        await expect(service.links(me, 4)).resolves.toEqual({
            openOrders: [],
            lastOrder: null,
        });
        expect(prisma.trade.findMany).not.toHaveBeenCalled();
    });

    it("does not hand over someone else's note", async () => {
        const { service, prisma } = build();
        prisma.notebookNote.findFirst.mockResolvedValue(null);

        await expect(service.handOver(me, 4, 'ann')).rejects.toThrow(
            NotFoundException,
        );
        expect(prisma.notebookNote.updateMany).not.toHaveBeenCalled();
    });
});

describe('NotebookLinksService.links', () => {
    it.each([
        ['a sale only sourced from a purchase line', [], [], false],
        ['a recorded allocation', [{ id: 1 }], [], true],
        ['an item in the customer safe', [], [{ id: 2 }], true],
    ])('for %s', async (_, events, orderItems, allocated) => {
        const { service, prisma } = build();
        prisma.notebookNote.findFirst.mockResolvedValue({
            contact: { customerId: 5 },
        });
        prisma.trade.findMany.mockResolvedValue([
            {
                reference: 'R1',
                date: null,
                productText: '1oz bar',
                qty: 1,
                lotId: 7,
                events,
                orderItems,
            },
        ]);
        prisma.trade.findFirst.mockResolvedValue(null);

        const { openOrders } = await service.links(me, 4);

        expect(openOrders[0].allocated).toBe(allocated);
    });
});

describe('NotebookLinksService.links last order', () => {
    const withDates = (trade: string | null, invoice: string | null) => {
        const { service, prisma } = build();
        prisma.notebookNote.findFirst.mockResolvedValue({
            contact: { customerId: 5 },
        });
        prisma.trade.findFirst.mockResolvedValue(trade && { date: at(trade) });
        prisma.zohoInvoice.findFirst.mockResolvedValue(
            invoice && { date: at(invoice) },
        );
        prisma.trade.findMany.mockImplementation(
            ({ where }: { where: { date?: Date } }) =>
                Promise.resolve(
                    where.date
                        ? [{ productId: 1, productText: 'Sheet bar', qty: 2 }]
                        : [],
                ),
        );
        prisma.zohoInvoiceLine.findMany.mockResolvedValue([
            { itemName: 'Invoiced coin', qty: '3.0000', salesProduct: null },
        ]);
        return service.links(me, 4);
    };

    it.each([
        ['a newer invoice', '2026-10-01', '2026-10-09', 'Invoiced coin', 3],
        ['an invoice alone', null, '2026-10-09', 'Invoiced coin', 3],
        ['a newer trade row', '2026-10-09', '2026-10-01', 'Sheet bar', 2],
        ['the same day', '2026-10-09', '2026-10-09', 'Sheet bar', 2],
    ])('takes %s', async (_, trade, invoice, product, quantity) => {
        const { lastOrder } = await withDates(trade, invoice);

        expect(lastOrder).toMatchObject({
            date: '2026-10-09',
            lines: [{ product, quantity }],
        });
    });
});

describe('NotebookLinksService.handOver', () => {
    it('refuses a person without the Notebook', async () => {
        const { service, prisma } = build();

        await expect(service.handOver(me, 4, 'bob')).rejects.toThrow(
            BadRequestException,
        );
        expect(prisma.notebookNote.updateMany).not.toHaveBeenCalled();
    });

    it('moves the note with a contact of the receiver', async () => {
        const { service, prisma } = build();
        prisma.notebookNote.findFirst.mockResolvedValue({
            contact: { name: 'Test Person', phone: '1', customerId: null },
        });

        await service.handOver(me, 4, 'ann');

        expect(prisma.notebookNote.updateMany).toHaveBeenCalledWith({
            where: { id: 4, authorId: 'me' },
            data: { authorId: 'ann', branchId: 2, contactId: 9 },
        });
        expect(prisma.notebookContact.deleteMany).toHaveBeenCalledWith({
            where: { authorId: 'me', notes: { none: {} } },
        });
    });
});

describe('NotebookLinksService.closePaidQuotes', () => {
    const run = async (notes: unknown[], trades: unknown[]) => {
        const { service, prisma } = build();
        prisma.notebookNote.findMany.mockResolvedValue(notes);
        prisma.trade.findMany.mockResolvedValue(trades);
        return service.closePaidQuotes(me, at('2026-10-20'));
    };

    it('closes on the typed name, the product and the week after', async () => {
        await expect(
            run(
                [note(1, 'sent', 'Test Person')],
                [sale(1, ' test person', '2026-10-12')],
            ),
        ).resolves.toEqual({ noteIds: [1] });
    });

    it.each([
        ['another product', sale(1, 'Test Person', '2026-10-06', 2)],
        ['another client', sale(1, 'Other Person', '2026-10-06')],
        ['a week too late', sale(1, 'Test Person', '2026-10-13')],
        ['a day too early', sale(1, 'Test Person', '2026-10-04')],
    ])('stays open for %s', async (_, trade) => {
        await expect(
            run([note(1, 'sent', 'Test Person')], [trade]),
        ).resolves.toEqual({ noteIds: [] });
    });

    const quoted = (...dates: string[]) => ({
        ...note(1, 'sent', 'Test Person'),
        quotes: dates.map((d) => ({
            createdAt: at(d),
            lines: [{ productId: 1 }],
        })),
    });

    it('does not count an order between two quotes far apart', async () => {
        await expect(
            run(
                [quoted('2026-10-01', '2026-11-20')],
                [sale(1, 'Test Person', '2026-10-20')],
            ),
        ).resolves.toEqual({ noteIds: [] });
    });

    it.each(['2026-10-04', '2026-11-25'])(
        'counts an order of %s, in the week after one of those quotes',
        async (date) => {
            await expect(
                run(
                    [quoted('2026-10-01', '2026-11-20')],
                    [sale(1, 'Test Person', date)],
                ),
            ).resolves.toEqual({ noteIds: [1] });
        },
    );

    it('chains quotes within a week of each other', async () => {
        await expect(
            run(
                [quoted('2026-10-01', '2026-10-07', '2026-10-13')],
                [sale(1, 'Test Person', '2026-10-19')],
            ),
        ).resolves.toEqual({ noteIds: [1] });
    });

    const linked = {
        ...note(1, 'sent', 'John'),
        contact: { name: 'John', customerId: 5 },
    };

    it.each([
        ['another customer of that name', 6, []],
        ['a row with no customer', null, [1]],
        ['their own row', 5, [1]],
    ])('for a linked note, matches %s: %s', async (_, customerId, noteIds) => {
        await expect(
            run([linked], [{ ...sale(1, 'John', '2026-10-06'), customerId }]),
        ).resolves.toEqual({ noteIds });
    });

    it('records on the note which quote the sheet closed', async () => {
        const { service, prisma } = build();
        prisma.notebookNote.findMany.mockResolvedValue([
            {
                ...note(1, 'sent', 'Test Person'),
                corrections: { type: 'quote' },
            },
        ]);
        prisma.trade.findMany.mockResolvedValue([
            sale(1, 'Test Person', '2026-10-06'),
        ]);

        await service.closePaidQuotes(me, at('2026-10-20'));

        expect(prisma.notebookNote.updateMany).toHaveBeenCalledWith({
            where: expect.objectContaining({
                id: 1,
                authorId: 'me',
                updatedAt: at('2026-10-05'),
            }),
            data: {
                status: 'won',
                corrections: {
                    type: 'quote',
                    sheetClosed: at('2026-10-05').toISOString(),
                },
            },
        });
    });

    const closedBefore = (quotedAt: string) => ({
        ...note(1, 'sent', 'Test Person'),
        corrections: { sheetClosed: at(quotedAt).toISOString() },
    });

    it('leaves a note the person set back after it was closed', async () => {
        await expect(
            run(
                [closedBefore('2026-10-05')],
                [sale(1, 'Test Person', '2026-10-06')],
            ),
        ).resolves.toEqual({ noteIds: [] });
    });

    it('closes it again once there is a newer quote', async () => {
        await expect(
            run(
                [closedBefore('2026-10-01')],
                [sale(1, 'Test Person', '2026-10-06')],
            ),
        ).resolves.toEqual({ noteIds: [1] });
    });

    it('does not use the order of a won note again', async () => {
        await expect(
            run(
                [note(1, 'sent', 'Test Person'), note(2, 'won', 'Test Person')],
                [sale(1, 'Test Person', '2026-10-06')],
            ),
        ).resolves.toEqual({ noteIds: [] });
    });
});

describe('target prices', () => {
    it.each([
        [
            'wants 5 krugerrands if gold drops below 3,400',
            'GOLD',
            'below',
            3400,
        ],
        ['buys when silver goes over €30.50', 'SILVER', 'above', 30.5],
        ['ring if spot falls to 3200', 'GOLD', 'below', 3200],
        ['if gold drops below 3400, ring him', 'GOLD', 'below', 3400],
        ['if gold drops below 3,400, ring him', 'GOLD', 'below', 3400],
        ['ring if under 3.4k', 'GOLD', 'below', 3400],
        ['ring if under 3.4k.', 'GOLD', 'below', 3400],
        ['once silver is over 30, call', 'SILVER', 'above', 30],
        ['if it drops below 28', 'SILVER', 'below', 28],
        ['wants silver coins, ring if it goes over 40', 'SILVER', 'above', 40],
        ['gold bar, ring if it drops below 3400', 'GOLD', 'below', 3400],
    ])('reads "%s"', (text, metalType, direction, price) => {
        expect(readTargetPrice(text)).toEqual({ metalType, direction, price });
    });

    it.each([
        'ring back at 3',
        'if he calls, offer 3.5',
        'if it is over 10% say no',
        'can open an account once over 18',
        'if under 3.4kg in the safe',
        'he can open an account if it is over 18',
        'gold buyer, if it drops below 28',
    ])('ignores "%s"', (text) => {
        expect(readTargetPrice(text)).toBeNull();
    });

    it('says whether the spot is there', async () => {
        const { service, prisma, metals } = build();
        prisma.notebookNote.findMany.mockResolvedValue([
            { id: 1, text: 'if gold drops below 3400', contact: null },
        ]);
        metals.getLatest.mockResolvedValue({
            priceEur: 3399,
            timestamp: at('2026-10-20'),
        });

        const [target] = await service.targets(me);

        expect(target).toMatchObject({ noteId: 1, reached: true, spot: 3399 });
    });
});

describe('NotebookLinksService items asked for and not in stock', () => {
    const line = (productId: number, quantity: number) => ({
        productId,
        quantity,
    });
    const quoted = (
        id: number,
        side: string,
        lines: ReturnType<typeof line>[],
    ) => ({
        id,
        text: '',
        createdAt: at('2026-10-05'),
        quotes: [{ side, lines }],
    });

    it('lists own requested products that no location has, not buybacks', async () => {
        const { service, prisma } = build();
        prisma.notebookNote.findMany.mockResolvedValue([
            quoted(2, 'buying', [line(1, 2), line(2, 1)]),
            quoted(1, 'buying', [line(1, 3)]),
            quoted(3, 'selling', [line(1, 50)]),
        ]);
        prisma.product.findMany.mockResolvedValue([
            { id: 1, name: '1oz Gold Krugerrand', metalType: 'GOLD' },
            { id: 2, name: '1oz Gold Britannia', metalType: 'GOLD' },
        ]);
        prisma.liveStockLine.findMany.mockResolvedValue([
            {
                metal: 'GOLD',
                kind: 'COIN',
                family: 'Britannia',
                variant: '1oz',
                refinery: '',
                qty: 4,
                lowThreshold: null,
                branchCode: 'DUB',
                branch: { name: 'Dublin' },
            },
        ]);
        prisma.liveStockBranch.findMany.mockResolvedValue([]);

        await expect(
            service.requestedOutOfStock(me, at('2026-10-06')),
        ).resolves.toEqual([
            {
                productId: 1,
                product: '1oz Gold Krugerrand',
                notes: 2,
                quantity: 5,
                noteId: 2,
                lastAsked: at('2026-10-05').toISOString(),
            },
        ]);
        expect(prisma.notebookNote.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: expect.objectContaining({ authorId: 'me' }),
            }),
        );
    });
});
