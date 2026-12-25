import { ForbiddenException } from '@nestjs/common';
import { LiveStockService } from './live-stock.service';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service';
import type { AuditLogService } from '../audit-log/audit-log.service';
import type { AuthenticatedUser } from '../auth/auth.service';

const sales = { admin: false, role: 'SALES' } as AuthenticatedUser;
const manager = { admin: false, role: 'MANAGER' } as AuthenticatedUser;
const line = {
    id: 1,
    branchCode: 'DU',
    metal: 'GOLD',
    kind: 'COIN',
    family: 'Maple',
    variant: '1oz',
    refinery: '',
    qty: 5,
    lowThreshold: null,
    unassigned: 0,
    details: null,
    bars: [],
    updatedAt: new Date('2026-01-01T00:00:00Z'),
};

function setup() {
    const prisma = {
        liveStockBranch: {
            findUnique: jest.fn().mockResolvedValue({
                code: 'DU',
                name: 'Dublin',
                branchId: null,
                cutoverDate: null,
            }),
        },
        liveStockLine: {
            findMany: jest.fn().mockResolvedValue([line]),
            findUnique: jest.fn().mockResolvedValue(line),
            update: jest.fn().mockResolvedValue(line),
        },
        customerOrderItem: {
            findMany: jest
                .fn()
                .mockResolvedValue([
                    { metal: 'GOLD', product: '1oz Maple', quantity: 2 },
                ]),
        },
    };
    const service = new LiveStockService(
        prisma as unknown as PrismaService,
        {} as AuditLogService,
    );
    return { prisma, service };
}

describe('LiveStockService: held for customers and low marks', () => {
    it('shows held pieces beside the count without taking them off', async () => {
        const { prisma, service } = setup();
        const board = await service.board(sales, {
            branch: 'DU',
            metal: 'GOLD',
        });
        expect(board.lines[0]?.qty).toBe(5);
        expect(board.held).toEqual({
            lines: [
                { kind: 'COIN', family: 'Maple', variant: '1oz', quantity: 2 },
            ],
            unmatched: 0,
        });
        expect(prisma.customerOrderItem.findMany).toHaveBeenCalledWith({
            where: {
                locationCode: 'DU',
                status: { in: ['DELIVERED', 'BAGGED', 'ALLOCATED'] },
                OR: [{ metal: 'GOLD' }, { metal: null }],
            },
            select: { metal: true, product: true, quantity: true },
        });
    });

    it('lets those who change counts set and clear a low mark, and nobody else', async () => {
        const { prisma, service } = setup();
        await service.setThreshold(manager, 1, 3);
        await service.setThreshold(manager, 1, null);
        expect(prisma.liveStockLine.update).toHaveBeenNthCalledWith(1, {
            where: { id: 1 },
            data: { lowThreshold: 3 },
        });
        expect(prisma.liveStockLine.update).toHaveBeenNthCalledWith(2, {
            where: { id: 1 },
            data: { lowThreshold: null },
        });
        await expect(service.setThreshold(sales, 1, 3)).rejects.toThrow(
            ForbiddenException,
        );
    });
});
