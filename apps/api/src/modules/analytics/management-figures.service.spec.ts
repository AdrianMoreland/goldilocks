import { Prisma } from '../../../prisma/generated/client';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { ManagementFiguresService } from './management-figures.service';

const row = (day: string, quote: boolean) => ({
    client: 'ann',
    day,
    quote,
    branch: 'Dublin',
    product: '1oz Coin',
    person: 'AB',
});

/** Answers the quote query with the rows dated up to the latest date it asks for, as the database would. */
function serviceOver(rows: ReturnType<typeof row>[]) {
    const $queryRaw = jest.fn(
        (strings: TemplateStringsArray, ...values: unknown[]) => {
            const query = Prisma.sql(strings, ...(values as Prisma.Sql[]));
            if (!query.sql.includes('AS client')) return Promise.resolve([]);
            const dates = query.values.filter(
                (v): v is string => typeof v === 'string',
            );
            const until = dates.sort().at(-1)!;
            return Promise.resolve(rows.filter((r) => r.day <= until));
        },
    );
    return new ManagementFiguresService({
        $queryRaw,
    } as unknown as PrismaService);
}

describe('ManagementFiguresService', () => {
    // Each re-quote is within 7 days of the last, so the chain that starts in March runs well past the month end.
    const service = serviceOver([
        row('2026-03-28', true),
        row('2026-04-03', true),
        row('2026-04-09', true),
        row('2026-04-10', false),
    ]);

    it('follows a re-quote chain past the month end to its payment', async () => {
        const { total } = await service.month('2026-03', '2026-12-24');
        expect(total).toMatchObject({ quotes: 1, converted: 1, open: 0 });
    });

    it('does not count that sale again in the next month', async () => {
        const { total } = await service.month('2026-04', '2026-12-24');
        expect(total).toMatchObject({ quotes: 0, converted: 0 });
    });
});
