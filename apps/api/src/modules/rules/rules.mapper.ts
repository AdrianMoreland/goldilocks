import {
    RuleSetSchema,
    type RuleBranchId,
    type RuleSet,
} from '@goldilocks/shared-types';
import { Prisma, type Rule } from '../../../prisma/generated/client';

export type RuleRow = Omit<Prisma.RuleCreateManyInput, 'id' | 'versionId'>;

const date = (value: string | undefined) => (value ? new Date(value) : null);
const byBranch = <T>(lists: Partial<Record<RuleBranchId, T>>) =>
    Object.entries(lists) as [RuleBranchId, T | undefined][];

/** A rule set as the rows of one version. Premiums go in as the text they arrived as, never through a float. */
export function toRows(rules: RuleSet): RuleRow[] {
    const rows: RuleRow[] = [];
    rules.offers.forEach((offer, position) =>
        rows.push({
            kind: 'offer',
            ruleKey: offer.id,
            position,
            offerKind: offer.kind,
            productId: offer.productId ?? null,
            otherProductId: offer.otherProductId ?? null,
            quantity: offer.quantity,
            premiumMode: offer.premium.mode,
            premiumPercent:
                offer.premium.mode === 'fixed' ? offer.premium.percent : null,
            // The id of the product whose premium is matched.
            offerId:
                offer.premium.mode === 'match' ? offer.premium.productId : null,
            maxBudget: offer.maxBudget ?? null,
        }),
    );
    for (const [branch, list] of byBranch(rules.offerRules)) {
        list?.forEach((rule, position) =>
            rows.push({
                kind: 'offer-rule',
                branch,
                ruleKey: rule.id,
                position,
                offerId: rule.offerId,
                condition: rule.when as Prisma.InputJsonValue,
                effectiveFrom: date(rule.effectiveFrom),
                effectiveUntil: date(rule.effectiveUntil),
            }),
        );
    }
    for (const [branch, offerId] of byBranch(rules.fallbacks)) {
        if (offerId !== undefined) {
            rows.push({ kind: 'fallback', branch, position: 0, offerId });
        }
    }
    for (const [branch, list] of byBranch(rules.limits)) {
        list?.forEach((rule, position) =>
            rows.push({
                kind: 'limit',
                branch,
                ruleKey: rule.id,
                position,
                minPremiumPercent: rule.minPremiumPercent,
                condition: rule.when as Prisma.InputJsonValue,
                effectiveFrom: date(rule.effectiveFrom),
                effectiveUntil: date(rule.effectiveUntil),
            }),
        );
    }
    return rows;
}

/** The stored rows back as a rule set, checked by the schema so a bad row is an error and never a silent change. */
export function fromRows(rows: readonly Rule[]): RuleSet {
    const offers: unknown[] = [];
    const offerRules: Record<string, unknown[]> = {};
    const fallbacks: Record<string, string | null> = {};
    const limits: Record<string, unknown[]> = {};

    for (const row of [...rows].sort((a, b) => a.position - b.position)) {
        const branch = row.branch ?? 'all';
        const period = {
            effectiveFrom: row.effectiveFrom?.toISOString(),
            effectiveUntil: row.effectiveUntil?.toISOString(),
        };
        if (row.kind === 'offer') {
            offers.push({
                id: row.ruleKey,
                kind: row.offerKind,
                productId: row.productId ?? undefined,
                otherProductId: row.otherProductId ?? undefined,
                quantity: row.quantity,
                premium: {
                    mode: row.premiumMode,
                    percent: row.premiumPercent?.toString(),
                    productId: row.offerId ?? undefined,
                },
                maxBudget: row.maxBudget?.toNumber(),
            });
        } else if (row.kind === 'offer-rule') {
            (offerRules[branch] ??= []).push({
                id: row.ruleKey,
                when: row.condition,
                offerId: row.offerId,
                ...period,
            });
        } else if (row.kind === 'fallback') {
            fallbacks[branch] = row.offerId;
        } else {
            (limits[branch] ??= []).push({
                id: row.ruleKey,
                when: row.condition,
                minPremiumPercent: row.minPremiumPercent?.toString(),
                ...period,
            });
        }
    }
    return RuleSetSchema.parse({ offers, offerRules, fallbacks, limits });
}
