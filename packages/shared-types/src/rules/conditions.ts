import { z } from 'zod';
import type { RuleFieldCatalogue } from './catalogue';

/** The condition tree the rule editor produces. An empty group matches everything. */
export type RuleCondition =
  | { kind: 'rule'; field: string; operator: RuleOperator; value?: unknown }
  | { kind: 'group'; combinator: 'and' | 'or'; not?: boolean; children: RuleCondition[] };

const OPERATORS = {
  enum: ['eq', 'neq', 'in', 'notIn', 'isNull', 'isNotNull'],
  number: ['eq', 'neq', 'lt', 'lte', 'gt', 'gte', 'between', 'notBetween', 'in', 'notIn', 'isNull', 'isNotNull'],
  boolean: ['eq', 'neq', 'isNull', 'isNotNull'],
} as const;

export type RuleOperator = (typeof OPERATORS)[keyof typeof OPERATORS][number];

export type RuleFacts = Partial<Record<string, string | number | boolean | null>>;

/**
 * Whether the facts satisfy the condition. A fact that is missing matches only `isNull`: an unknown budget is neither
 * above nor below any figure, and `not` does not turn that into a match.
 */
export function matchesCondition(condition: RuleCondition, facts: RuleFacts): boolean {
  return test(condition, facts) === true;
}

/** Null when the answer depends on a missing fact. */
function test(condition: RuleCondition, facts: RuleFacts): boolean | null {
  if (condition.kind === 'group') {
    if (condition.children.length === 0) return true;
    const results = condition.children.map((child) => test(child, facts));
    // One false settles an `and`, one true settles an `or`; otherwise an unknown child leaves the group unknown.
    const settling = condition.combinator === 'or';
    const result = results.includes(settling) ? settling : results.includes(null) ? null : !settling;
    return condition.not && result !== null ? !result : result;
  }

  const actual = facts[condition.field];
  const missing = actual === undefined || actual === null;
  if (condition.operator === 'isNull') return missing;
  if (missing) return condition.operator === 'isNotNull' ? false : null;

  const value = condition.value;
  const list = Array.isArray(value) ? value : [];
  const above = (limit: unknown) => typeof limit === 'number' && Number(actual) >= limit;
  const below = (limit: unknown) => typeof limit === 'number' && Number(actual) <= limit;

  switch (condition.operator) {
    case 'isNotNull':
      return true;
    case 'eq':
      return actual === value;
    case 'neq':
      return actual !== value;
    case 'in':
      return list.includes(actual);
    case 'notIn':
      return !list.includes(actual);
    case 'gte':
      return above(value);
    case 'gt':
      return above(value) && actual !== value;
    case 'lte':
      return below(value);
    case 'lt':
      return below(value) && actual !== value;
    case 'between':
      return above(list[0]) && below(list[1]);
    case 'notBetween':
      return !(above(list[0]) && below(list[1]));
  }
}

function ruleProblem(catalogue: RuleFieldCatalogue, field: string, operator: string, value: unknown): string | null {
  const def = Object.prototype.hasOwnProperty.call(catalogue, field) ? catalogue[field] : undefined;
  if (!def) return `Unknown field "${field}"`;
  if (!(OPERATORS[def.kind] as readonly string[]).includes(operator)) {
    return `"${operator}" cannot be used on "${field}"`;
  }
  if (operator === 'isNull' || operator === 'isNotNull') return null;

  const fits = (item: unknown) => {
    if (def.kind === 'number') return typeof item === 'number' && Number.isFinite(item);
    if (def.kind === 'boolean') return typeof item === 'boolean';
    if (typeof item !== 'string' || item.length === 0 || item.length > 128) return false;
    return !def.options || def.options.some((option) => option.value === item);
  };

  if (operator === 'between' || operator === 'notBetween') {
    const ok = Array.isArray(value) && value.length === 2 && value.every(fits) && value[0] <= value[1];
    return ok ? null : `"${field}" needs a low and a high value`;
  }
  if (operator === 'in' || operator === 'notIn') {
    const ok = Array.isArray(value) && value.length > 0 && value.length <= 200 && value.every(fits);
    return ok ? null : `"${field}" needs a list of values`;
  }
  return fits(value) ? null : `"${field}" has no valid value`;
}

/**
 * Checks a stored condition against a field catalogue. An unfinished or unknown rule is refused here, so the evaluator
 * never has to guess what it meant.
 */
export function conditionSchema(catalogue: RuleFieldCatalogue): z.ZodType<RuleCondition> {
  const schema: z.ZodType<RuleCondition> = z.lazy(() =>
    z.discriminatedUnion('kind', [
      z
        .object({
          kind: z.literal('rule'),
          field: z.string().max(64),
          operator: z.enum([...OPERATORS.number]),
          value: z.unknown().optional(),
        })
        .superRefine((rule, ctx) => {
          const problem = ruleProblem(catalogue, rule.field, rule.operator, rule.value);
          if (problem) ctx.addIssue({ code: 'custom', message: problem });
        }),
      z.object({
        kind: z.literal('group'),
        combinator: z.enum(['and', 'or']),
        not: z.boolean().optional(),
        children: z.array(schema).max(50),
      }),
    ]),
  );
  return schema;
}
