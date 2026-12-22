import { Logger } from '@nestjs/common';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { RetentionService } from './retention.service';

const NOW = new Date('2026-10-01T03:15:00Z');
const DAY = 86_400_000;

function model(rows: number[][] = [[1, 2]], fail = false) {
    const queue = [...rows];
    return {
        findMany: jest.fn(async (_a?: { where: object }) => {
            if (fail) throw new Error('db down');
            return (queue.shift() ?? []).map((id) => ({ id }));
        }),
        deleteMany: jest.fn(async (a: { where: { id: { in: number[] } } }) => ({
            count: a.where.id.in.length,
        })),
    };
}

function build(
    fa = model(),
    n = model(),
    a = model(),
    notes = model(),
    contacts = model([[7]]),
) {
    const prisma = {
        fetchAttempt: fa,
        notification: n,
        auditLog: a,
        notebookNote: notes,
        notebookContact: contacts,
    };
    return {
        service: new RetentionService(prisma as unknown as PrismaService),
        fa,
        n,
        a,
        notes,
        contacts,
    };
}

describe('RetentionService.purge', () => {
    const env = { ...process.env };
    beforeEach(() => {
        jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    });
    afterEach(() => {
        process.env = { ...env };
        jest.restoreAllMocks();
    });

    it('prunes fetch attempts (60d) and only read notifications (90d); leaves audit_log alone by default', async () => {
        const { service, fa, n, a } = build();
        await service.purge(NOW);
        expect(fa.findMany.mock.calls[0][0]!.where).toEqual({
            attemptedAt: { lt: new Date(NOW.getTime() - 60 * DAY) },
        });
        expect(n.findMany.mock.calls[0][0]!.where).toEqual({
            readAt: { not: null, lt: new Date(NOW.getTime() - 90 * DAY) },
        });
        expect(fa.deleteMany).toHaveBeenCalledWith({
            where: { id: { in: [1, 2] } },
        });
        expect(a.findMany).not.toHaveBeenCalled();
    });

    it('trims audit_log only when RETENTION_AUDIT_LOG_DAYS is set', async () => {
        process.env.RETENTION_AUDIT_LOG_DAYS = '400';
        const { service, a } = build();
        await service.purge(NOW);
        expect(a.findMany.mock.calls[0][0]!.where).toEqual({
            at: { lt: new Date(NOW.getTime() - 400 * DAY) },
        });
    });

    it('can disable a table with 0 and loops full batches', async () => {
        process.env.RETENTION_FETCH_ATTEMPTS_DAYS = '0';
        const full = Array.from({ length: 1000 }, (_, i) => i);
        const { service, fa, n } = build(model(), model([full, [5]]));
        await service.purge(NOW);
        expect(fa.findMany).not.toHaveBeenCalled();
        expect(n.deleteMany).toHaveBeenCalledTimes(2);
    });

    it('deletes notebook notes 12 months after their last change, then contacts left without a note', async () => {
        const { service, notes, contacts } = build();
        await service.purge(NOW);
        expect(notes.findMany.mock.calls[0][0]!.where).toEqual({
            updatedAt: { lt: new Date('2025-10-01T03:15:00Z') },
        });
        expect(notes.deleteMany).toHaveBeenCalledWith({
            where: { id: { in: [1, 2] } },
        });
        expect(contacts.findMany.mock.calls[0][0]!.where).toEqual({
            notes: { none: {} },
        });
        expect(contacts.deleteMany).toHaveBeenCalledWith({
            where: { id: { in: [7] } },
        });
    });

    it('never throws and still runs the other tables', async () => {
        const warn = jest
            .spyOn(Logger.prototype, 'warn')
            .mockImplementation(() => undefined);
        const { service, n } = build(model([], true));
        await expect(service.purge(NOW)).resolves.toBeUndefined();
        expect(warn).toHaveBeenCalled();
        expect(n.findMany).toHaveBeenCalled();
    });
});
