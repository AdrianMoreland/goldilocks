import { safeErrorText } from '../../common/utils/safe-log';
import { Injectable, Logger } from '@nestjs/common';
import {
    AI_UNANSWERED_WEEKS,
    type AiMode,
    type AiUnansweredQuery,
    type AiUnansweredReport,
    type AiUnansweredStatus,
} from '@goldilocks/shared-types';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { DAY_MS } from '../../common/utils/durations';

export interface QuestionLogEntry {
    userId: string;
    /** Already scrubbed of personal details - never pass the raw question. For an email or WhatsApp draft, a placeholder: the customer's message is not kept. */
    question: string;
    mode: AiMode;
    /** The live lookups used (names only, never their results). */
    toolNames: string[];
    status: 'answered' | 'refused' | 'uncited' | 'error';
    cached: boolean;
    retried: boolean;
    citations: string[];
    model: string;
    corpusHash: string;
    inputTokens: number;
    cachedInputTokens: number;
    outputTokens: number;
    /** Part of inputTokens written to the vendor's prompt cache. */
    cacheWriteInputTokens?: number;
    /** Billed model calls for this message (0 for an answer-cache hit). */
    modelCalls?: number;
    /** The reasoning effort the calls were made with, when the vendor has one. */
    effort?: string | null;
    costMicros: number;
    latencyMs: number;
    error?: string;
}

/**
 * Owns the ai_question_logs table: who asked what (scrubbed), what it cost,
 * and how it went. It feeds the daily spend breaker now and the admin
 * reports later. Writing a row must never stop an answer reaching the user,
 * so record() swallows and logs its own failures.
 */
@Injectable()
export class QuestionLogService {
    private readonly logger = new Logger(QuestionLogService.name);

    constructor(private readonly prisma: PrismaService) {}

    /** Returns the new row's id so the answer can be rated, or null when the row could not be written. */
    async record(entry: QuestionLogEntry): Promise<number | null> {
        try {
            const row = await this.prisma.aiQuestionLog.create({
                data: entry,
                select: { id: true },
            });
            return row.id;
        } catch (error) {
            this.logger.warn(
                `Could not write the question log: ${safeErrorText(error)}`,
            );
            return null;
        }
    }

    /** One rating per person per answer; rating again replaces it. Only the person who asked may rate. */
    async rate(
        questionId: number,
        userId: string,
        helpful: boolean,
    ): Promise<boolean> {
        const question = await this.prisma.aiQuestionLog.findFirst({
            where: { id: questionId, userId },
            select: { id: true },
        });
        if (!question) return false;
        await this.prisma.aiFeedback.upsert({
            where: { questionId_userId: { questionId, userId } },
            create: { questionId, userId, helpful },
            update: { helpful },
        });
        return true;
    }

    /** Total spend since `start`, in micro-dollars. Throws if the database is unreachable: a breaker that cannot count must not guess "zero". */
    async spentSince(start: Date): Promise<number> {
        const total = await this.prisma.aiQuestionLog.aggregate({
            _sum: { costMicros: true },
            where: { createdAt: { gte: start } },
        });
        return total._sum.costMicros ?? 0;
    }

    /**
     * Refused and uncited questions, newest first, with a per-ISO-week count for the last eight weeks.
     * Only procedure questions expose their (already scrubbed) text; email and WhatsApp rows report
     * the mode and the message length, never the stored text.
     */
    async unanswered(
        query: AiUnansweredQuery,
        now: Date = new Date(),
    ): Promise<AiUnansweredReport> {
        const statuses: AiUnansweredStatus[] = query.status
            ? [query.status]
            : ['refused', 'uncited'];
        const firstWeek = isoWeekStart(now);
        firstWeek.setUTCDate(
            firstWeek.getUTCDate() - 7 * (AI_UNANSWERED_WEEKS - 1),
        );

        const [total, rows, recent] = await Promise.all([
            this.prisma.aiQuestionLog.count({
                where: { status: { in: statuses } },
            }),
            this.prisma.aiQuestionLog.findMany({
                where: { status: { in: statuses } },
                orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
                skip: (query.page - 1) * query.pageSize,
                take: query.pageSize,
                select: {
                    id: true,
                    createdAt: true,
                    status: true,
                    mode: true,
                    question: true,
                },
            }),
            this.prisma.aiQuestionLog.findMany({
                where: {
                    status: { in: ['refused', 'uncited'] },
                    createdAt: { gte: firstWeek },
                },
                select: { createdAt: true, status: true },
            }),
        ]);

        const weeks = Array.from({ length: AI_UNANSWERED_WEEKS }, (_, i) => {
            const start = new Date(firstWeek);
            start.setUTCDate(start.getUTCDate() + 7 * i);
            return {
                week: isoWeekLabel(start),
                weekStart: start.toISOString().slice(0, 10),
                refused: 0,
                uncited: 0,
            };
        });
        for (const row of recent) {
            const index = Math.floor(
                (isoWeekStart(row.createdAt).getTime() - firstWeek.getTime()) /
                    WEEK_MS,
            );
            const week = weeks[index];
            if (!week) continue;
            if (row.status === 'refused') week.refused += 1;
            else if (row.status === 'uncited') week.uncited += 1;
        }

        return {
            items: rows.map((row) => {
                const draft = row.mode === 'email' || row.mode === 'whatsapp';
                const mode: AiMode = draft
                    ? (row.mode as AiMode)
                    : 'procedures';
                return {
                    id: row.id,
                    createdAt: row.createdAt.toISOString(),
                    status: row.status === 'uncited' ? 'uncited' : 'refused',
                    mode,
                    question: draft ? null : row.question,
                    length: draft ? draftLength(row.question) : null,
                };
            }),
            page: query.page,
            pageSize: query.pageSize,
            total,
            weeks,
        };
    }

    async purgeOlderThan(cutoff: Date): Promise<number> {
        const { count } = await this.prisma.aiQuestionLog.deleteMany({
            where: { createdAt: { lt: cutoff } },
        });
        return count;
    }
}

const WEEK_MS = 7 * DAY_MS;

/** Midnight UTC on the Monday of the ISO week containing `date`. */
function isoWeekStart(date: Date): Date {
    const day = new Date(
        Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
    );
    day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
    return day;
}

/** "2026-W50": the ISO year is the one the week's Thursday falls in. */
function isoWeekLabel(monday: Date): string {
    const thursday = new Date(monday);
    thursday.setUTCDate(thursday.getUTCDate() + 3);
    const year = thursday.getUTCFullYear();
    const jan1 = Date.UTC(year, 0, 1);
    const week = Math.floor((thursday.getTime() - jan1) / WEEK_MS) + 1;
    return `${year}-W${String(week).padStart(2, '0')}`;
}

/** The logged placeholder reads "(email reply request, 412 characters)"; only the number is read back. */
function draftLength(placeholder: string): number | null {
    const match = /(\d+) characters\)$/.exec(placeholder);
    return match ? Number(match[1]) : null;
}
