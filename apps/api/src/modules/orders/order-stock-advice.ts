import {
    HELD_ORDER_STATUSES,
    nextAction,
    orderStock,
    orderStockAdvice,
    type OrderRow,
} from '@goldilocks/shared-types';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service';

/**
 * Rewords the next action of paid, undecided orders with what live stock shows. Reads only: no stock movement, no
 * reservation, nothing written. Branches with no stock sheet loaded are left out, so they never read as empty.
 */
export async function addStockAdvice(
    prisma: PrismaService,
    rows: OrderRow[],
): Promise<void> {
    const waiting = rows.filter(
        (r) =>
            r.nextAction.code === 'ALLOCATE_OR_ORDER' &&
            r.source === 'UNDECIDED',
    );
    if (!waiting.length) return;

    const [branches, lines, held] = await Promise.all([
        prisma.liveStockBranch.findMany({
            where: { cutoverDate: { not: null } },
            select: { code: true, name: true },
        }),
        prisma.liveStockLine.findMany({
            where: { metal: { in: ['GOLD', 'SILVER'] } },
            select: {
                branchCode: true,
                metal: true,
                kind: true,
                family: true,
                variant: true,
                refinery: true,
                qty: true,
            },
        }),
        // Product, metal, place and quantity only: who the pieces are held for is not needed.
        prisma.customerOrderItem.findMany({
            where: { status: { in: [...HELD_ORDER_STATUSES] } },
            select: {
                locationCode: true,
                metal: true,
                product: true,
                quantity: true,
            },
        }),
    ]);

    for (const row of waiting) {
        const found = orderStock({
            order: row,
            branches,
            lines,
            held,
        });
        if (found)
            row.nextAction = nextAction(
                row.lifecycle,
                row.source,
                row.queues,
                orderStockAdvice(found, row.qty),
            );
    }
}
