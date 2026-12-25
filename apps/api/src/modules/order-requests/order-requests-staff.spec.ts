import { NotFoundException } from '@nestjs/common';
import { UpdateOrderRequestSchema } from '@goldilocks/shared-types';
import { OrderRequestsStaffService } from './order-requests-staff.service';

const row = {
    id: 1,
    reference: 'MG-261224-ABCD',
    name: 'Test Customer',
    email: 'customer@example.com',
    phone: '+353 1 000 0000',
    branch: 'DU',
    notes: '',
    paymentMethod: 'bank',
    lines: [
        {
            productId: 1,
            name: 'Bar',
            quantity: 2,
            unitPrice: 10.5,
            lineTotal: 21,
        },
    ],
    indicativeTotal: '21.0000',
    spotAsOf: new Date('2026-12-24T10:00:00Z'),
    pricesStale: false,
    createdAt: new Date('2026-12-24T10:00:00Z'),
    status: 'new',
    staffNote: '',
    updatedAt: null,
    updatedBy: null,
};

function setup(setting?: string) {
    const orderRequest = {
        findMany: jest.fn().mockResolvedValue([row]),
        findUnique: jest.fn().mockResolvedValue(row),
        update: jest.fn(({ data }: { data: object }) =>
            Promise.resolve({
                ...row,
                ...JSON.parse(JSON.stringify(data)),
                updatedAt: new Date(),
            }),
        ),
    };
    const tx = { orderRequest };
    const prisma = {
        orderRequest,
        $transaction: (run: (client: typeof tx) => unknown) => run(tx),
    };
    const audit = { record: jest.fn() };
    const service = new OrderRequestsStaffService(
        prisma as never,
        audit as never,
        { get: () => setting } as never,
    );
    return { service, orderRequest, audit, tx };
}

describe('OrderRequestsStaffService', () => {
    it('lists requests with the recorded total and says saving is off', async () => {
        const { service } = setup();
        const result = await service.list();
        expect(result.savingEnabled).toBe(false);
        expect(result.requests[0]).toMatchObject({
            indicativeTotal: 21,
            status: 'new',
            createdAt: '2026-12-24T10:00:00.000Z',
        });
    });

    it('says saving is on only for exactly "true"', async () => {
        expect((await setup('true').service.list()).savingEnabled).toBe(true);
        expect((await setup('1').service.list()).savingEnabled).toBe(false);
    });

    it('audits a change in the same transaction, without customer data or note text', async () => {
        const { service, audit, tx } = setup();
        const saved = await service.update(
            1,
            { status: 'contacted', staffNote: 'Rang Test Customer' },
            'staff@example.com',
        );
        expect(saved).toMatchObject({
            status: 'contacted',
            updatedBy: 'staff@example.com',
        });
        expect(audit.record).toHaveBeenCalledWith(
            'staff@example.com',
            'order-request.update',
            'MG-261224-ABCD: status new to contacted, staff note changed',
            tx,
        );
    });

    it('writes and audits nothing when nothing differs', async () => {
        const { service, orderRequest, audit } = setup();
        await service.update(1, { status: 'new' }, 'staff@example.com');
        expect(orderRequest.update).not.toHaveBeenCalled();
        expect(audit.record).not.toHaveBeenCalled();
    });

    it('answers 404 for a missing request', async () => {
        const { service, orderRequest } = setup();
        orderRequest.findUnique.mockResolvedValue(null);
        await expect(
            service.update(9, { status: 'new' }, 'staff@example.com'),
        ).rejects.toThrow(NotFoundException);
    });

    it('refuses an empty change or an unknown status', () => {
        expect(UpdateOrderRequestSchema.safeParse({}).success).toBe(false);
        expect(
            UpdateOrderRequestSchema.safeParse({ status: 'paid' }).success,
        ).toBe(false);
    });
});
