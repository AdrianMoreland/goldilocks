import type { TradeTransactionType } from './trade.schema';

// ============================================================================
// PRICING MATH - pure domain logic, no I/O.
//
// Ported from the Merrion Gold Apps Script tool's PricingMath.gs / MeltMath.gs
// (the source comments there literally flagged these as "the file to lift
// into a shared TS package").
// ============================================================================

export const GRAMS_PER_TROY_OUNCE = 31.1034768;

/**
 * How old a market price (its vendor time) can be before the assistant
 * calls it possibly out of date. The dashboard's dot follows the fetch age
 * instead (see spot-freshness.ts).
 */
export const SPOT_STALE_AFTER_MS = 15 * 60 * 1000;

/**
 * Whole-euro rounding for quoted product prices, always in the dealer's
 * favour: a price we charge rounds UP, a buyback we pay rounds DOWN. The
 * value is snapped to cents first so float noise (2948.0000000004) doesn't
 * push a whole-euro price up by €1.
 */
export function roundSellPrice(value: number): number {
  return Math.ceil(Math.round(value * 100) / 100);
}

export function roundBuyPrice(value: number): number {
  return Math.floor(Math.round(value * 100) / 100);
}

/** Bonded (deferred-VAT storage) products are recognised by name, as the product table does. */
export function isBondedProduct(name: string): boolean {
  return /bonded/i.test(name);
}

/**
 * The VAT rate a customer actually pays. Bonded products carry no VAT, so
 * the stored rate (the seed gave every non-gold product 23%) is ignored for
 * them and Price equals Price ex. VAT.
 */
export function effectiveVatRate(product: { name: string; vatRate: number }): number {
  return isBondedProduct(product.name) ? 0 : product.vatRate;
}

/**
 * Prices one line: a buy (customer pays a premium over spot) or a sell
 * (customer receives a discount off spot).
 *
 * Rounding always favors the dealer, not the customer:
 *   - 'buying'  (dealer sells to customer)   -> round UP   (Math.ceil)
 *   - 'selling' (dealer buys from customer)  -> round DOWN (Math.floor)
 */
export function computeTransactionPrice(
  basePrice: number,
  transactionType: TradeTransactionType,
  percent: number,
): number {
  if (transactionType === 'buying') {
    return roundSellPrice(basePrice * (1 + percent / 100));
  }

  return roundBuyPrice(basePrice * (1 - percent / 100));
}

/** Handling fee for paying by card or cash, in percent. It sits on top of a selling price; the premium is unchanged. */
export const CARD_FEE_PERCENT = 2;

/** A selling price per unit with the card/cash fee, rounded up to the next whole euro. Buyback prices never take it. */
export function withCardFee(unitPrice: number): number {
  return computeTransactionPrice(unitPrice, 'buying', CARD_FEE_PERCENT);
}

export function computeMeltValue(
  spotPerGram: number,
  meltFactor: number,
  purity: number,
  weight: number,
): number {
  return spotPerGram * meltFactor * purity * weight;
}

// ============================================================================
// PROFIT ANALYSIS - Portfolio P/L subtab.
//
// Ported from PricingMath.gs. `productMultiplier` there was
// baseProductSpot / masterSpot - a per-row snapshot ratio. Goldilocks has no
// such snapshot (every price is computed live from spot), and since
// baseProductSpot itself is just spot * weight/troyOunce at read time, the
// ratio collapses to a spot-independent constant: weight / troyOunce. Callers
// should pass `product.weight / GRAMS_PER_TROY_OUNCE`.
// ============================================================================

export type ProfitAnalysisMissingField = 'spot' | 'premium' | 'price';

/**
 * Exactly one of {spot, premium, price} is unknown; the other two determine
 * it. Throws a plain Error with a user-facing message on invalid input -
 * callers in an HTTP context should catch and rethrow as a 400.
 */
export function solveMissingPurchaseField(
  missingField: ProfitAnalysisMissingField,
  purchaseSpot: number,
  purchasePremium: number,
  purchasePrice: number,
  productMultiplier: number,
): { purchaseSpot: number; purchasePremium: number; purchasePrice: number } {
  if (missingField === 'price') {
    if (!isFinite(purchaseSpot) || purchaseSpot <= 0) {
      throw new Error('Please enter a valid purchase spot.');
    }
    if (!isFinite(purchasePremium) || purchasePremium < 0) {
      throw new Error('Please enter a valid purchase premium.');
    }
    purchasePrice = purchaseSpot * productMultiplier * (1 + purchasePremium / 100);
  } else if (missingField === 'premium') {
    if (!isFinite(purchaseSpot) || purchaseSpot <= 0) {
      throw new Error('Please enter a valid purchase spot.');
    }
    if (!isFinite(purchasePrice) || purchasePrice <= 0) {
      throw new Error('Please enter a valid purchase price.');
    }
    const adjustedSpot = purchaseSpot * productMultiplier;
    if (adjustedSpot <= 0) {
      throw new Error('Unable to calculate the purchase premium.');
    }
    purchasePremium = (purchasePrice / adjustedSpot - 1) * 100;
  } else if (missingField === 'spot') {
    if (!isFinite(purchasePremium) || purchasePremium < 0) {
      throw new Error('Please enter a valid purchase premium.');
    }
    if (!isFinite(purchasePrice) || purchasePrice <= 0) {
      throw new Error('Please enter a valid purchase price.');
    }
    const denominator = productMultiplier * (1 + purchasePremium / 100);
    if (denominator <= 0) {
      throw new Error('Unable to calculate the purchase spot.');
    }
    purchaseSpot = purchasePrice / denominator;
  } else {
    throw new Error('Invalid field selection.');
  }

  return { purchaseSpot, purchasePremium, purchasePrice };
}

export function computeCurrentBuybackValue(
  currentSpot: number,
  currentDiscount: number,
  productMultiplier: number,
): number {
  const currentAdjustedSpot = currentSpot * productMultiplier;
  return currentAdjustedSpot * (1 - currentDiscount / 100);
}

export function computeProfit(
  currentBuybackValue: number,
  purchasePrice: number,
): { profit: number; profitPercent: number } {
  const profit = currentBuybackValue - purchasePrice;
  const profitPercent = purchasePrice !== 0 ? (profit / purchasePrice) * 100 : 0;
  return { profit, profitPercent };
}

export function computeRequiredSpotForTarget(
  purchasePrice: number,
  targetProfit: number,
  productMultiplier: number,
  currentDiscount: number,
): { requiredPrice: number; requiredSpot: number; targetReturn: number } {
  const requiredPrice = purchasePrice + targetProfit;
  const requiredDenominator = productMultiplier * (1 - currentDiscount / 100);
  const requiredSpot = requiredDenominator > 0 ? requiredPrice / requiredDenominator : 0;
  const targetReturn = purchasePrice !== 0 ? (targetProfit / purchasePrice) * 100 : 0;

  return { requiredPrice, requiredSpot, targetReturn };
}
