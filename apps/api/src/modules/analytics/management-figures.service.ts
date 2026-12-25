import { Injectable } from '@nestjs/common';
import {
    QUOTE_LINK_DAYS,
    type ManagementFigures,
} from '@goldilocks/shared-types';
import { Prisma } from '../../../prisma/generated/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { dublinToday } from './analytics.service';
import {
    ownedEpisodes,
    summarise,
    type FigureRow,
    type QuoteRow,
} from './management-figures.shape';

/** One month of management figures. Read-only: it sums what the tradesheet stored and prices nothing. */
@Injectable()
export class ManagementFiguresService {
    constructor(private readonly prisma: PrismaService) {}

    async month(
        requested?: string,
        today = dublinToday(),
    ): Promise<ManagementFigures> {
        const month = requested ?? today.slice(0, 7);
        const [year, m] = month.split('-').map(Number);
        const from = `${month}-01`;
        const to = new Date(Date.UTC(year, m, 0)).toISOString().slice(0, 10);

        // A chain of re-quotes can run long past the month end, so its payment is looked for up to today.
        const until = today > to ? today : to;

        // The same names the Analytics page groups by; a person is the initials on the sheet.
        const who = Prisma.sql`
            coalesce(b.name, sb.name, t."branchCode", 'No branch') AS branch,
            coalesce(p.name, nullif(btrim(t."productText"), ''), 'No product') AS product,
            coalesce(nullif(upper(btrim(t.initials)), ''), 'No initials') AS person`;
        const source = Prisma.sql`
            trades t LEFT JOIN branches b ON b.id = t."branchId"
                LEFT JOIN live_stock_branches sb ON sb.code = t."branchCode"
                LEFT JOIN products p ON p.id = t."productId"`;

        const [rows, quoteRows] = await Promise.all([
            this.prisma.$queryRaw<FigureRow[]>`
                SELECT ${who},
                       count(*) FILTER (WHERE t.receipt > 0)::int AS trades,
                       coalesce(sum(t.qty) FILTER (WHERE t.receipt > 0), 0)::int AS pieces,
                       coalesce(sum(t.receipt) FILTER (WHERE t.receipt > 0), 0)::float8 AS sales,
                       coalesce(sum(t.profit), 0)::float8 AS profit,
                       coalesce(sum(t.profit) FILTER (WHERE t.receipt > 0), 0)::float8 AS "marginProfit",
                       coalesce(sum(t.receipt) FILTER (WHERE t.receipt > 0 AND t.profit IS NOT NULL), 0)::float8 AS "marginReceipts"
                FROM ${source}
                WHERE t."missingFromImport" = false AND t.date BETWEEN ${from}::date AND ${to}::date
                GROUP BY 1, 2, 3
                HAVING count(*) FILTER (WHERE t.receipt > 0) > 0 OR coalesce(sum(t.profit), 0) <> 0`,
            this.prisma.$queryRaw<QuoteRow[]>`
                SELECT lower(btrim(t.client)) AS client, to_char(t.date, 'YYYY-MM-DD') AS day,
                       (t.state = 'QUOTE') AS quote, ${who}
                FROM ${source}
                WHERE t."missingFromImport" = false AND (t.state = 'QUOTE' OR t.receipt > 0)
                  AND t.date BETWEEN (${from}::date - ${QUOTE_LINK_DAYS}::int) AND ${until}::date
                ORDER BY t.date, t.id`,
        ]);

        return {
            month,
            ...summarise(rows, ownedEpisodes(quoteRows, from, to, today)),
        };
    }
}
