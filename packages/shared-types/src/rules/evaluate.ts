import { Decimal } from 'decimal.js';
import { calculateProductPrice } from '../product-pricing';
import type { RawProduct } from '../product.schema';
import type { MetalType } from '../spot-price.schema';
import type { RuleBranchId } from './catalogue';
import { matchesCondition, type RuleFacts } from './conditions';
import type { LimitRule, OfferRule, RuleOffer, RuleSet, RuleVersion } from './rule-set.schema';

/** The assistant is given at most this many offers. */
export const MAX_OFFERS = 2;

export interface RuleContext {
  /** `all` applies the All branches rules only. */
  branch: RuleBranchId;
  at: Date;
}

export interface RequestFacts {
  intent?: 'buy' | 'sell';
  metal?: string;
  category?: string;
  product?: string;
  quantity?: number;
  budget?: number;
  stockConfirmed?: boolean;
}

function time(value: string): number {
  const ms = Date.parse(value);
  if (Number.isNaN(ms)) throw new Error(`Invalid rule date "${value}"`);
  return ms;
}

function inForce(period: { effectiveFrom?: string; effectiveUntil?: string }, at: Date): boolean {
  if (period.effectiveFrom && at.getTime() < time(period.effectiveFrom)) return false;
  return !period.effectiveUntil || at.getTime() < time(period.effectiveUntil);
}

/**
 * The version that applies at a moment: the highest published one whose start date has come. Drafts and rolled-back
 * versions never apply, so rolling one back brings the one before it into use again.
 */
export function activeRuleVersion<T extends Pick<RuleVersion, 'version' | 'status' | 'effectiveFrom'>>(
  versions: readonly T[],
  at: Date,
): T | null {
  let active: T | null = null;
  for (const version of versions) {
    if (version.status !== 'published' || !inForce({ effectiveFrom: version.effectiveFrom }, at)) continue;
    if (!active || version.version > active.version) active = version;
  }
  return active;
}

/** The branch's own list first, then All branches. */
function forBranch<T>(lists: Partial<Record<RuleBranchId, T[]>>, branch: RuleBranchId): T[] {
  const own = branch === 'all' ? [] : (lists[branch] ?? []);
  return [...own, ...(lists.all ?? [])];
}

function withinBudget(offer: RuleOffer, facts: RequestFacts): boolean {
  if (offer.maxBudget === undefined) return true;
  return facts.budget !== undefined && facts.budget <= offer.maxBudget;
}

export interface MatchedOffer {
  offer: RuleOffer;
  /** Null when this is the fallback. */
  ruleId: string | null;
}

/**
 * Up to two different offers for a request: the first rules that match, branch tab before All branches. When none
 * matches, the fallback alone. Empty when there is no usable fallback either.
 */
export function evaluateOffers(rules: RuleSet, facts: RequestFacts, context: RuleContext): MatchedOffer[] {
  const offers = new Map(rules.offers.map((offer) => [offer.id, offer]));
  const found: MatchedOffer[] = [];

  for (const rule of forBranch<OfferRule>(rules.offerRules, context.branch)) {
    if (found.length === MAX_OFFERS) break;
    const offer = offers.get(rule.offerId);
    if (!offer || found.some((match) => match.offer.id === offer.id)) continue;
    if (!inForce(rule, context.at) || !matchesCondition(rule.when, facts as RuleFacts)) continue;
    if (withinBudget(offer, facts)) found.push({ offer, ruleId: rule.id });
  }
  if (found.length > 0) return found;

  const fallbackId = rules.fallbacks[context.branch] ?? rules.fallbacks.all;
  const fallback = fallbackId === undefined ? undefined : offers.get(fallbackId);
  return fallback && withinBudget(fallback, facts) ? [{ offer: fallback, ruleId: null }] : [];
}

/**
 * The facts a premium limit tests, for one product. The catalogue's `product` value is the SKU. Older products have no
 * stored category, so it is read from the name as the product table does: a category limit must not miss them.
 */
export function productRuleFacts(product: RawProduct, stockConfirmed: boolean): RuleFacts {
  return {
    product: product.sku,
    metal: product.metalType.toLowerCase(),
    category: (product.category ?? (/bar/i.test(product.name) ? 'BAR' : 'COIN')).toLowerCase(),
    weight: product.weight,
    stockConfirmed,
  };
}

/** The highest minimum premium among all the limits that match, or null when none does. */
export function strictestLimit(rules: RuleSet, facts: RuleFacts, context: RuleContext): LimitRule | null {
  let strictest: LimitRule | null = null;
  for (const rule of forBranch<LimitRule>(rules.limits, context.branch)) {
    if (!inForce(rule, context.at) || !matchesCondition(rule.when, facts)) continue;
    if (!strictest || new Decimal(rule.minPremiumPercent).gt(strictest.minPremiumPercent)) strictest = rule;
  }
  return strictest;
}

export interface RuleQuote {
  /** The premium used, as a fraction like `spreadSell` (0.035 is 3.50%). */
  premium: number;
  /** Below the product's normal premium. */
  reduced: boolean;
  /** The limit that stopped the offer going as low as it asked: anything lower needs a manager. */
  heldBy: string | null;
  unitPrice: number;
  unitPriceExVat: number;
  total: number;
  totalExVat: number;
}

export interface QuoteInput {
  rules: RuleSet;
  offer: RuleOffer;
  product: RawProduct;
  /** Needed when the offer matches another product's premium; without it the normal premium is used. */
  matchProduct?: RawProduct;
  stockConfirmed: boolean;
  spotPrices: Record<MetalType, number>;
  quantity: number;
  context: RuleContext;
}

/**
 * Prices a product under an offer. Without an offer asking for less, the price is the product table's own. An offer
 * can lower the premium down to the strictest limit and no further; it never raises a price, and a limit set above the
 * normal premium leaves the normal premium in place.
 */
export function quoteOffer(input: QuoteInput): RuleQuote {
  const { rules, offer, product, matchProduct, context } = input;
  const normal = new Decimal(product.spreadSell);

  let asked = normal;
  if (offer.premium.mode === 'fixed') asked = new Decimal(offer.premium.percent).div(100);
  else if (offer.premium.mode === 'match' && matchProduct?.sku === offer.premium.productId) {
    asked = new Decimal(matchProduct.spreadSell);
  }

  let premium = Decimal.min(asked, normal);
  let heldBy: string | null = null;
  if (premium.lt(normal)) {
    const limit = strictestLimit(rules, productRuleFacts(product, input.stockConfirmed), context);
    const floor = limit && new Decimal(limit.minPremiumPercent).div(100);
    if (limit && floor && premium.lt(floor)) {
      premium = Decimal.min(floor, normal);
      heldBy = limit.id;
    }
  }

  const priced = calculateProductPrice({ ...product, spreadSell: premium.toNumber() }, input.spotPrices);
  const times = (unit: number) => new Decimal(unit).times(input.quantity).toNumber();

  return {
    premium: premium.toNumber(),
    reduced: premium.lt(normal),
    heldBy,
    unitPrice: priced.priceSell,
    unitPriceExVat: priced.priceSellVatExcl,
    total: times(priced.priceSell),
    totalExVat: times(priced.priceSellVatExcl),
  };
}
