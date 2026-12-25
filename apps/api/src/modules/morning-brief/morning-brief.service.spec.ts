import {
    PERMISSION_KEYS,
    type OrderRow,
    type PermissionKey,
} from '@goldilocks/shared-types';
import { MorningBriefService } from './morning-brief.service';

const NOW = new Date('2026-12-28T07:00:00Z');

const staff = {
    id: 'u1',
    email: 'staff@example.com',
    admin: false,
    role: 'SALES',
    branch: null,
} as never;
const ukStaff = {
    id: 'u3',
    email: 'uk@example.com',
    admin: false,
    role: 'SALES',
    branch: { region: 'UK' },
} as never;

const spotRow = (timestamp: string) => ({
    id: 1n,
    metalType: 'GOLD',
    priceEur: 2040,
    priceGbp: 1700,
    source: 'test',
    createdAt: new Date(timestamp),
    timestamp: new Date(timestamp),
});

const close = (date: string, priceEur: number) => ({
    metalType: 'GOLD',
    priceEur,
    priceGbp: 1,
    timestamp: `${date}T00:00:00.000Z`,
});

const order = (id: number, lifecycle: string, queues: string[] = []) =>
    ({
        id,
        reference: `R${id}`,
        client: 'Client',
        product: 'Bar',
        qty: 1,
        branchCode: 'DU',
        lifecycle,
        queues,
    }) as unknown as OrderRow;

function build(held: readonly PermissionKey[], stamp = NOW.toISOString()) {
    const prisma = {
        metalSpotPrice: {
            findFirst: jest.fn(({ where }: { where: { metalType: string } }) =>
                Promise.resolve(
                    where.metalType === 'GOLD' ? spotRow(stamp) : null,
                ),
            ),
        },
    };
    const historic = {
        getHistoricSpots: jest
            .fn()
            .mockResolvedValue([
                close('2026-12-23', 1900),
                close('2026-12-24', 2000),
            ]),
    };
    const news = { list: jest.fn().mockResolvedValue({ items: [] }) };
    const orders = {
        list: jest.fn().mockResolvedValue({
            rows: [
                order(1, 'ALLOCATED'),
                order(2, 'PAID'),
                order(3, 'MATCHED', ['defer']),
            ],
        }),
    };
    const collections = {
        list: jest.fn().mockResolvedValue([{ tradeId: 1, item: 'BAGGED' }]),
    };
    const sheetTasks = { list: jest.fn().mockResolvedValue([]) };
    const notebook = {
        today: jest.fn().mockResolvedValue({
            tasks: [
                { id: 1, text: 'overdue', dueAt: '2026-06-20T09:00:00.000Z' },
                { id: 2, text: 'tonight', dueAt: '2026-06-28T22:30:00.000Z' },
                { id: 3, text: 'tomorrow', dueAt: '2026-06-28T23:30:00.000Z' },
                { id: 4, text: 'undated', dueAt: null },
            ],
        }),
    };
    const service = new MorningBriefService(
        prisma as never,
        { forUser: jest.fn().mockResolvedValue(held) } as never,
        historic as never,
        news as never,
        orders as never,
        collections as never,
        sheetTasks as never,
        notebook as never,
    );
    return { service, prisma, news, orders, sheetTasks, notebook };
}

describe('MorningBriefService', () => {
    it('reads nothing for a person who holds none of the source pages', async () => {
        const t = build(['page.morning-brief']);
        await expect(t.service.brief(staff, NOW)).resolves.toMatchObject({
            spot: null,
            news: null,
            collections: null,
            sheetTasks: null,
            todos: null,
        });
        expect(t.prisma.metalSpotPrice.findFirst).not.toHaveBeenCalled();
        expect(t.news.list).not.toHaveBeenCalled();
        expect(t.orders.list).not.toHaveBeenCalled();
        expect(t.sheetTasks.list).not.toHaveBeenCalled();
        expect(t.notebook.today).not.toHaveBeenCalled();
    });

    it('keeps spot prices from a branch without the pricing workbook', async () => {
        const t = build(PERMISSION_KEYS);
        const brief = await t.service.brief(ukStaff, NOW);
        expect(brief.spot).toBeNull();
        expect(t.prisma.metalSpotPrice.findFirst).not.toHaveBeenCalled();
    });

    it('measures the move from the latest stored close, and leaves out metals with no price', async () => {
        const { service } = build(['page.dashboard']);
        const { spot } = await service.brief(staff, NOW);
        expect(spot).toEqual([
            {
                metalType: 'GOLD',
                priceEur: 2040,
                asOf: NOW.toISOString(),
                closeDate: '2026-12-24',
                change: 40,
                changePercent: 2,
            },
        ]);
    });

    it('claims no move when the stored price is no newer than the close', async () => {
        const { service } = build(['page.dashboard'], '2026-12-24T16:00:00Z');
        const { spot } = await service.brief(staff, NOW);
        expect(spot?.[0]).toMatchObject({ change: null, changePercent: null });
    });

    it('lists orders ready to collect with their bag checks', async () => {
        const { service } = build(['page.orders']);
        const { collections } = await service.brief(staff, NOW);
        expect(collections).toMatchObject({ total: 1, coming: 1 });
        expect(collections?.rows).toEqual([
            expect.objectContaining({ id: 1, checksDone: 1 }),
        ]);
    });

    it('lists the longest waiting first, so the cut drops the newest', async () => {
        const t = build(['page.orders']);
        // Newest first, as the order list returns them.
        t.orders.list.mockResolvedValue({
            rows: Array.from({ length: 12 }, (_, i) => ({
                ...order(12 - i, 'ALLOCATED'),
                date: `2026-12-${String(12 - i).padStart(2, '0')}`,
            })),
        });
        const { collections } = await t.service.brief(staff, NOW);
        expect(collections?.total).toBe(12);
        expect(collections?.rows.map((r) => r.id)).toEqual([
            1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
        ]);
    });

    it('shows to-dos due today or overdue, for the person asking', async () => {
        const t = build(['page.notebook']);
        // Summer, when Dublin's day ends at 23:00 UTC.
        const summer = new Date('2026-06-28T07:00:00Z');
        const { todos } = await t.service.brief(staff, summer);
        expect(todos?.map((x) => x.id)).toEqual([1, 2]);
        expect(t.notebook.today).toHaveBeenCalledWith(staff, summer);
    });
});
