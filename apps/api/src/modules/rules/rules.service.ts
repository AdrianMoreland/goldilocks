import {
    ConflictException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import {
    activeRuleVersion,
    type PublishRuleDraft,
    type RuleSet,
    type RulesOverview,
    type RuleVersion,
    type RuleVersionDetail,
    type RuleVersionSummary,
    type SaveRuleDraft,
} from '@goldilocks/shared-types';
import {
    Prisma,
    type Rule,
    type RuleSetVersion,
} from '../../../prisma/generated/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import { fromRows, toRows } from './rules.mapper';

const RULE_SET = 'sales';
const ACTION = 'sales-rules';
const CHANGED = 'The draft was changed by someone else. Reload and try again.';

const summary = (row: RuleSetVersion): RuleVersionSummary => ({
    version: row.version,
    status: row.status as RuleVersion['status'],
    revision: row.revision,
    effectiveFrom: row.effectiveFrom?.toISOString(),
    updatedBy: row.updatedBy,
    updatedAt: row.updatedAt.toISOString(),
    publishedBy: row.publishedBy ?? undefined,
    publishedAt: row.publishedAt?.toISOString(),
    rolledBackBy: row.rolledBackBy ?? undefined,
    rolledBackAt: row.rolledBackAt?.toISOString(),
});

const detail = (
    row: RuleSetVersion & { rules: Rule[] },
): RuleVersionDetail => ({ ...summary(row), rules: fromRows(row.rules) });

const uniqueClash = (error: unknown) =>
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002';

@Injectable()
export class RulesService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditLogService,
    ) {}

    async overview(at = new Date()): Promise<RulesOverview> {
        const versions = await this.history();
        const active = activeRuleVersion(versions, at);
        const draft = versions.find((row) => row.status === 'draft');
        return {
            active: active ? await this.version(active.version) : null,
            draft: draft ? await this.version(draft.version) : null,
            versions,
        };
    }

    /** Every version without its rules, newest first. */
    private async history(): Promise<RuleVersionSummary[]> {
        const rows = await this.prisma.ruleSetVersion.findMany({
            where: { ruleSet: { key: RULE_SET } },
            orderBy: { version: 'desc' },
        });
        return rows.map(summary);
    }

    async version(version: number): Promise<RuleVersionDetail> {
        const row = await this.prisma.ruleSetVersion.findFirst({
            where: { ruleSet: { key: RULE_SET }, version },
            include: { rules: true },
        });
        if (!row) throw new NotFoundException('No such version');
        return detail(row);
    }

    /** The published rules in force at a moment, read from the database each time: publishing needs no deploy. */
    async activeRules(
        at = new Date(),
    ): Promise<{ version: number; rules: RuleSet } | null> {
        const active = activeRuleVersion(await this.history(), at);
        if (!active) return null;
        const { rules } = await this.version(active.version);
        return { version: active.version, rules };
    }

    async saveDraft(
        input: SaveRuleDraft,
        actor: string,
    ): Promise<RuleVersionDetail> {
        const rows = toRows(input.rules);
        let version: number;
        try {
            version = await this.prisma.$transaction(async (tx) => {
                const set = await tx.ruleSet.upsert({
                    where: { key: RULE_SET },
                    create: { key: RULE_SET },
                    update: {},
                });
                const draft = await tx.ruleSetVersion.findFirst({
                    where: { ruleSetId: set.id, status: 'draft' },
                });
                const last = await tx.ruleSetVersion.findFirst({
                    where: { ruleSetId: set.id },
                    orderBy: { version: 'desc' },
                });
                const next = (last?.version ?? 0) + 1;
                if (
                    input.version !== (draft?.version ?? next) ||
                    input.revision !== (draft?.revision ?? 0)
                ) {
                    throw new ConflictException(CHANGED);
                }
                let id: number;
                let number: number;
                if (draft) {
                    const { count } = await tx.ruleSetVersion.updateMany({
                        where: {
                            id: draft.id,
                            status: 'draft',
                            revision: input.revision,
                        },
                        data: {
                            revision: input.revision + 1,
                            updatedBy: actor,
                        },
                    });
                    if (count !== 1) throw new ConflictException(CHANGED);
                    await tx.rule.deleteMany({
                        where: { versionId: draft.id },
                    });
                    id = draft.id;
                    number = draft.version;
                } else {
                    const created = await tx.ruleSetVersion.create({
                        data: {
                            ruleSetId: set.id,
                            version: next,
                            status: 'draft',
                            createdBy: actor,
                            updatedBy: actor,
                        },
                    });
                    id = created.id;
                    number = created.version;
                }
                await tx.rule.createMany({
                    data: rows.map((row) => ({ ...row, versionId: id })),
                });
                await this.audit.record(
                    actor,
                    ACTION,
                    `saved draft v${number} (${rows.length} lines)`,
                    tx,
                );
                return number;
            });
        } catch (error) {
            // Two first saves at once: a set holds one draft and one of each version number, so the second is refused.
            if (uniqueClash(error)) throw new ConflictException(CHANGED);
            throw error;
        }
        return this.version(version);
    }

    async publish(
        input: PublishRuleDraft,
        actor: string,
        now = new Date(),
    ): Promise<RuleVersionDetail> {
        const requested = input.effectiveFrom
            ? new Date(input.effectiveFrom)
            : now;
        // A version cannot be said to have applied before it was published.
        const effectiveFrom = requested > now ? requested : now;
        const version = await this.prisma.$transaction(async (tx) => {
            const draft = await tx.ruleSetVersion.findFirst({
                where: { ruleSet: { key: RULE_SET }, status: 'draft' },
            });
            if (draft?.version !== input.version) {
                throw new ConflictException(CHANGED);
            }
            const { count } = await tx.ruleSetVersion.updateMany({
                where: {
                    id: draft.id,
                    status: 'draft',
                    revision: input.revision,
                },
                data: {
                    status: 'published',
                    effectiveFrom,
                    publishedBy: actor,
                    publishedAt: now,
                    updatedBy: actor,
                },
            });
            if (count !== 1) throw new ConflictException(CHANGED);
            await this.audit.record(
                actor,
                ACTION,
                `published v${draft.version}, in force from ${effectiveFrom.toISOString()}`,
                tx,
            );
            return draft.version;
        });
        return this.version(version);
    }

    /** Takes a published version out of use, so the one before it applies again. */
    async rollBack(version: number, actor: string): Promise<RuleVersionDetail> {
        await this.prisma.$transaction(async (tx) => {
            const row = await tx.ruleSetVersion.findFirst({
                where: { ruleSet: { key: RULE_SET }, version },
            });
            if (!row) throw new NotFoundException('No such version');
            const { count } = await tx.ruleSetVersion.updateMany({
                where: { id: row.id, status: 'published' },
                data: {
                    status: 'rolled-back',
                    rolledBackBy: actor,
                    rolledBackAt: new Date(),
                    updatedBy: actor,
                },
            });
            if (count !== 1) {
                throw new ConflictException(
                    'Only a published version can be rolled back',
                );
            }
            await this.audit.record(
                actor,
                ACTION,
                `rolled back v${version}`,
                tx,
            );
        });
        return this.version(version);
    }
}
