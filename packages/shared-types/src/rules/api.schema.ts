import { z } from 'zod';
import { RuleSetSchema, RuleVersionSchema, type RuleSet } from './rule-set.schema';

/**
 * What the evaluator would otherwise pass over in silence: a repeated id, a rule or fallback naming an offer that is
 * not there, or a rule that ends before it starts.
 */
function setProblems(rules: RuleSet): string[] {
  const problems: string[] = [];
  const unique = (ids: string[], what: string) => {
    const repeated = ids.find((id, index) => ids.indexOf(id) !== index);
    if (repeated !== undefined) problems.push(`${what} id "${repeated}" is used twice`);
  };
  const offers = new Set(rules.offers.map((offer) => offer.id));
  const offerRules = Object.values(rules.offerRules).flatMap((list) => list ?? []);
  const limits = Object.values(rules.limits).flatMap((list) => list ?? []);

  unique(rules.offers.map((offer) => offer.id), 'Offer');
  unique(offerRules.map((rule) => rule.id), 'Offer rule');
  unique(limits.map((rule) => rule.id), 'Limit');

  for (const id of [...offerRules.map((rule) => rule.offerId), ...Object.values(rules.fallbacks)]) {
    if (id !== undefined && !offers.has(id)) problems.push(`There is no offer "${id}"`);
  }
  for (const rule of [...offerRules, ...limits]) {
    const { effectiveFrom: from, effectiveUntil: until } = rule;
    if (from && until && Date.parse(until) <= Date.parse(from)) problems.push(`Rule "${rule.id}" ends before it starts`);
  }
  return problems;
}

/**
 * `version` and `revision` say which draft the editor loaded, so a later one is never overwritten. A revision restarts
 * with each version, so both are needed. With no draft, send revision 0 and the number after the newest version.
 */
export const SaveRuleDraftSchema = z.object({
  version: z.number().int().min(1),
  revision: z.number().int().min(0),
  rules: RuleSetSchema.superRefine((rules, ctx) => {
    for (const message of setProblems(rules)) ctx.addIssue({ code: 'custom', message });
  }),
});

/** Without `effectiveFrom`, or with a moment already gone, the version applies from now. */
export const PublishRuleDraftSchema = z.object({
  version: z.number().int().min(1),
  revision: z.number().int().min(1),
  effectiveFrom: z.iso.datetime({ offset: true }).optional(),
});

export const RuleVersionSummarySchema = z.object({
  version: z.number().int().min(1),
  status: RuleVersionSchema.shape.status,
  revision: z.number().int().min(1),
  effectiveFrom: z.iso.datetime().optional(),
  updatedBy: z.string(),
  updatedAt: z.iso.datetime(),
  publishedBy: z.string().optional(),
  publishedAt: z.iso.datetime().optional(),
  rolledBackBy: z.string().optional(),
  rolledBackAt: z.iso.datetime().optional(),
});

export const RuleVersionDetailSchema = RuleVersionSummarySchema.extend({ rules: RuleSetSchema });

export const RulesOverviewSchema = z.object({
  /** The published version in force now. */
  active: RuleVersionDetailSchema.nullable(),
  draft: RuleVersionDetailSchema.nullable(),
  /** Every version, newest first. */
  versions: z.array(RuleVersionSummarySchema),
});

export type SaveRuleDraft = z.infer<typeof SaveRuleDraftSchema>;
export type PublishRuleDraft = z.infer<typeof PublishRuleDraftSchema>;
export type RuleVersionSummary = z.infer<typeof RuleVersionSummarySchema>;
export type RuleVersionDetail = z.infer<typeof RuleVersionDetailSchema>;
export type RulesOverview = z.infer<typeof RulesOverviewSchema>;
