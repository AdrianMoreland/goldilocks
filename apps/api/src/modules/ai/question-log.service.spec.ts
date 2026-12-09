import { Logger } from '@nestjs/common';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service';
import {
    QuestionLogService,
    type QuestionLogEntry,
} from './question-log.service';

const ENTRY: QuestionLogEntry = {
    userId: 'u1',
    question: 'what does [customer] owe',
    mode: 'procedures',
    toolNames: [],
    status: 'answered',
    cached: false,
    retried: false,
    citations: ['pricing#vat'],
    model: 'gpt-4o-mini',
    corpusHash: 'abc',
    inputTokens: 7000,
    cachedInputTokens: 6000,
    outputTokens: 40,
    costMicros: 840,
    latencyMs: 1200,
};

function build() {
    const create = jest.fn(async (): Promise<{ id: number }> => ({ id: 7 }));
    const aggregate = jest.fn();
    const deleteMany = jest.fn(async () => ({ count: 3 }));
    const prisma = {
        aiQuestionLog: { create, aggregate, deleteMany },
    } as unknown as PrismaService;
    return {
        service: new QuestionLogService(prisma),
        create,
        aggregate,
        deleteMany,
    };
}

describe('QuestionLogService', () => {
    afterEach(() => jest.restoreAllMocks());

    it('writes the entry as given', async () => {
        const { service, create } = build();

        await expect(service.record(ENTRY)).resolves.toBe(7);

        expect(create).toHaveBeenCalledWith({
            data: ENTRY,
            select: { id: true },
        });
    });

    it('never throws when the write fails: an answer must still reach the user', async () => {
        const warn = jest
            .spyOn(Logger.prototype, 'warn')
            .mockImplementation(() => undefined);
        const { service, create } = build();
        create.mockRejectedValue(new Error('db down'));

        await expect(service.record(ENTRY)).resolves.toBeNull();
        expect(warn).toHaveBeenCalled();
    });

    it('sums spend since a point in time, and reads "nothing spent" as zero', async () => {
        const { service, aggregate } = build();
        const since = new Date('2026-10-01T00:00:00Z');

        aggregate.mockResolvedValueOnce({ _sum: { costMicros: 123_456 } });
        expect(await service.spentSince(since)).toBe(123_456);
        expect(aggregate).toHaveBeenCalledWith({
            _sum: { costMicros: true },
            where: { createdAt: { gte: since } },
        });

        aggregate.mockResolvedValueOnce({ _sum: { costMicros: null } });
        expect(await service.spentSince(since)).toBe(0);
    });

    it('does not guess "zero" when the database cannot be read: the budget breaker must see the failure', async () => {
        const { service, aggregate } = build();
        aggregate.mockRejectedValue(new Error('db down'));

        await expect(service.spentSince(new Date())).rejects.toThrow('db down');
    });

    it('purges rows older than the cutoff', async () => {
        const { service, deleteMany } = build();
        const cutoff = new Date('2026-07-01T00:00:00Z');

        expect(await service.purgeOlderThan(cutoff)).toBe(3);
        expect(deleteMany).toHaveBeenCalledWith({
            where: { createdAt: { lt: cutoff } },
        });
    });
});

describe('QuestionLogService.rate', () => {
    function withQuestion(found: { id: number } | null) {
        const upsert = jest.fn(async () => ({}));
        const prisma = {
            aiQuestionLog: { findFirst: jest.fn(async () => found) },
            aiFeedback: { upsert },
        } as unknown as PrismaService;
        return { service: new QuestionLogService(prisma), upsert, prisma };
    }

    it('saves one rating per person per answer', async () => {
        const { service, upsert } = withQuestion({ id: 7 });
        await expect(service.rate(7, 'u1', true)).resolves.toBe(true);
        expect(upsert).toHaveBeenCalledWith({
            where: { questionId_userId: { questionId: 7, userId: 'u1' } },
            create: { questionId: 7, userId: 'u1', helpful: true },
            update: { helpful: true },
        });
    });

    it("refuses to rate someone else's question (or one that does not exist)", async () => {
        const { service, upsert } = withQuestion(null);
        await expect(service.rate(7, 'u2', false)).resolves.toBe(false);
        expect(upsert).not.toHaveBeenCalled();
    });
});

describe('QuestionLogService.unanswered', () => {
    // Wednesday 2026-12-09 is in ISO week 2026-W50 (Monday 2026-12-07).
    const NOW = new Date('2026-12-09T10:00:00Z');

    function buildReport(
        page: unknown[],
        recent: unknown[],
        total = page.length,
    ) {
        const findMany = jest
            .fn()
            .mockResolvedValueOnce(page)
            .mockResolvedValueOnce(recent);
        const count = jest.fn(async () => total);
        const prisma = {
            aiQuestionLog: { findMany, count },
        } as unknown as PrismaService;
        return { service: new QuestionLogService(prisma), findMany, count };
    }

    it('filters by status, newest first, and pages', async () => {
        const { service, findMany, count } = buildReport([], [], 0);
        await service.unanswered(
            { status: 'refused', page: 3, pageSize: 10 },
            NOW,
        );
        expect(findMany.mock.calls[0]).toEqual([
            expect.objectContaining({
                where: { status: { in: ['refused'] } },
                orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
                skip: 20,
                take: 10,
            }),
        ]);
        expect(count).toHaveBeenCalledWith({
            where: { status: { in: ['refused'] } },
        });
    });

    it('covers both statuses when none is asked for', async () => {
        const { service, findMany } = buildReport([], []);
        await service.unanswered({ page: 1, pageSize: 20 }, NOW);
        expect(findMany.mock.calls[0]).toEqual([
            expect.objectContaining({
                where: { status: { in: ['refused', 'uncited'] } },
            }),
        ]);
    });

    it('shows the scrubbed text for procedures but only mode and length for email and WhatsApp', async () => {
        const row = (id: number, mode: string, question: string) => ({
            id,
            createdAt: new Date('2026-12-08T09:00:00Z'),
            status: 'refused',
            mode,
            question,
        });
        const { service } = buildReport(
            [
                row(3, 'procedures', 'Is [customer] VAT free?'),
                row(2, 'email', '(email reply request, 412 characters)'),
                row(1, 'whatsapp', 'Dear John, my IBAN is IE12 secret'),
            ],
            [],
        );
        const report = await service.unanswered({ page: 1, pageSize: 20 }, NOW);
        expect(report.items).toEqual([
            expect.objectContaining({
                id: 3,
                mode: 'procedures',
                question: 'Is [customer] VAT free?',
                length: null,
            }),
            expect.objectContaining({
                id: 2,
                mode: 'email',
                question: null,
                length: 412,
            }),
            expect.objectContaining({
                id: 1,
                mode: 'whatsapp',
                question: null,
                length: null,
            }),
        ]);
        expect(JSON.stringify(report)).not.toContain('IBAN');
    });

    it('counts per ISO week for the last 8 weeks, oldest first, zero-filled', async () => {
        const at = (iso: string, status: string) => ({
            createdAt: new Date(iso),
            status,
        });
        const { service } = buildReport(
            [],
            [
                at('2026-12-07T00:00:00Z', 'refused'), // Monday, this week
                at('2026-12-09T08:00:00Z', 'uncited'),
                at('2026-12-06T23:59:00Z', 'refused'), // Sunday, last week
                at('2026-10-19T12:00:00Z', 'uncited'), // first week shown
            ],
        );
        const { weeks } = await service.unanswered(
            { page: 1, pageSize: 20 },
            NOW,
        );
        expect(weeks).toHaveLength(8);
        expect(weeks[0]).toEqual({
            week: '2026-W43',
            weekStart: '2026-10-19',
            refused: 0,
            uncited: 1,
        });
        expect(weeks[6]).toMatchObject({ week: '2026-W49', refused: 1 });
        expect(weeks[7]).toEqual({
            week: '2026-W50',
            weekStart: '2026-12-07',
            refused: 1,
            uncited: 1,
        });
        expect(weeks[3]).toMatchObject({ refused: 0, uncited: 0 });
    });

    it('labels weeks across the new year by the ISO year', async () => {
        const { service } = buildReport([], []);
        const { weeks } = await service.unanswered(
            { page: 1, pageSize: 20 },
            new Date('2027-01-02T10:00:00Z'),
        );
        expect(weeks[7]?.week).toBe('2026-W53');
    });
});
