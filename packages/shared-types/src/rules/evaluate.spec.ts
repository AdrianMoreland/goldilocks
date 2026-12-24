import { describe, expect, it } from 'vitest';
import { calculateProductPrice } from '../product-pricing';
import type { RawProduct } from '../product.schema';
import type { MetalType } from '../spot-price.schema';
import type { RuleBranchId } from './catalogue';
import type { RuleCondition, RuleOperator } from './conditions';
import {
  activeRuleVersion,
  evaluateOffers,
  productRuleFacts,
  quoteOffer,
  strictestLimit,
  type RequestFacts,
} from './evaluate';
import { RuleOfferSchema, RuleSetSchema, RuleVersionSchema, type RuleSet, type RuleVersion } from './rule-set.schema';

const is = (field: string, value: unknown, operator: RuleOperator = 'eq'): RuleCondition => ({
  kind: 'rule',
  field,
  operator,
  value,
});
const when = (...children: RuleCondition[]): RuleCondition => ({ kind: 'group', combinator: 'and', children });

const either = (...children: RuleCondition[]) => ({ kind: 'group' as const, combinator: 'or' as const, children });
const not = (...children: RuleCondition[]): RuleCondition => ({ kind: 'group', combinator: 'and', not: true, children });

const NOW = new Date('2027-01-15T12:00:00Z');

const rules: RuleSet = RuleSetSchema.parse({
  offers: [
    { id: 'swap', kind: 'swap', premium: { mode: 'match', productId: 'GOLD-1KG' } },
    { id: 'budget', kind: 'mix', maxBudget: 20000 },
    { id: 'push', kind: 'push' },
    { id: 'manager', kind: 'manager' },
    { id: 'best-fit', kind: 'best-fit' },
    { id: 'cork-fit', kind: 'best-fit' },
  ],
  offerRules: {
    all: [
      { id: 'o1', when: when(is('product', 'GOLD-1KG')), offerId: 'swap' },
      { id: 'o2', when: when(is('metal', 'gold'), is('budget', [2000, 20000], 'between')), offerId: 'budget' },
      { id: 'o3', when: when(is('budget', 150000, 'gt')), offerId: 'manager' },
      { id: 'o4', when: when(is('metal', 'gold')), offerId: 'push' },
    ],
    dublin: [{ id: 'd1', when: when(is('metal', 'gold'), is('category', 'coin')), offerId: 'push' }],
  },
  fallbacks: { all: 'best-fit', cork: 'cork-fit' },
  limits: {
    all: [
      { id: 'l1', when: when(is('product', 'GOLD-1OZ'), is('stockConfirmed', true)), minPremiumPercent: '3.50' },
      { id: 'l2', when: when(is('metal', 'gold'), is('category', 'bar')), minPremiumPercent: '4.00' },
      {
        id: 'l-jan',
        when: when(is('metal', 'platinum')),
        minPremiumPercent: '6',
        effectiveFrom: '2027-01-01T00:00:00Z',
        effectiveUntil: '2027-02-01T00:00:00Z',
      },
    ],
    dublin: [{ id: 'dl', when: when(is('product', 'GOLD-1OZ')), minPremiumPercent: '5.00' }],
    barcelona: [{ id: 'bl', when: when(is('metal', 'silver')), minPremiumPercent: '5.00' }],
  },
});

const product = (over: Partial<RawProduct>): RawProduct => ({
  id: 1,
  sku: 'GOLD-1OZ',
  name: '1oz gold bar',
  metalType: 'GOLD',
  weight: 31.1,
  spreadBuy: -0.01,
  spreadSell: 0.059,
  vatRate: 0,
  stock: 5,
  isActive: true,
  category: 'BAR',
  createdAt: '2027-01-01T00:00:00Z',
  updatedAt: '2027-01-01T00:00:00Z',
  ...over,
});

const spotPrices: Record<MetalType, number> = { GOLD: 3000, SILVER: 35, PLATINUM: 900, PALLADIUM: 900 };
const kilo = product({ id: 2, sku: 'GOLD-1KG', weight: 1000, spreadSell: 0.035 });

describe('evaluateOffers', () => {
  const cases: [string, RuleBranchId, RequestFacts, string[]][] = [
    ['the first two matches in order', 'all', { product: 'GOLD-1KG', metal: 'gold', budget: 5000 }, ['swap', 'budget']],
    ['never a third offer', 'all', { product: 'GOLD-1KG', metal: 'gold', budget: 200000 }, ['swap', 'manager']],
    ['the branch tab before All branches', 'dublin', { metal: 'gold', category: 'coin', budget: 5000 }, ['push', 'budget']],
    ['one offer once, though two rules name it', 'dublin', { metal: 'gold', category: 'coin' }, ['push']],
    ['another branch ignores the Dublin tab', 'cork', { metal: 'gold', category: 'coin', budget: 5000 }, ['budget', 'push']],
    ['the fallback when nothing matches', 'all', { metal: 'silver' }, ['best-fit']],
    ['a branch fallback over the All one', 'cork', { metal: 'silver' }, ['cork-fit']],
    ['the All fallback for a branch without one', 'dublin', { metal: 'silver' }, ['best-fit']],
    ['an unknown budget is in no range', 'all', { metal: 'gold' }, ['push']],
    ['a budget on the edge of the range is in it', 'all', { metal: 'gold', budget: 20000 }, ['budget', 'push']],
  ];

  it.each(cases)('gives %s', (_name, branch, facts, expected) => {
    expect(evaluateOffers(rules, facts, { branch, at: NOW }).map((match) => match.offer.id)).toEqual(expected);
  });

  it('skips an offer over its budget ceiling', () => {
    const capped: RuleSet = { ...rules, offers: rules.offers.map((o) => (o.id === 'push' ? { ...o, maxBudget: 100 } : o)) };
    const ids = evaluateOffers(capped, { metal: 'gold', budget: 500 }, { branch: 'all', at: NOW }).map((m) => m.offer.id);
    expect(ids).toEqual(['best-fit']);
  });

  const periods: [string, string, string[]][] = [
    ['before it starts', '2027-01-31T23:59:59Z', ['best-fit']],
    ['from its first moment', '2027-02-01T00:00:00Z', ['push']],
    ['up to its end', '2027-02-28T23:59:59Z', ['push']],
    ['at its end', '2027-03-01T00:00:00Z', ['best-fit']],
  ];

  it.each(periods)('reads a dated rule %s', (_name, at, expected) => {
    const dated: RuleSet = {
      ...rules,
      offerRules: {
        all: [
          {
            id: 'feb',
            when: when(),
            offerId: 'push',
            effectiveFrom: '2027-02-01T00:00:00Z',
            effectiveUntil: '2027-03-01T00:00:00Z',
          },
        ],
      },
    };
    expect(evaluateOffers(dated, {}, { branch: 'all', at: new Date(at) }).map((m) => m.offer.id)).toEqual(expected);
  });
});

describe('strictestLimit', () => {
  const oneOz = { product: 'GOLD-1OZ', metal: 'gold', category: 'bar', stockConfirmed: true };
  const cases: [string, RuleBranchId, Record<string, string | boolean>, string, string | null][] = [
    ['the highest of two matches, whatever the order', 'all', oneOz, '2027-01-15', 'l2'],
    ['a stricter branch limit', 'dublin', oneOz, '2027-01-15', 'dl'],
    ['only the All limits elsewhere', 'cork', oneOz, '2027-01-15', 'l2'],
    ['a branch limit on its own', 'barcelona', { metal: 'silver' }, '2027-01-15', 'bl'],
    ['nothing when nothing matches', 'all', { metal: 'silver' }, '2027-01-15', null],
    ['a dated limit inside its dates', 'all', { metal: 'platinum' }, '2027-01-15', 'l-jan'],
    ['no dated limit after them', 'all', { metal: 'platinum' }, '2027-02-15', null],
  ];

  it.each(cases)('gives %s', (_name, branch, facts, date, expected) => {
    const limit = strictestLimit(rules, facts, { branch, at: new Date(`${date}T12:00:00Z`) });
    expect(limit?.id ?? null).toBe(expected);
  });
});

describe('a product with no stored category', () => {
  const cases: [string, string, string, string | null][] = [
    ['a bar by its name', '1oz Gold Bar', 'bar', 'c'],
    ['a coin otherwise', '1oz Britannia', 'coin', null],
  ];

  it.each(cases)('is read as %s', (_name, name, category, expected) => {
    const facts = productRuleFacts(product({ sku: 'OLD', name, category: null }), false);
    expect(facts.category).toBe(category);
    const barLimit: RuleSet = {
      ...rules,
      limits: { all: [{ id: 'c', when: when(is('category', 'bar')), minPremiumPercent: '4' }] },
    };
    expect(strictestLimit(barLimit, facts, { branch: 'all', at: NOW })?.id ?? null).toBe(expected);
  });
});

describe('quoteOffer', () => {
  const offer = (premium: unknown) => RuleOfferSchema.parse({ id: 'x', kind: 'offer', premium });
  const fixed = (percent: string) => offer({ mode: 'fixed', percent });
  const silver = product({ sku: 'SILVER-1OZ', metalType: 'SILVER', category: 'COIN', spreadSell: 0.28, vatRate: 0.23 });

  type Case = [string, Parameters<typeof quoteOffer>[0]['offer'], RawProduct, RuleBranchId, number, string | null];
  const cases: Case[] = [
    ['the normal premium', offer({ mode: 'normal' }), product({}), 'all', 0.059, null],
    ['a reduced premium above the limit', fixed('4.50'), product({}), 'all', 0.045, null],
    ['no lower than the limit', fixed('2.00'), product({}), 'all', 0.04, 'l2'],
    ['no lower than a stricter branch limit', offer({ mode: 'match', productId: 'GOLD-1KG' }), product({}), 'dublin', 0.05, 'dl'],
    ['never more than the normal premium', fixed('9'), product({}), 'all', 0.059, null],
    ['the normal premium when the limit is above it', fixed('3'), product({ spreadSell: 0.038 }), 'all', 0.038, 'l2'],
    ['a reduced premium where no limit applies', fixed('1'), silver, 'all', 0.01, null],
  ];

  it.each(cases)('quotes %s', (_name, chosen, item, branch, premium, heldBy) => {
    const quote = quoteOffer({
      rules,
      offer: chosen,
      product: item,
      matchProduct: kilo,
      stockConfirmed: true,
      spotPrices,
      quantity: 3,
      context: { branch, at: NOW },
    });
    const priced = calculateProductPrice({ ...item, spreadSell: premium }, spotPrices);

    expect(quote).toEqual({
      premium,
      reduced: premium < item.spreadSell,
      heldBy,
      unitPrice: priced.priceSell,
      unitPriceExVat: priced.priceSellVatExcl,
      total: priced.priceSell * 3,
      totalExVat: priced.priceSellVatExcl * 3,
    });
  });

  it('uses the normal premium when the product to match is not given', () => {
    const quote = quoteOffer({
      rules,
      offer: offer({ mode: 'match', productId: 'GOLD-1KG' }),
      product: product({}),
      stockConfirmed: true,
      spotPrices,
      quantity: 1,
      context: { branch: 'all', at: NOW },
    });
    expect(quote.premium).toBe(0.059);
  });
});

describe('activeRuleVersion', () => {
  const version = (n: number, status: RuleVersion['status'], effectiveFrom?: string): RuleVersion =>
    RuleVersionSchema.parse({ version: n, status, effectiveFrom, rules });

  const cases: [string, RuleVersion[], number | null][] = [
    ['the newest published', [version(2, 'published'), version(1, 'published')], 2],
    ['never a draft', [version(1, 'published'), version(2, 'draft')], 1],
    ['the one before a rolled-back one', [version(1, 'published'), version(2, 'rolled-back')], 1],
    ['the old one until the new one starts', [version(1, 'published'), version(2, 'published', '2027-02-01T00:00:00Z')], 1],
    ['none when nothing is published', [version(1, 'draft')], null],
  ];

  it.each(cases)('picks %s', (_name, versions, expected) => {
    expect(activeRuleVersion(versions, NOW)?.version ?? null).toBe(expected);
  });
});

describe('stored rules', () => {
  const limit = (condition: unknown, minPremiumPercent = '4') =>
    RuleSetSchema.safeParse({
      offers: [],
      offerRules: {},
      fallbacks: {},
      limits: { all: [{ id: 'l', when: condition, minPremiumPercent }] },
    }).success;

  const cases: [string, unknown, boolean][] = [
    ['a finished rule', when(is('metal', 'gold')), true],
    ['an empty group', when(), true],
    ['a field products do not have', when(is('budget', 5)), false],
    ['an operator the field cannot take', when(is('metal', 'gold', 'gt')), false],
    ['a value outside the options', when(is('metal', 'copper')), false],
    ['a missing value', when(is('weight', undefined, 'gte')), false],
    ['a range the wrong way round', when(is('weight', [100, 1], 'between')), false],
  ];

  it.each(cases)('checks %s', (_name, condition, ok) => {
    expect(limit(condition)).toBe(ok);
  });

  it.each(['-1', '101', '4,5', ''])('refuses the premium "%s"', (percent) => {
    expect(limit(when(), percent)).toBe(false);
  });
});

describe('condition matching', () => {
  const match = (condition: RuleCondition, facts: RequestFacts) =>
    evaluateOffers(
      { ...rules, offerRules: { all: [{ id: 't', when: condition, offerId: 'push' }] } },
      facts,
      { branch: 'all', at: NOW },
    )[0]?.ruleId === 't';

  const cases: [string, RuleCondition, RequestFacts, boolean][] = [
    ['or', { kind: 'group', combinator: 'or', children: [is('metal', 'gold'), is('metal', 'silver')] }, { metal: 'silver' }, true],
    ['not', { kind: 'group', combinator: 'and', not: true, children: [is('metal', 'gold')] }, { metal: 'gold' }, false],
    ['neq with no value known', when(is('metal', 'gold', 'neq')), {}, false],
    ['isNull', when(is('budget', undefined, 'isNull')), {}, true],
    ['isNotNull with no value known', when(is('budget', undefined, 'isNotNull')), {}, false],
    ['not with no value known', not(is('budget', 100, 'gt')), {}, false],
    ['not around a group holding an unknown', not(when(is('budget', 100, 'gt'))), {}, false],
    ['not of an and already false', not(is('metal', 'gold'), is('budget', 100, 'gt')), { metal: 'silver' }, true],
    ['not of an and left open', not(is('metal', 'gold'), is('budget', 100, 'gt')), { metal: 'gold' }, false],
    ['or settled by the known side', either(is('budget', 100, 'gt'), is('metal', 'gold')), { metal: 'gold' }, true],
    ['not of an or left open', { ...either(is('budget', 100, 'gt'), is('metal', 'gold')), not: true }, { metal: 'silver' }, false],
    ['not of a missing value that isNull asks for', not(is('budget', undefined, 'isNull')), {}, false],
    ['in', when(is('metal', ['gold', 'silver'], 'in')), { metal: 'silver' }, true],
    ['notIn', when(is('metal', ['gold'], 'notIn')), { metal: 'gold' }, false],
    ['gt at the figure', when(is('quantity', 2, 'gt')), { quantity: 2 }, false],
    ['lte at the figure', when(is('quantity', 2, 'lte')), { quantity: 2 }, true],
    ['notBetween', when(is('quantity', [2, 4], 'notBetween')), { quantity: 5 }, true],
  ];

  it.each(cases)('handles %s', (_name, condition, facts, expected) => {
    expect(match(condition, facts)).toBe(expected);
  });
});
