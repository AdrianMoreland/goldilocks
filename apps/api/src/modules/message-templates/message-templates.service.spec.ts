import { NotFoundException } from '@nestjs/common';
import { MessageTemplatesService } from './message-templates.service';

const row = {
    id: 3,
    name: 'Reply',
    format: 'email',
    body: 'Hi {{customerName}}',
    updatedBy: 'admin@example.com',
    updatedAt: new Date('2026-01-02T03:04:05Z'),
};

function setup(existing: typeof row | null = row) {
    const table = {
        findMany: jest.fn().mockResolvedValue([row]),
        findUnique: jest.fn().mockResolvedValue(existing),
        create: jest.fn().mockResolvedValue(row),
        update: jest.fn().mockResolvedValue({ ...row, body: 'new' }),
        delete: jest.fn(),
    };
    const tx = { messageTemplate: table };
    const prisma = {
        ...tx,
        $transaction: (run: (t: typeof tx) => unknown) => run(tx),
    };
    const audit = { record: jest.fn() };
    const service = new MessageTemplatesService(
        prisma as never,
        audit as never,
    );
    return { service, table, audit };
}

const input = { name: 'Reply', format: 'email' as const, body: 'new' };

describe('MessageTemplatesService', () => {
    it('lists templates with an ISO date', async () => {
        const { service } = setup();
        await expect(service.list()).resolves.toEqual([
            { ...row, updatedAt: '2026-01-02T03:04:05.000Z' },
        ]);
    });

    it('records who saved a new template', async () => {
        const { service, table, audit } = setup();
        await service.create(input, 'boss@example.com');
        expect(table.create).toHaveBeenCalledWith({
            data: { ...input, updatedBy: 'boss@example.com' },
        });
        expect(audit.record).toHaveBeenCalled();
    });

    it.each([
        ['update', (s: MessageTemplatesService) => s.update(3, input, 'a')],
        ['delete', (s: MessageTemplatesService) => s.remove(3, 'a')],
    ])('keeps the old wording in the audit log on %s', async (_name, run) => {
        const { service, audit } = setup();
        await run(service);
        expect(audit.record.mock.calls[0][2]).toContain(row.body);
    });

    it('refuses to change or delete a template that is not there', async () => {
        const { service, table } = setup(null);
        await expect(service.update(9, input, 'a')).rejects.toThrow(
            NotFoundException,
        );
        await expect(service.remove(9, 'a')).rejects.toThrow(NotFoundException);
        expect(table.update).not.toHaveBeenCalled();
        expect(table.delete).not.toHaveBeenCalled();
    });
});
