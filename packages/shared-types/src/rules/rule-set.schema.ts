import { z } from 'zod';
import { PRODUCT_RULE_FIELDS, REQUEST_RULE_FIELDS, type RuleBranchId } from './catalogue';
import { conditionSchema } from './conditions';

const id = z.string().min(1).max(64);
const productId = z.string().min(1).max(64);

/** A premium in percent over the metal value, kept as text so no figure passes through floating point. */
export const PremiumPercentSchema = z
  .string()
  .max(8)
  .regex(/^\d{1,3}(\.\d{1,4})?$/)
  .refine((value) => Number(value) <= 100, 'A premium cannot be above 100%');

/** `effectiveFrom` is included, `effectiveUntil` is not. Either may be left out. */
const period = {
  effectiveFrom: z.iso.datetime({ offset: true }).optional(),
  effectiveUntil: z.iso.datetime({ offset: true }).optional(),
};

export const OfferPremiumSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('normal') }),
  z.object({ mode: z.literal('match'), productId }),
  z.object({ mode: z.literal('fixed'), percent: PremiumPercentSchema }),
]);

export const RuleOfferSchema = z.object({
  id,
  kind: z.enum(['offer', 'swap', 'mix', 'push', 'manager', 'best-fit']),
  productId: productId.optional(),
  otherProductId: productId.optional(),
  quantity: z.number().int().min(1).max(10000).default(1),
  premium: OfferPremiumSchema.default({ mode: 'normal' }),
  /** The offer is only for stated budgets up to this many euros. */
  maxBudget: z.number().min(0).max(100_000_000).multipleOf(0.01).optional(),
});

export const OfferRuleSchema = z.object({
  id,
  when: conditionSchema(REQUEST_RULE_FIELDS),
  offerId: id,
  ...period,
});

export const LimitRuleSchema = z.object({
  id,
  when: conditionSchema(PRODUCT_RULE_FIELDS),
  minPremiumPercent: PremiumPercentSchema,
  ...period,
});

const perBranch = <T extends z.ZodType>(item: T) =>
  z.object({
    all: item.optional(),
    dublin: item.optional(),
    cork: item.optional(),
    barcelona: item.optional(),
  } satisfies Record<RuleBranchId, z.ZodOptional<T>>);

export const RuleSetSchema = z.object({
  offers: z.array(RuleOfferSchema).max(200),
  offerRules: perBranch(z.array(OfferRuleSchema).max(100)),
  /** The offer id used when no rule matches. A branch without one uses the All branches fallback. */
  fallbacks: perBranch(id),
  limits: perBranch(z.array(LimitRuleSchema).max(100)),
});

export const RuleVersionSchema = z.object({
  version: z.number().int().min(1),
  status: z.enum(['draft', 'published', 'rolled-back']),
  effectiveFrom: period.effectiveFrom,
  rules: RuleSetSchema,
});

export type OfferPremium = z.infer<typeof OfferPremiumSchema>;
export type RuleOffer = z.infer<typeof RuleOfferSchema>;
export type OfferRule = z.infer<typeof OfferRuleSchema>;
export type LimitRule = z.infer<typeof LimitRuleSchema>;
export type RuleSet = z.infer<typeof RuleSetSchema>;
export type RuleVersion = z.infer<typeof RuleVersionSchema>;
