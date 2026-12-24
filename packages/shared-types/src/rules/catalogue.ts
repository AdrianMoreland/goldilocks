/**
 * The fields a sales rule can test, shared by the Rules hub and the evaluator. Plain data: the web app builds its rule
 * editor fields from these, and `ConditionSchema` checks stored rules against them.
 */
export const RULE_BRANCHES = [
  { id: 'all', name: 'All branches' },
  { id: 'dublin', name: 'Dublin' },
  { id: 'cork', name: 'Cork' },
  { id: 'barcelona', name: 'Barcelona' },
] as const;

export type RuleBranchId = (typeof RULE_BRANCHES)[number]['id'];

export const RULE_METALS = [
  { value: 'gold', label: 'Gold' },
  { value: 'silver', label: 'Silver' },
  { value: 'platinum', label: 'Platinum' },
  { value: 'palladium', label: 'Palladium' },
] as const;

export const RULE_CATEGORIES = [
  { value: 'bar', label: 'Bar' },
  { value: 'coin', label: 'Coin' },
] as const;

export const RULE_INTENTS = [
  { value: 'buy', label: 'Buy' },
  { value: 'sell', label: 'Sell' },
] as const;

/** What an offer rule can test about a customer request. `product` options come from the catalogue. */
export const REQUEST_RULE_FIELDS = {
  intent: { kind: 'enum', options: RULE_INTENTS, config: { label: 'Customer wants to' } },
  metal: { kind: 'enum', options: RULE_METALS, config: { label: 'Metal' } },
  category: { kind: 'enum', options: RULE_CATEGORIES, config: { label: 'Category' } },
  product: { kind: 'enum', options: null, config: { label: 'Asks for' } },
  quantity: { kind: 'number', config: { label: 'Quantity', min: 1, integer: true } },
  budget: { kind: 'number', config: { label: 'Budget', prefix: '€', min: 0, step: 500 } },
  stockConfirmed: { kind: 'boolean', config: { label: 'Stock confirmed' } },
} as const;

/** What a premium limit can test about a product. */
export const PRODUCT_RULE_FIELDS = {
  product: { kind: 'enum', options: null, config: { label: 'Product' } },
  metal: { kind: 'enum', options: RULE_METALS, config: { label: 'Metal' } },
  category: { kind: 'enum', options: RULE_CATEGORIES, config: { label: 'Category' } },
  weight: { kind: 'number', config: { label: 'Weight', suffix: 'g', min: 0 } },
  stockConfirmed: { kind: 'boolean', config: { label: 'Stock confirmed' } },
} as const;

export type RuleFieldCatalogue = Record<
  string,
  { kind: 'enum' | 'number' | 'boolean'; options?: readonly { value: string }[] | null }
>;
