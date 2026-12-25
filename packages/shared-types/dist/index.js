// src/product.schema.ts
import { z as z2 } from "zod";

// src/spot-price.schema.ts
import { z } from "zod";
var TaskStatusSchema = z.enum(["todo", "in-progress", "done"]);
var MetalTypeEnum = z.enum(["GOLD", "SILVER", "PLATINUM", "PALLADIUM"]);
var MetalSymbolSchema = z.enum(["XAU", "XAG", "XPT", "XPD"]);
var FetchSourceEnum = z.enum(["cache", "db", "live"]);
var SpotPriceSchema = z.object({
  id: z.string(),
  metalType: MetalTypeEnum,
  priceEur: z.number(),
  priceGbp: z.number(),
  previousClose: z.number(),
  change: z.number(),
  changePercent: z.number(),
  source: z.string(),
  timestamp: z.iso.datetime(),
  createdAt: z.iso.datetime(),
  fetchSource: FetchSourceEnum.optional(),
  /** True when a live fetch was actually attempted for this metal and failed, and this price is the last-known-good value served instead - distinct from a cache/DB hit that's just the normal cascade preference. */
  isFallback: z.boolean().optional()
});
var RawSpotPriceSchema = z.object({
  id: z.string(),
  metalType: MetalTypeEnum,
  priceEur: z.number(),
  priceGbp: z.number(),
  source: z.string(),
  timestamp: z.iso.datetime(),
  createdAt: z.iso.datetime(),
  fetchSource: FetchSourceEnum.optional(),
  isFallback: z.boolean().optional()
});
var HistoricSpotSchema = z.object({
  metalType: MetalTypeEnum,
  priceEur: z.number(),
  priceGbp: z.number(),
  timestamp: z.iso.datetime()
});
var CreateSpotPriceDtoSchema = z.object({
  title: z.string().min(1, "Title is required").max(200, "Title must be less than 200 characters"),
  description: z.string().max(500).optional().default("")
});
var SpotPriceArraySchema = z.array(SpotPriceSchema);
var SpotPriceMapSchema = z.record(MetalTypeEnum, SpotPriceSchema);
var TaskQueryParamsSchema = z.object({
  status: TaskStatusSchema.optional(),
  search: z.string().max(200).optional()
});

// src/product.schema.ts
var isoDateString = z2.preprocess((val) => {
  if (val instanceof Date) return val.toISOString();
  if (typeof val === "string") return val;
  return void 0;
}, z2.iso.datetime());
var ProductCategoryEnum = z2.enum(["BAR", "COIN"]);
var ProductSchema = z2.object({
  id: z2.number(),
  sku: z2.string(),
  name: z2.string(),
  metalType: MetalTypeEnum,
  weight: z2.number(),
  spotPrice: z2.number(),
  spreadBuy: z2.number(),
  spreadSell: z2.number(),
  vatRate: z2.number(),
  category: ProductCategoryEnum.nullable().optional(),
  description: z2.string(),
  // Calculated fields
  // Raw market value of this product's own weight at the current spot price
  // (spot / troy oz * weight) - no premium/discount/VAT applied. Distinct
  // from `spotPrice`, which is the flat per-ounce metal price and is the
  // same for every product of a metal; this is what the product table's
  // "Market Price" column shows per row.
  marketValue: z2.number(),
  priceSell: z2.number(),
  priceSellVatExcl: z2.number(),
  priceBuy: z2.number(),
  stock: z2.number(),
  isActive: z2.boolean(),
  updatedAt: isoDateString,
  createdAt: isoDateString
});
var RawProductSchema = z2.object({
  id: z2.number(),
  sku: z2.string(),
  name: z2.string(),
  metalType: MetalTypeEnum,
  weight: z2.number(),
  spreadBuy: z2.number(),
  spreadSell: z2.number(),
  vatRate: z2.number(),
  stock: z2.number(),
  isActive: z2.boolean(),
  category: ProductCategoryEnum.nullable().optional(),
  description: z2.string().nullable().optional(),
  /** Staff-written text shown on the public shop's product page. Never the admin `description`. */
  shopDescription: z2.string().nullable().optional(),
  createdAt: isoDateString,
  updatedAt: isoDateString
});
var CreateProductDtoSchema = z2.object({
  sku: z2.string().max(64),
  name: z2.string().max(200),
  metalType: MetalTypeEnum,
  weight: z2.number(),
  spreadBuy: z2.number(),
  spreadSell: z2.number(),
  vatRate: z2.number(),
  stock: z2.number(),
  category: ProductCategoryEnum.nullable().optional(),
  description: z2.string().max(2e3).optional()
});
var UpdateProductFullDtoSchema = ProductSchema.omit({ id: true, createdAt: true, updatedAt: true }).partial().extend({
  // still allow explicit optional overrides for calculated/update-only fields
  priceSell: z2.number().optional(),
  priceBuy: z2.number().optional(),
  isActive: z2.boolean().optional(),
  // Wider than the create limits, so a product saved before these existed can still be edited.
  sku: z2.string().max(200).optional(),
  name: z2.string().max(500).optional(),
  description: z2.string().max(2e4).optional(),
  // The `updatedAt` the edit form was opened with. When given and the product has changed since, the
  // API refuses the save (409) instead of silently overwriting another admin's change. Optional so
  // callers that do not send it behave as before.
  expectedUpdatedAt: z2.iso.datetime().optional()
});
var SHOP_DESCRIPTION_MAX = 2e3;
var UpdateShopDescriptionSchema = z2.object({
  shopDescription: z2.string().trim().max(SHOP_DESCRIPTION_MAX),
  /** As on a product edit: the save is refused (409) if the product changed since this was read. */
  expectedUpdatedAt: z2.iso.datetime().optional()
});
var UpdateStockRequestSchema = z2.object({
  stock_quantity: z2.number().int().nonnegative()
});
var ProductsSchema = z2.array(ProductSchema);
var ProductArraySchema = z2.array(ProductSchema);
var ProductMapSchema = z2.record(MetalTypeEnum, ProductSchema);

// src/product-name.ts
var WEIGHT_SPACE_RE = /(\d+(?:[./]\d+)?)\s+(oz|kg|g)\b/gi;
function normalizeProductName(name) {
  return name.replace(WEIGHT_SPACE_RE, "$1$2").trim();
}

// src/common.schema.ts
import { z as z3 } from "zod";
var ApiSuccessResponseSchema = (dataSchema) => z3.object({
  success: z3.literal(true),
  data: dataSchema,
  message: z3.string().optional()
});
var ApiErrorResponseSchema = z3.object({
  success: z3.literal(false),
  error: z3.object({
    code: z3.string(),
    message: z3.string(),
    details: z3.any().optional()
  }),
  timestamp: z3.iso.datetime()
});
var PaginationSchema = z3.object({
  page: z3.coerce.number().int().min(1).default(1),
  limit: z3.coerce.number().int().min(1).max(100).default(20)
});
var HealthCheckSchema = z3.object({
  status: z3.literal("ok"),
  timestamp: z3.iso.datetime(),
  uptime: z3.number(),
  environment: z3.string()
});

// src/auth.schemas.ts
import { z as z4 } from "zod";
var UserRole = z4.enum(["ADMIN", "USER", "MANAGER"]);
var UserStatus = z4.enum(["ACTIVE", "INACTIVE", "SUSPENDED"]);
var Platform = z4.enum(["web", "mobile", "admin"]);
var UserSchema = z4.object({
  id: z4.string(),
  email: z4.email("Invalid email format"),
  username: z4.string().min(3, "Username must be at least 3 characters").max(20, "Username must be less than 20 characters").regex(/^[a-zA-Z0-9_]+$/, "Username can only contain letters, numbers, and underscores"),
  role: UserRole,
  status: UserStatus,
  createdAt: z4.date(),
  updatedAt: z4.date()
});
var LoginSchema = z4.object({
  email: z4.email("Please enter a valid email"),
  password: z4.string().min(1, "Password is required"),
  platform: Platform,
  rememberMe: z4.boolean().optional().default(false)
});
var RegisterSchema = z4.object({
  email: z4.email("Please enter a valid email"),
  username: z4.string().min(3, "Username must be at least 3 characters").max(20, "Username must be less than 20 characters").regex(/^[a-zA-Z0-9_]+$/, "Username can only contain letters, numbers, and underscores"),
  password: z4.string().min(8, "Password must be at least 8 characters").max(100, "Password must be less than 100 characters").regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, "Password must contain at least one lowercase letter, one uppercase letter, and one number"),
  confirmPassword: z4.string(),
  platform: Platform
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords do not match",
  path: ["confirmPassword"]
});
var ChangePasswordSchema = z4.object({
  currentPassword: z4.string().min(1, "Current password is required"),
  newPassword: z4.string().min(8, "New password must be at least 8 characters").max(100, "New password must be less than 100 characters"),
  confirmNewPassword: z4.string()
}).refine((data) => data.newPassword === data.confirmNewPassword, {
  message: "New passwords do not match",
  path: ["confirmNewPassword"]
});
var AuthResponseSchema = z4.object({
  accessToken: z4.string(),
  refreshToken: z4.string(),
  user: UserSchema.omit({ createdAt: true, updatedAt: true }),
  expiresIn: z4.number()
});
var UserProfileSchema = z4.object({
  id: z4.uuid(),
  email: z4.email(),
  username: z4.string(),
  role: UserRole,
  status: UserStatus,
  createdAt: z4.iso.datetime()
});
var MessageResponseSchema = z4.object({
  message: z4.string()
});

// src/market-data.schema.ts
import { z as z5 } from "zod";
var MarketDataResponseSchema = z5.object({
  spotPrices: z5.array(SpotPriceSchema),
  historicSpot: z5.array(HistoricSpotSchema),
  products: z5.array(ProductSchema),
  /** When the market price shown was struck: the vendor's own time, the oldest across spotPrices. Null when there is no price. Not when we fetched it, and not when this request ran. */
  snapshotAt: z5.iso.datetime().nullable(),
  /** When we last received these prices from the vendor: the oldest fetch time across spotPrices. The freshness dot follows this. Null when there is no price. */
  lastFetchAt: z5.iso.datetime().nullable(),
  /** True while the price cron is paused: nothing refreshes the prices until someone clicks Refresh. */
  autoRefreshPaused: z5.boolean(),
  /**
   * Set when one or more metals fell all the way through cache → DB → the
   * live API without finding a usable (non-zero, non-stale) price, so the
   * UI ends up showing €0.00 for them. Null when every metal resolved to a
   * real price. The frontend surfaces this as a toast rather than silently
   * showing zero with no explanation.
   */
  priceWarning: z5.string().nullable(),
  /** Same information as priceWarning, structured - lets the UI mark individual metal cards as failed rather than only showing one combined text warning. */
  degradedMetals: z5.array(MetalTypeEnum)
});
var SpotStatusResponseSchema = MarketDataResponseSchema.pick({
  snapshotAt: true,
  lastFetchAt: true,
  autoRefreshPaused: true,
  degradedMetals: true
});
var RefreshResponseSchema = z5.object({
  spot: SpotPriceSchema,
  products: z5.array(ProductSchema),
  snapshotAt: z5.iso.datetime().nullable()
});
var RecalculateOverridesSchema = z5.object({
  GOLD: z5.number().positive().optional(),
  SILVER: z5.number().positive().optional(),
  PLATINUM: z5.number().positive().optional(),
  PALLADIUM: z5.number().positive().optional()
});
var HistoricCloseQuerySchema = z5.object({
  date: z5.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD").refine((value) => {
    const parsed = /* @__PURE__ */ new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
  }, "Not a real calendar date").optional()
});
var IntradaySpotResponseSchema = z5.object({
  /** Midnight in Dublin, as an ISO instant. */
  since: z5.iso.datetime(),
  /** Fewest points a metal needs for the 1D range to be offered. */
  minPoints: z5.number().int().nonnegative(),
  points: z5.array(
    z5.object({
      metalType: MetalTypeEnum,
      priceEur: z5.number(),
      timestamp: z5.iso.datetime()
    })
  )
});

// src/trade.schema.ts
import { z as z6 } from "zod";
var TradeTransactionTypeEnum = z6.enum(["buying", "selling"]);
var TradeProductSchema = z6.object({
  id: z6.number(),
  sku: z6.string(),
  name: z6.string(),
  weight: z6.number(),
  metalType: MetalTypeEnum,
  premiumPct: z6.number(),
  discountPct: z6.number()
});
var TradeBootstrapResponseSchema = z6.object({
  metalType: MetalTypeEnum,
  spot: z6.number(),
  minSpot: z6.number(),
  maxSpot: z6.number(),
  products: z6.array(TradeProductSchema)
});
var TradeCartItemRequestSchema = z6.object({
  productId: z6.number(),
  quantity: z6.coerce.number().int().min(1).default(1),
  percent: z6.coerce.number().min(0)
});
var TRADE_CART_MAX_ITEMS = 100;
var TradeCartRequestSchema = z6.object({
  metalType: MetalTypeEnum,
  transactionType: TradeTransactionTypeEnum,
  customSpot: z6.coerce.number().positive().optional(),
  items: z6.array(TradeCartItemRequestSchema).min(1).max(TRADE_CART_MAX_ITEMS)
});
var TradeCartLineSchema = z6.object({
  productId: z6.number(),
  product: z6.string(),
  sku: z6.string(),
  weight: z6.number(),
  quantity: z6.number(),
  percent: z6.number(),
  unitPrice: z6.number(),
  lineTotal: z6.number()
});
var TradeCartResponseSchema = z6.object({
  metalType: MetalTypeEnum,
  transactionType: TradeTransactionTypeEnum,
  spot: z6.number(),
  lines: z6.array(TradeCartLineSchema),
  totalWeight: z6.number(),
  averagePerGram: z6.number(),
  totalPrice: z6.number()
});
var MeltCategoryKeyEnum = z6.enum(["24ct", "22ct", "90%", "Silver"]);
var MeltCategoryDataSchema = z6.object({
  metal: MetalTypeEnum,
  meltFactor: z6.number(),
  purity: z6.number()
});
var MeltCalculatorRequestSchema = z6.object({
  category: MeltCategoryKeyEnum,
  weight: z6.coerce.number().positive(),
  /** The spot the user is quoting from (a card override) - omitted means the server's latest market spot. */
  customSpot: z6.number().positive().optional()
});
var MeltCalculatorResponseSchema = z6.object({
  category: MeltCategoryKeyEnum,
  metal: MetalTypeEnum,
  spot: z6.number(),
  spotPerGram: z6.number(),
  meltFactor: z6.number(),
  purity: z6.number(),
  weight: z6.number(),
  meltValue: z6.number()
});
var TRADE_METAL_SLIDER_BOUNDS = {
  GOLD: { min: 1e3, max: 5e3 },
  SILVER: { min: 10, max: 150 },
  PLATINUM: { min: 500, max: 3e3 },
  PALLADIUM: { min: 500, max: 3e3 }
};
var MELT_CATEGORIES = {
  "24ct": { metal: "GOLD", meltFactor: 0.85, purity: 1 },
  "22ct": { metal: "GOLD", meltFactor: 0.78776, purity: 0.916 },
  "90%": { metal: "GOLD", meltFactor: 0.729, purity: 0.9 },
  Silver: { metal: "SILVER", meltFactor: 0.8, purity: 0.9 }
};

// src/portfolio.schema.ts
import { z as z7 } from "zod";
var ProfitAnalysisMissingFieldEnum = z7.enum(["spot", "premium", "price"]);
var ProfitAnalysisRequestSchema = z7.object({
  metalType: MetalTypeEnum,
  productId: z7.number(),
  purchaseSpot: z7.coerce.number(),
  purchasePremium: z7.coerce.number(),
  purchasePrice: z7.coerce.number(),
  missingField: ProfitAnalysisMissingFieldEnum,
  currentSpot: z7.coerce.number().positive(),
  currentDiscount: z7.coerce.number().min(0).max(99.99),
  targetProfit: z7.coerce.number().min(0)
});
var ProfitAnalysisResponseSchema = z7.object({
  product: z7.string(),
  productMultiplier: z7.number(),
  purchaseSpot: z7.number(),
  purchasePremium: z7.number(),
  purchasePrice: z7.number(),
  currentSpot: z7.number(),
  currentDiscount: z7.number(),
  currentBuybackValue: z7.number(),
  profit: z7.number(),
  profitPercent: z7.number(),
  requiredSpot: z7.number(),
  requiredPrice: z7.number(),
  targetProfit: z7.number(),
  targetReturn: z7.number()
});
var PortfolioProductTypeFilterEnum = z7.enum(["either", "bar", "coin"]);
var PriorityStrengthEnum = z7.enum(["none", "low", "medium", "high"]);
var PORTFOLIO_MAX_BUDGET = 1e7;
var PortfolioBuildRequestSchema = z7.object({
  metalType: MetalTypeEnum,
  budget: z7.coerce.number().positive().max(PORTFOLIO_MAX_BUDGET),
  productType: PortfolioProductTypeFilterEnum,
  priorityProductId: z7.number().optional(),
  priorityStrength: PriorityStrengthEnum,
  /** The spot the user is quoting from (a card override) - omitted means the server's latest market spot. */
  customSpot: z7.number().min(1).optional(),
  /** Price every unit with the card/cash fee, so the budget covers it. */
  cardFee: z7.boolean().optional()
});
var PortfolioLineItemSchema = z7.object({
  product: z7.string(),
  quantity: z7.number(),
  weight: z7.number(),
  totalWeight: z7.number(),
  unitPrice: z7.number(),
  totalValue: z7.number(),
  premium: z7.number(),
  type: z7.enum(["bar", "coin"]),
  isPriority: z7.boolean()
});
var PortfolioStrategyResultSchema = z7.object({
  strategy: z7.object({
    id: z7.enum(["maximum", "balanced", "flexible"]),
    name: z7.string(),
    badge: z7.string(),
    description: z7.string()
  }),
  totalInvested: z7.number(),
  unspent: z7.number(),
  totalGrams: z7.number(),
  averagePerGram: z7.number(),
  averagePremium: z7.number(),
  pieces: z7.number(),
  largestPositionPercent: z7.number(),
  flexibilityScore: z7.number(),
  priorityQuantity: z7.number(),
  priorityShare: z7.number(),
  items: z7.array(PortfolioLineItemSchema)
});
var PortfolioBuildResponseSchema = z7.object({
  metalType: MetalTypeEnum,
  budget: z7.number(),
  productType: PortfolioProductTypeFilterEnum,
  priorityProductId: z7.number().nullable(),
  priorityStrength: PriorityStrengthEnum,
  results: z7.array(PortfolioStrategyResultSchema)
});

// src/pricing-math.ts
var GRAMS_PER_TROY_OUNCE = 31.1034768;
var SPOT_STALE_AFTER_MS = 15 * 60 * 1e3;
function roundSellPrice(value) {
  return Math.ceil(Math.round(value * 100) / 100);
}
function roundBuyPrice(value) {
  return Math.floor(Math.round(value * 100) / 100);
}
function isBondedProduct(name) {
  return /bonded/i.test(name);
}
function effectiveVatRate(product) {
  return isBondedProduct(product.name) ? 0 : product.vatRate;
}
function computeTransactionPrice(basePrice, transactionType, percent) {
  if (transactionType === "buying") {
    return roundSellPrice(basePrice * (1 + percent / 100));
  }
  return roundBuyPrice(basePrice * (1 - percent / 100));
}
var CARD_FEE_PERCENT = 2;
function withCardFee(unitPrice) {
  return computeTransactionPrice(unitPrice, "buying", CARD_FEE_PERCENT);
}
function computeMeltValue(spotPerGram, meltFactor, purity, weight) {
  return spotPerGram * meltFactor * purity * weight;
}
function solveMissingPurchaseField(missingField, purchaseSpot, purchasePremium, purchasePrice, productMultiplier) {
  if (missingField === "price") {
    if (!isFinite(purchaseSpot) || purchaseSpot <= 0) {
      throw new Error("Please enter a valid purchase spot.");
    }
    if (!isFinite(purchasePremium) || purchasePremium < 0) {
      throw new Error("Please enter a valid purchase premium.");
    }
    purchasePrice = purchaseSpot * productMultiplier * (1 + purchasePremium / 100);
  } else if (missingField === "premium") {
    if (!isFinite(purchaseSpot) || purchaseSpot <= 0) {
      throw new Error("Please enter a valid purchase spot.");
    }
    if (!isFinite(purchasePrice) || purchasePrice <= 0) {
      throw new Error("Please enter a valid purchase price.");
    }
    const adjustedSpot = purchaseSpot * productMultiplier;
    if (adjustedSpot <= 0) {
      throw new Error("Unable to calculate the purchase premium.");
    }
    purchasePremium = (purchasePrice / adjustedSpot - 1) * 100;
  } else if (missingField === "spot") {
    if (!isFinite(purchasePremium) || purchasePremium < 0) {
      throw new Error("Please enter a valid purchase premium.");
    }
    if (!isFinite(purchasePrice) || purchasePrice <= 0) {
      throw new Error("Please enter a valid purchase price.");
    }
    const denominator = productMultiplier * (1 + purchasePremium / 100);
    if (denominator <= 0) {
      throw new Error("Unable to calculate the purchase spot.");
    }
    purchaseSpot = purchasePrice / denominator;
  } else {
    throw new Error("Invalid field selection.");
  }
  return { purchaseSpot, purchasePremium, purchasePrice };
}
function computeCurrentBuybackValue(currentSpot, currentDiscount, productMultiplier) {
  const currentAdjustedSpot = currentSpot * productMultiplier;
  return currentAdjustedSpot * (1 - currentDiscount / 100);
}
function computeProfit(currentBuybackValue, purchasePrice) {
  const profit = currentBuybackValue - purchasePrice;
  const profitPercent = purchasePrice !== 0 ? profit / purchasePrice * 100 : 0;
  return { profit, profitPercent };
}
function computeRequiredSpotForTarget(purchasePrice, targetProfit, productMultiplier, currentDiscount) {
  const requiredPrice = purchasePrice + targetProfit;
  const requiredDenominator = productMultiplier * (1 - currentDiscount / 100);
  const requiredSpot = requiredDenominator > 0 ? requiredPrice / requiredDenominator : 0;
  const targetReturn = purchasePrice !== 0 ? targetProfit / purchasePrice * 100 : 0;
  return { requiredPrice, requiredSpot, targetReturn };
}

// src/spot-freshness.ts
var SPOT_FETCH_INTERVAL_MS = 5 * 60 * 1e3;
var SPOT_LATE_AFTER_MS = SPOT_FETCH_INTERVAL_MS + 60 * 1e3;
var SPOT_RED_AFTER_MS = 25 * 60 * 1e3;
var MAX_WEEKEND_GAP_MS = 50 * 60 * 60 * 1e3;
var LONDON_PARTS = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London",
  weekday: "short",
  hour: "2-digit",
  hourCycle: "h23"
});
function isSpotMarketClosed(at2) {
  const parts = LONDON_PARTS.formatToParts(at2);
  const weekday = parts.find((p) => p.type === "weekday")?.value;
  const hour = Number(parts.find((p) => p.type === "hour")?.value);
  if (weekday === "Sat") return true;
  if (weekday === "Fri") return hour >= 22;
  if (weekday === "Sun") return hour < 23;
  return false;
}
function ageMs(iso, now) {
  if (!iso) return null;
  const ms = new Date(iso).getTime();
  return Number.isFinite(ms) ? Math.max(0, now.getTime() - ms) : null;
}
function spotFreshness(input) {
  const { snapshotAt, now } = input;
  const priceAgeMs = ageMs(snapshotAt, now);
  if (priceAgeMs === null || !snapshotAt) {
    return { state: "unknown", priceAgeMs: null, fetchAgeMs: null };
  }
  const fetchAgeMs = ageMs(input.lastFetchAt, now) ?? priceAgeMs;
  if (fetchAgeMs <= SPOT_LATE_AFTER_MS) return { state: "fresh", priceAgeMs, fetchAgeMs };
  const isClosingPrice = isSpotMarketClosed(now) && priceAgeMs < MAX_WEEKEND_GAP_MS && isSpotMarketClosed(new Date(new Date(snapshotAt).getTime() + SPOT_RED_AFTER_MS));
  if (isClosingPrice) return { state: "closed", priceAgeMs, fetchAgeMs };
  return { state: fetchAgeMs >= SPOT_RED_AFTER_MS ? "stale" : "late", priceAgeMs, fetchAgeMs };
}

// src/product-pricing.ts
function round2(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
function calculateProductPrice(product, spotMap) {
  const marketPrice = spotMap[product.metalType] ?? 0;
  const spotPerGram = marketPrice / GRAMS_PER_TROY_OUNCE;
  const basePrice = spotPerGram * product.weight;
  const priceSellVatExcl = basePrice * (1 + product.spreadSell);
  const vatRate = effectiveVatRate(product);
  const priceSell = priceSellVatExcl * (1 + vatRate);
  const priceBuy = basePrice * (1 + product.spreadBuy);
  return {
    id: product.id,
    sku: product.sku,
    name: product.name,
    metalType: product.metalType,
    weight: round2(product.weight),
    description: product.description ?? "",
    spreadSell: product.spreadSell,
    spreadBuy: product.spreadBuy,
    vatRate,
    spotPrice: round2(marketPrice),
    marketValue: round2(basePrice),
    // Quoted prices are whole euros, rounded in the dealer's favour: what we charge rounds up, what
    // we pay rounds down - the same rule the Trade tool's computeTransactionPrice applies.
    priceSell: roundSellPrice(priceSell),
    priceSellVatExcl: roundSellPrice(priceSellVatExcl),
    priceBuy: roundBuyPrice(priceBuy),
    stock: product.stock,
    isActive: product.isActive,
    category: product.category ?? null,
    createdAt: product.createdAt,
    updatedAt: product.updatedAt
  };
}
function mergeMetalPrices(base, overrides) {
  const merged = { ...base };
  for (const metal of Object.keys(overrides)) {
    const value = overrides[metal];
    if (value !== void 0) {
      merged[metal] = value;
    }
  }
  return merged;
}

// src/public-catalog.ts
function publicSlug(sku) {
  return sku.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
function publicCategory(category, sku) {
  if (category === "BAR" || category === "COIN") return category;
  return sku.toUpperCase().endsWith("COIN") ? "COIN" : "BAR";
}
var MINT_RULES = [
  [/PAMP/i, "PAMP"],
  [/CombiBar/i, "Valcambi"],
  [/Britannia|Queen['’]s Beasts|Sovereign/i, "The Royal Mint"],
  [/Maple/i, "Royal Canadian Mint"],
  [/Krugerrand/i, "Rand Refinery"],
  [/Philharmonic/i, "Austrian Mint"],
  [/Kangaroo/i, "Perth Mint"],
  [/Eagle/i, "US Mint"],
  [/Tree of Life/i, "Germania Mint"]
];
function publicMint(name) {
  return MINT_RULES.find(([pattern]) => pattern.test(name))?.[1] ?? null;
}
function publicAvailability(stock) {
  return stock > 0 ? "in-stock" : "supplier-order";
}
var PUBLIC_BRANCH_CODES = ["DU", "BL", "CO"];
function publicBranches(levels) {
  if (!levels) return [];
  return PUBLIC_BRANCH_CODES.filter((code) => levels.some((l) => l.code === code && l.qty > 0));
}
function downsampleSeries(values, max = 25) {
  if (values.length < 2) return [];
  const round3 = (n) => Math.round(n * 100) / 100;
  if (values.length <= max) return values.map(round3);
  const out = [];
  for (let i = 0; i < max; i++) out.push(round3(values[Math.round(i * (values.length - 1) / (max - 1))]));
  return out;
}

// src/public-catalog.schema.ts
import { z as z8 } from "zod";
var PublicAvailabilityEnum = z8.enum(["in-stock", "supplier-order", "unavailable"]);
var PublicBranchEnum = z8.enum(["DU", "BL", "CO"]);
var PublicSpotSchema = z8.object({
  metal: MetalTypeEnum,
  eurPerOz: z8.number(),
  /** Day change as a percent: 1.5 is +1.5%. */
  changePct: z8.number(),
  /** Euro per ounce over the last 24 hours, oldest first, at most 25 points; empty when there is too little data. */
  history24h: z8.array(z8.number())
});
var PublicProductSchema = z8.object({
  id: z8.number().int(),
  slug: z8.string(),
  sku: z8.string(),
  name: z8.string(),
  metal: MetalTypeEnum,
  category: z8.enum(["BAR", "COIN"]),
  weightGrams: z8.number(),
  mint: z8.string().nullable(),
  availability: PublicAvailabilityEnum,
  /** Branches holding it, by code only: never a count. Empty when not in stock or not matched to a stock line. */
  branches: z8.array(PublicBranchEnum),
  /** The branches holding it are at or under their low-stock threshold. */
  lowStock: z8.boolean(),
  sellPrice: z8.number().nullable(),
  pricePerGram: z8.number().nullable(),
  /** Staff-written shop text; left out when none is set. */
  shopDescription: z8.string().optional()
});
var publicCatalogSchema = z8.object({
  asOf: z8.iso.datetime(),
  stale: z8.boolean(),
  spot: z8.array(PublicSpotSchema),
  products: z8.array(PublicProductSchema)
});

// src/public-price-history.schema.ts
import { z as z9 } from "zod";
var PublicPriceHistoryQuerySchema = z9.object({ metal: MetalTypeEnum });
var publicPriceHistorySchema = z9.object({
  metal: MetalTypeEnum,
  points: z9.array(z9.object({ date: z9.iso.date(), eurPerOz: z9.number() }))
});

// src/portfolio-builder-math.ts
var PORTFOLIO_SMALL_INVESTOR_LIMIT = 5e3;
var PORTFOLIO_MAX_QTY = 500;
function getNormalProducts(products, budget, priorityProductName) {
  const priority = (priorityProductName || "").trim();
  if (budget <= PORTFOLIO_SMALL_INVESTOR_LIMIT) {
    return products.filter((p) => p.sellPrice <= budget);
  }
  return products.filter((p) => {
    if (p.sellPrice > budget) return false;
    if (p.weight >= GRAMS_PER_TROY_OUNCE) return true;
    if (priority && p.product === priority) return true;
    return false;
  });
}
function findPreferredOneOzProduct(products) {
  const oneOz = products.filter((p) => Math.abs(p.weight - GRAMS_PER_TROY_OUNCE) < 0.75);
  if (!oneOz.length) return null;
  oneOz.sort(
    (a, b) => a.premium !== b.premium ? a.premium - b.premium : a.sellPrice / a.weight - b.sellPrice / b.weight
  );
  return oneOz[0];
}
function portfolioFromQuantities(quantities, allProducts, budget, priorityId) {
  const items = [];
  let totalInvested = 0;
  let totalGrams = 0;
  let totalPremiumWeight = 0;
  let pieces = 0;
  let largestPosition = 0;
  let priorityQuantity = 0;
  let priorityValue = 0;
  for (const p of allProducts) {
    let qty = quantities[p.product] ?? 0;
    if (qty <= 0) continue;
    qty = Math.min(qty, PORTFOLIO_MAX_QTY);
    const value = qty * p.sellPrice;
    const grams = qty * p.weight;
    totalInvested += value;
    totalGrams += grams;
    pieces += qty;
    totalPremiumWeight += p.premium * grams;
    largestPosition = Math.max(largestPosition, value);
    const isPriority = priorityId !== null && p.id === priorityId;
    if (isPriority) {
      priorityQuantity = qty;
      priorityValue = value;
    }
    items.push({
      product: p.product,
      quantity: qty,
      weight: p.weight,
      totalWeight: grams,
      unitPrice: p.sellPrice,
      totalValue: value,
      premium: p.premium,
      type: p.type,
      isPriority
    });
  }
  if (totalInvested <= 0) return null;
  items.sort((a, b) => b.totalValue - a.totalValue);
  const unspent = Math.max(0, budget - totalInvested);
  const averagePerGram = totalGrams > 0 ? totalInvested / totalGrams : 0;
  const averagePremium = totalGrams > 0 ? totalPremiumWeight / totalGrams : 0;
  const largestPositionPercent = totalInvested > 0 ? largestPosition / totalInvested * 100 : 0;
  let positionScore;
  if (pieces >= 4 && pieces <= 15) positionScore = 100;
  else if (pieces < 4) positionScore = pieces * 20;
  else positionScore = Math.max(20, 100 - (pieces - 15) * 2);
  const concentrationScore = Math.max(0, 100 - largestPositionPercent);
  const diversityScore = Math.min(100, items.length * 25);
  const flexibilityScore = Math.round(positionScore * 0.45 + concentrationScore * 0.35 + diversityScore * 0.2);
  return {
    totalInvested: Math.round(totalInvested),
    unspent: Math.round(unspent),
    totalGrams,
    averagePerGram,
    averagePremium,
    pieces,
    largestPositionPercent,
    flexibilityScore,
    priorityQuantity,
    priorityShare: totalInvested > 0 ? priorityValue / totalInvested * 100 : 0,
    items
  };
}
function fallbackPortfolio(products, budget, priorityId) {
  const affordable = products.filter((p2) => p2.sellPrice <= budget);
  if (!affordable.length) return null;
  affordable.sort((a, b) => a.sellPrice / a.weight - b.sellPrice / b.weight);
  const p = affordable[0];
  const qty = Math.floor(budget / p.sellPrice);
  if (qty <= 0) return null;
  return portfolioFromQuantities({ [p.product]: qty }, products, budget, priorityId);
}
function buildMaximumValue(normalProducts, allAffordable, budget, priorityId) {
  let products = normalProducts.slice();
  if (!products.length) products = allAffordable.slice();
  products.sort((a, b) => b.weight !== a.weight ? b.weight - a.weight : a.sellPrice - b.sellPrice);
  const quantities = {};
  let remaining = budget;
  while (remaining > 0) {
    let chosen = null;
    for (const p of products) {
      if (p.sellPrice <= remaining) {
        chosen = p;
        break;
      }
    }
    if (!chosen) break;
    const newQty = (quantities[chosen.product] ?? 0) + 1;
    quantities[chosen.product] = newQty;
    remaining -= chosen.sellPrice;
    if (newQty >= PORTFOLIO_MAX_QTY) {
      const chosenProduct = chosen.product;
      products = products.filter((p) => p.product !== chosenProduct);
    }
  }
  const priority = priorityId !== null ? allAffordable.find((p) => p.id === priorityId) ?? null : null;
  if (priority && priority.sellPrice <= remaining) {
    const currentQty = quantities[priority.product] ?? 0;
    if (currentQty < PORTFOLIO_MAX_QTY) {
      quantities[priority.product] = currentQty + 1;
      remaining -= priority.sellPrice;
    }
  }
  return portfolioFromQuantities(quantities, allAffordable, budget, priorityId);
}
function buildMaximumFlexibility(normalProducts, allAffordable, budget, priorityId, priorityStrength, priorityProduct) {
  let oneOz = findPreferredOneOzProduct(normalProducts);
  if (!oneOz) {
    const oneOzProducts = allAffordable.filter((p) => Math.abs(p.weight - GRAMS_PER_TROY_OUNCE) < 0.75);
    oneOzProducts.sort(
      (a, b) => a.premium !== b.premium ? a.premium - b.premium : a.sellPrice / a.weight - b.sellPrice / b.weight
    );
    if (oneOzProducts.length) oneOz = oneOzProducts[0] ?? null;
  }
  let primaryProduct = oneOz;
  if (priorityProduct && priorityProduct.sellPrice <= budget) {
    if (priorityStrength === "high" || priorityStrength === "medium") primaryProduct = priorityProduct;
  }
  if (!primaryProduct && priorityProduct) primaryProduct = priorityProduct;
  const quantities = {};
  if (priorityProduct && priorityStrength === "high") {
    let priorityQty = Math.floor(budget * 0.75 / priorityProduct.sellPrice);
    if (priorityQty < 1 && priorityProduct.sellPrice <= budget) priorityQty = 1;
    priorityQty = Math.min(priorityQty, PORTFOLIO_MAX_QTY);
    if (priorityQty > 0) quantities[priorityProduct.product] = priorityQty;
  } else if (priorityProduct && priorityStrength === "medium") {
    let mediumQty = Math.floor(budget * 0.5 / priorityProduct.sellPrice);
    if (mediumQty < 1 && priorityProduct.sellPrice <= budget) mediumQty = 1;
    mediumQty = Math.min(mediumQty, PORTFOLIO_MAX_QTY);
    if (mediumQty > 0) quantities[priorityProduct.product] = mediumQty;
  } else if (primaryProduct) {
    let primaryQty = Math.floor(budget / primaryProduct.sellPrice);
    primaryQty = Math.min(primaryQty, PORTFOLIO_MAX_QTY);
    if (primaryQty > 0) quantities[primaryProduct.product] = primaryQty;
  }
  let spent = 0;
  for (const name of Object.keys(quantities)) {
    const product = allAffordable.find((p) => p.product === name);
    if (product) spent += (quantities[name] ?? 0) * product.sellPrice;
  }
  let remaining = budget - spent;
  if (oneOz && (!priorityProduct || oneOz.product !== priorityProduct.product) && oneOz.sellPrice <= remaining) {
    let oneOzQty = Math.floor(remaining / oneOz.sellPrice);
    if (priorityStrength === "high" && priorityProduct) {
      const priorityValue = (quantities[priorityProduct.product] ?? 0) * priorityProduct.sellPrice;
      oneOzQty = Math.min(oneOzQty, Math.floor(priorityValue / oneOz.sellPrice));
    } else if (priorityStrength === "medium" && priorityProduct) {
      const mediumPriorityValue = (quantities[priorityProduct.product] ?? 0) * priorityProduct.sellPrice;
      oneOzQty = Math.min(oneOzQty, Math.floor(mediumPriorityValue / oneOz.sellPrice));
    }
    oneOzQty = Math.min(oneOzQty, PORTFOLIO_MAX_QTY);
    if (oneOzQty > 0) {
      quantities[oneOz.product] = (quantities[oneOz.product] ?? 0) + oneOzQty;
      spent += oneOzQty * oneOz.sellPrice;
      remaining = budget - spent;
    }
  }
  const remainderCandidates = allAffordable.filter((p) => p.sellPrice <= remaining);
  remainderCandidates.sort((a, b) => {
    if (priorityProduct) {
      const aPriority = a.product === priorityProduct.product ? 1 : 0;
      const bPriority = b.product === priorityProduct.product ? 1 : 0;
      if (aPriority !== bPriority) return bPriority - aPriority;
    }
    if (oneOz) {
      const aOz = Math.abs(a.weight - GRAMS_PER_TROY_OUNCE) < 0.75 ? 1 : 0;
      const bOz = Math.abs(b.weight - GRAMS_PER_TROY_OUNCE) < 0.75 ? 1 : 0;
      if (aOz !== bOz) return bOz - aOz;
    }
    return a.sellPrice / a.weight - b.sellPrice / b.weight;
  });
  if (remainderCandidates.length) {
    const remainderProduct = remainderCandidates[0];
    let remainderQty = Math.floor(remaining / remainderProduct.sellPrice);
    if (remainderProduct.weight < GRAMS_PER_TROY_OUNCE && (!priorityProduct || remainderProduct.product !== priorityProduct.product)) {
      remainderQty = Math.min(remainderQty, 5);
    }
    remainderQty = Math.min(remainderQty, PORTFOLIO_MAX_QTY);
    if (remainderQty > 0) {
      quantities[remainderProduct.product] = (quantities[remainderProduct.product] ?? 0) + remainderQty;
    }
  }
  const portfolio = portfolioFromQuantities(quantities, allAffordable, budget, priorityId);
  if (!portfolio) return fallbackPortfolio(allAffordable, budget, priorityId);
  return portfolio;
}
function priorityMultiplier(strength) {
  switch (strength) {
    case "high":
      return 1;
    case "medium":
      return 0.65;
    case "low":
      return 0.3;
    default:
      return 0;
  }
}
function balancedScore(portfolio, budget, priorityStrength) {
  if (!portfolio) return -Infinity;
  const utilisation = portfolio.totalInvested / budget;
  const efficiencyScore = 1 / Math.max(1, portfolio.averagePerGram / 100);
  const utilisationScore = Math.min(1, utilisation);
  let concentration = 1 - portfolio.largestPositionPercent / 100;
  concentration = Math.max(0, Math.min(1, concentration));
  const pieces = portfolio.pieces;
  let pieceScore;
  if (pieces >= 6 && pieces <= 15) pieceScore = 1;
  else if (pieces < 6) pieceScore = pieces / 6;
  else pieceScore = Math.max(0, 1 - (pieces - 15) / 30);
  const goldScore = Math.min(1, portfolio.totalGrams / (budget / 130));
  const priorityScore = portfolio.priorityQuantity > 0 ? 1 : 0;
  let premiumScore;
  if (portfolio.averagePremium <= 6) premiumScore = 1;
  else if (portfolio.averagePremium <= 8) premiumScore = 1 - (portfolio.averagePremium - 6) * 0.2;
  else premiumScore = Math.max(0, 0.6 - (portfolio.averagePremium - 8) * 0.1);
  let score = utilisationScore * 0.18 + efficiencyScore * 0.22 + goldScore * 0.24 + pieceScore * 0.14 + concentration * 0.08 + premiumScore * 0.1 + priorityScore * priorityMultiplier(priorityStrength) * 0.04;
  if (portfolio.averagePremium > 10) {
    score -= (portfolio.averagePremium - 10) / 100;
  }
  return score;
}
function createBalancedCandidate(products, quantities, allAffordable, budget, priorityId) {
  const map = {};
  for (let i = 0; i < products.length; i++) {
    const p = products[i];
    const qty = quantities[i] ?? 0;
    if (!p || qty <= 0) continue;
    map[p.product] = (map[p.product] ?? 0) + qty;
  }
  return portfolioFromQuantities(map, allAffordable, budget, priorityId);
}
function buildBalanced(normalProducts, allAffordable, budget, priorityId, priorityStrength) {
  const candidates = [];
  const oneOz = findPreferredOneOzProduct(normalProducts);
  if (oneOz) {
    const maxOz = Math.min(Math.floor(budget / oneOz.sellPrice), PORTFOLIO_MAX_QTY);
    for (let q = Math.max(0, maxOz - 8); q <= maxOz; q++) {
      candidates.push(createBalancedCandidate([oneOz], [q], allAffordable, budget, priorityId));
    }
  }
  for (const anchor of normalProducts) {
    if (Math.abs(anchor.weight - GRAMS_PER_TROY_OUNCE) < 0.5) continue;
    if (anchor.sellPrice > budget) continue;
    const maxAnchor = Math.min(5, Math.floor(budget / anchor.sellPrice));
    for (let aq = 1; aq <= maxAnchor; aq++) {
      const spentAnchor = aq * anchor.sellPrice;
      const remainder = budget - spentAnchor;
      const ozQty = oneOz ? Math.floor(remainder / oneOz.sellPrice) : 0;
      for (let delta = 0; delta <= 4; delta++) {
        const actualOz = Math.max(0, ozQty - delta);
        candidates.push(createBalancedCandidate([anchor, oneOz], [aq, actualOz], allAffordable, budget, priorityId));
      }
    }
  }
  for (let a = 0; a < normalProducts.length; a++) {
    const p1 = normalProducts[a];
    if (p1.sellPrice > budget) continue;
    for (let b = a + 1; b < normalProducts.length; b++) {
      const p2 = normalProducts[b];
      if (p2.sellPrice > budget) continue;
      const max1 = Math.min(4, Math.floor(budget / p1.sellPrice));
      const max2 = Math.min(12, Math.floor(budget / p2.sellPrice));
      for (let q1 = 1; q1 <= max1; q1++) {
        for (let q2 = 1; q2 <= max2; q2++) {
          const total = q1 * p1.sellPrice + q2 * p2.sellPrice;
          if (total <= budget) {
            candidates.push(createBalancedCandidate([p1, p2], [q1, q2], allAffordable, budget, priorityId));
          }
        }
      }
    }
  }
  if (oneOz) {
    const large = normalProducts.filter((p) => p.weight > GRAMS_PER_TROY_OUNCE * 1.5);
    for (const lp of large) {
      if (lp.sellPrice >= budget) continue;
      const maxLarge = Math.min(2, Math.floor(budget / lp.sellPrice));
      for (let lq = 1; lq <= maxLarge; lq++) {
        const rem = budget - lq * lp.sellPrice;
        const oq = Math.floor(rem / oneOz.sellPrice);
        for (let od = 0; od <= 3; od++) {
          const finalOq = Math.max(0, oq - od);
          candidates.push(createBalancedCandidate([lp, oneOz], [lq, finalOq], allAffordable, budget, priorityId));
        }
      }
    }
  }
  const validCandidates = candidates.filter(
    (c) => !!c && c.totalInvested > 0
  );
  if (!validCandidates.length) {
    return fallbackPortfolio(allAffordable, budget, priorityId);
  }
  validCandidates.sort(
    (a, b) => balancedScore(b, budget, priorityStrength) - balancedScore(a, budget, priorityStrength)
  );
  return validCandidates[0];
}
function buildPortfolioStrategies(allProducts, budget, productType, priorityProductName, priorityStrength) {
  if (!isFinite(budget) || budget <= 0) {
    throw new Error("Please enter a valid investment budget.");
  }
  const products = allProducts.filter((p) => {
    if (!(Number.isFinite(p.sellPrice) && p.sellPrice > 0)) return false;
    if (productType === "bar") return p.type === "bar";
    if (productType === "coin") return p.type === "coin";
    return true;
  });
  if (!products.length) {
    throw new Error("No products matching the selected product type were found.");
  }
  const priorityProductObject = priorityProductName ? products.find((p) => p.product === priorityProductName) ?? null : null;
  const priorityId = priorityProductObject ? priorityProductObject.id : null;
  const normalProducts = getNormalProducts(products, budget, priorityProductName);
  const allAffordable = products.filter((p) => p.sellPrice <= budget);
  if (!allAffordable.length) {
    throw new Error("No product can be purchased within the selected budget.");
  }
  const maximum = buildMaximumValue(normalProducts, allAffordable, budget, priorityId);
  const balanced = buildBalanced(normalProducts, allAffordable, budget, priorityId, priorityStrength);
  const flexible = buildMaximumFlexibility(
    normalProducts,
    allAffordable,
    budget,
    priorityId,
    priorityStrength,
    priorityProductObject
  );
  const fallback = () => fallbackPortfolio(allAffordable, budget, priorityId);
  const strategies = [
    {
      id: "maximum",
      name: "Maximum Value",
      badge: "MAXIMUM VALUE",
      description: "Starts with the largest affordable investment products and works down through the remaining budget, prioritising gold acquired and acquisition efficiency.",
      result: maximum
    },
    {
      id: "balanced",
      name: "Balanced",
      badge: "RECOMMENDED",
      description: "Looks for a sensible combination of larger bars and 1oz bars, balancing gold acquired, concentration and resale flexibility.",
      result: balanced
    },
    {
      id: "flexible",
      name: "Maximum Flexibility",
      badge: "MAXIMUM FLEXIBILITY",
      description: "Favours independently sellable 1oz positions and uses the remaining budget efficiently without turning a large investment into a collection of small-investor products.",
      result: flexible
    }
  ];
  return strategies.map(({ id: id4, name, badge, description, result }) => ({
    strategy: { id: id4, name, badge, description },
    result: result ?? fallback() ?? {
      totalInvested: 0,
      unspent: budget,
      totalGrams: 0,
      averagePerGram: 0,
      averagePremium: 0,
      pieces: 0,
      largestPositionPercent: 0,
      flexibilityScore: 0,
      priorityQuantity: 0,
      priorityShare: 0,
      items: []
    }
  }));
}

// src/session.schema.ts
import { z as z11 } from "zod";

// src/branch.schema.ts
import { z as z10 } from "zod";
var CurrencyEnum = z10.enum(["EUR", "USD", "GBP"]);
var BranchRegionEnum = z10.enum(["IE", "UK", "ES"]);
var SessionBranchSchema = z10.object({
  id: z10.number(),
  name: z10.string(),
  region: BranchRegionEnum
});
var BranchSchema = z10.object({
  id: z10.number(),
  name: z10.string(),
  region: BranchRegionEnum,
  address: z10.string().nullable(),
  phone: z10.string().nullable(),
  openingHours: z10.string().nullable(),
  email: z10.string().nullable(),
  whatsapp: z10.string().nullable(),
  currency: CurrencyEnum,
  createdAt: z10.iso.datetime()
});
var CreateBranchRequestSchema = z10.object({
  name: z10.string().max(200).min(1, "Name is required"),
  address: z10.string().max(500).optional(),
  phone: z10.string().trim().max(40).optional(),
  openingHours: z10.string().trim().max(500).optional(),
  email: z10.string().trim().max(120).optional(),
  whatsapp: z10.string().trim().max(40).optional(),
  region: BranchRegionEnum.default("IE"),
  currency: CurrencyEnum.default("EUR")
});
var clearableText = (max) => z10.string().trim().max(max).nullable().transform((v) => v === "" ? null : v);
var UpdateBranchRequestSchema = z10.object({
  name: z10.string().max(200).trim().min(1, "Name is required").optional(),
  address: clearableText(500).optional(),
  phone: clearableText(40).optional(),
  openingHours: clearableText(500).optional(),
  email: clearableText(120).optional(),
  whatsapp: clearableText(40).optional(),
  region: BranchRegionEnum.optional()
});

// src/session.schema.ts
var SessionUserRoleEnum = z11.enum(["ADMIN", "MANAGER", "SALES", "ACCOUNTING", "AUDITOR"]);
var UI_SETTINGS_MAX_BYTES = 16e3;
var ColorModeEnum = z11.enum(["dark", "light"]);
var UiSettingsSchema = z11.object({
  mode: ColorModeEnum,
  look: z11.record(z11.string().max(64), z11.unknown()).nullable()
}).refine((v) => JSON.stringify(v).length <= UI_SETTINGS_MAX_BYTES, {
  message: "Those display settings are too large to save."
});
var SessionUserSchema = z11.object({
  id: z11.string(),
  email: z11.string(),
  firstName: z11.string(),
  lastName: z11.string(),
  role: SessionUserRoleEnum,
  admin: z11.boolean(),
  // Defaults to null so a web build deployed before the API still parses the old response shape.
  branch: SessionBranchSchema.nullable().default(null),
  /** Null until the person first changes their look; the app then uses its defaults (dark). */
  uiSettings: UiSettingsSchema.nullable().default(null),
  /** True for a real admin, even while they view the app as someone else (so the switcher stays available). */
  canViewAs: z11.boolean().default(false),
  /** The "view as" choice in force for this request, or null when seeing the app as themselves. */
  viewAs: z11.string().nullable().default(null)
});
var LoginRequestSchema = z11.object({
  email: z11.string().max(254).email(),
  password: z11.string().max(128).min(1)
});
var INVITE_PASSWORD_MIN = 8;
var INVITE_PASSWORD_MAX = 72;
var AcceptInviteRequestSchema = z11.object({
  accessToken: z11.string().min(1).max(4096),
  password: z11.string().min(INVITE_PASSWORD_MIN, `Use at least ${INVITE_PASSWORD_MIN} characters`).max(INVITE_PASSWORD_MAX, `Use at most ${INVITE_PASSWORD_MAX} characters`)
});
var LoginResponseSchema = z11.object({
  accessToken: z11.string(),
  refreshToken: z11.string().nullable().default(null),
  user: SessionUserSchema
});
var RefreshRequestSchema = z11.object({
  refreshToken: z11.string().max(4096).min(1)
});
var CreateUserRequestSchema = z11.object({
  email: z11.string().max(254).email(),
  password: z11.string().max(128).min(10, "Password must be at least 10 characters"),
  firstName: z11.string().max(200).min(1, "First name is required"),
  lastName: z11.string().max(200).min(1, "Last name is required"),
  role: SessionUserRoleEnum,
  admin: z11.boolean().default(false),
  branchId: z11.number().int().positive().nullable().default(null)
});
var SetUserBranchRequestSchema = z11.object({
  branchId: z11.number().int().positive().nullable()
});

// src/query.schema.ts
import { z as z13 } from "zod";

// src/admin.schema.ts
import { z as z12 } from "zod";
var HealthStatusEnum = z12.enum(["up", "degraded", "down"]);
var HealthItemSchema = z12.object({
  key: z12.string(),
  label: z12.string(),
  status: HealthStatusEnum,
  /** One plain-language line: a measurement, or the reason it is not healthy. */
  detail: z12.string()
});
var HourlyStatsSchema = z12.object({
  hour: z12.string(),
  requests: z12.number(),
  clientErrors: z12.number(),
  serverErrors: z12.number(),
  avgLatencyMs: z12.number(),
  logins: z12.number(),
  failedLogins: z12.number()
});
var RouteStatsSchema = z12.object({
  route: z12.string(),
  count: z12.number(),
  errors: z12.number(),
  avgLatencyMs: z12.number()
});
var TableSizeSchema = z12.object({
  name: z12.string(),
  bytes: z12.number(),
  rows: z12.number()
});
var AdminOverviewSchema = z12.object({
  generatedAt: z12.string(),
  uptimeSeconds: z12.number(),
  nodeVersion: z12.string(),
  environment: z12.string(),
  aiEnabled: z12.boolean(),
  /** The assistant's spend today (Dublin day) against its daily limit, in USD; null when it can't be read. */
  aiSpend: z12.object({ spentUsd: z12.number(), dailyLimitUsd: z12.number() }).nullable(),
  health: z12.array(HealthItemSchema),
  /** False when Redis is down: the traffic history below is then empty rather than wrong. */
  metricsAvailable: z12.boolean(),
  hours: z12.array(HourlyStatsSchema),
  topRoutes: z12.array(RouteStatsSchema),
  databaseBytes: z12.number(),
  tables: z12.array(TableSizeSchema),
  usersByRole: z12.array(z12.object({ role: z12.string(), count: z12.number() })),
  activeUsers: z12.number(),
  errorsByKind: z12.array(z12.object({ kind: z12.string(), count: z12.number() }))
});
var LogLevelEnum = z12.enum(["trace", "debug", "info", "warn", "error", "fatal"]);
var AdminLogEntrySchema = z12.object({
  id: z12.number(),
  /** Epoch milliseconds. */
  time: z12.number(),
  level: LogLevelEnum,
  message: z12.string(),
  context: z12.string().nullable(),
  method: z12.string().nullable(),
  url: z12.string().nullable(),
  status: z12.number().nullable(),
  responseTimeMs: z12.number().nullable(),
  /** Everything else pino recorded on the line, for the expanded view. */
  extra: z12.record(z12.string(), z12.unknown())
});
var AdminLogsResponseSchema = z12.object({
  entries: z12.array(AdminLogEntrySchema),
  capacity: z12.number()
});
var AuditEntrySchema = z12.object({
  at: z12.string(),
  user: z12.string(),
  action: z12.string(),
  detail: z12.string()
});
var AuditLogResponseSchema = z12.object({
  entries: z12.array(AuditEntrySchema),
  persisted: z12.boolean()
});
var ApiEndpointParameterSchema = z12.object({
  name: z12.string(),
  in: z12.enum(["path", "query", "header"]),
  required: z12.boolean(),
  type: z12.string(),
  options: z12.array(z12.string()).optional(),
  description: z12.string().optional()
});
var ApiEndpointSchema = z12.object({
  method: z12.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]),
  path: z12.string(),
  summary: z12.string(),
  description: z12.string().optional(),
  tag: z12.string(),
  requiresAuth: z12.boolean(),
  parameters: z12.array(ApiEndpointParameterSchema),
  /** A starter JSON body built from the request schema; null when the route takes none. */
  bodyExample: z12.unknown().nullable()
});
var ApiCatalogueSchema = z12.object({
  endpoints: z12.array(ApiEndpointSchema)
});
var DbColumnSchema = z12.object({
  name: z12.string(),
  type: z12.string(),
  nullable: z12.boolean(),
  hasDefault: z12.boolean(),
  isPrimaryKey: z12.boolean(),
  /** Generated by the database, or never shown at all - cannot be set from the browser. */
  readOnly: z12.boolean(),
  /** The allowed values when the column is a Postgres enum. */
  enumValues: z12.array(z12.string()).optional()
});
var DbTableSummarySchema = z12.object({
  name: z12.string(),
  rows: z12.number(),
  bytes: z12.number(),
  writable: z12.boolean()
});
var DbTablesResponseSchema = z12.object({
  tables: z12.array(DbTableSummarySchema)
});
var DbRowsResponseSchema = z12.object({
  table: z12.string(),
  writable: z12.boolean(),
  columns: z12.array(DbColumnSchema),
  rows: z12.array(z12.record(z12.string(), z12.unknown())),
  total: z12.number(),
  page: z12.number(),
  pageSize: z12.number()
});
var DbValueSchema = z12.union([z12.string().max(2e5), z12.number(), z12.boolean(), z12.null(), z12.record(z12.string().max(128), z12.unknown()), z12.array(z12.unknown())]);
var DbInsertRequestSchema = z12.object({
  values: z12.record(z12.string().max(128), DbValueSchema)
});
var DbRowKeySchema = z12.record(z12.string().max(128), z12.union([z12.string().max(128), z12.number()]));
var DbUpdateRequestSchema = z12.object({
  /** The row's primary-key column(s) and current value(s). */
  key: DbRowKeySchema,
  values: z12.record(z12.string().max(128), DbValueSchema)
});
var DbDeleteQuerySchema = z12.object({
  key: z12.string().max(2048).transform((text4, ctx) => {
    try {
      return JSON.parse(text4);
    } catch {
      ctx.addIssue({ code: "custom", message: 'key must be JSON, e.g. {"id":7}' });
      return z12.NEVER;
    }
  }).pipe(DbRowKeySchema)
});
var DbRowResponseSchema = z12.object({
  row: z12.record(z12.string(), z12.unknown())
});

// src/query.schema.ts
var boundedInt = (defaultValue, max) => z13.coerce.number().int().min(1).max(max).default(defaultValue);
var limitQuery = (defaultValue, max) => z13.object({ limit: boundedInt(defaultValue, max) });
var AdminLogsQuerySchema = z13.object({
  limit: boundedInt(200, 1e3),
  level: LogLevelEnum.default("info"),
  q: z13.string().max(200).optional()
});
var AuditQuerySchema = limitQuery(100, 500);
var ErrorLogQuerySchema = limitQuery(100, 500);
var FetchLogQuerySchema = limitQuery(20, 100);
var DbRowsQuerySchema = z13.object({
  page: boundedInt(1, 1e6),
  pageSize: boundedInt(50, 200),
  sort: z13.string().max(64).optional(),
  dir: z13.enum(["asc", "desc"]).default("desc"),
  q: z13.string().max(200).optional()
});
var BackfillHistoryQuerySchema = z13.object({
  years: boundedInt(5, 10)
});

// src/branch-access.ts
var BY_REGION = {
  IE: { pricingWorkbook: true, assistant: true, sidebar: true, knowledge: "everything" },
  UK: { pricingWorkbook: false, assistant: false, sidebar: false, knowledge: "shared" },
  // Spain works like Ireland for pricing; narrow it here if Barcelona's pricing or VAT rules need to differ. No assistant
  // until Spanish procedures are approved: it would otherwise answer Spanish staff from Irish SOPs (decision D-25).
  ES: { pricingWorkbook: true, assistant: false, sidebar: true, knowledge: "everything" }
};
function capabilitiesFor(subject) {
  if (subject.admin) return BY_REGION.IE;
  return BY_REGION[subject.branchRegion ?? "IE"];
}
function canSeeKbVisibility(capabilities, visibility) {
  return capabilities.knowledge === "everything" || visibility === "all";
}
function homePathFor(capabilities) {
  return capabilities.pricingWorkbook ? "/dashboard" : "/knowledge";
}
var SOP_SCOPE_BY_REGION = {
  IE: { region: "IE", jurisdictions: ["IE", "all"], visibilities: ["all", "ie_only"] }
};
function sopScopeFor(subject, table = SOP_SCOPE_BY_REGION) {
  const region = subject.admin ? "IE" : subject.branchRegion ?? "IE";
  return table[region] ?? { region, jurisdictions: [], visibilities: [] };
}

// src/assistant-access.ts
var ASSISTANT_DRAFT_MODES = ["email", "whatsapp"];
var NONE = { ask: false, draft: false, modes: [] };
function assistantAccess(capabilities, holds) {
  if (!capabilities.assistant || !holds("assistant.use")) return NONE;
  const draft = holds("assistant.draft");
  return { ask: true, draft, modes: draft ? ["procedures", ...ASSISTANT_DRAFT_MODES] : ["procedures"] };
}
function isDraftMode(mode) {
  return ASSISTANT_DRAFT_MODES.includes(mode);
}
function canUseAssistantMode(access, mode) {
  return access.modes.includes(mode);
}

// src/market-mode.schema.ts
import { z as z14 } from "zod";
var MarketModeStateSchema = z14.object({
  weekend: z14.boolean(),
  volatile: z14.boolean(),
  shortage: z14.boolean(),
  /** Who last changed it (display name); null if it has never been changed. */
  updatedBy: z14.string().nullable(),
  updatedAt: z14.iso.datetime().nullable()
});
var UpdateMarketModeRequestSchema = z14.object({
  weekend: z14.boolean(),
  volatile: z14.boolean(),
  shortage: z14.boolean()
});

// src/fetch-attempt.schema.ts
import { z as z15 } from "zod";
var FetchTriggerEnum = z15.enum(["CRON", "REFRESH", "RETRY", "LAUNCH_FALLBACK"]);
var FetchAttemptSchema = z15.object({
  id: z15.string(),
  attemptedAt: z15.iso.datetime(),
  durationMs: z15.number(),
  success: z15.boolean(),
  errorMessage: z15.string().nullable(),
  metalsResolved: z15.array(MetalTypeEnum),
  triggeredBy: FetchTriggerEnum
});
var FetchMetricsSchema = z15.object({
  /** Fraction (0-1) of external API calls in the last 24h that succeeded. 1 when there were none to judge. */
  successRate24h: z15.number(),
  totalAttempts24h: z15.number(),
  failureCount24h: z15.number(),
  avgLatencyMs: z15.number(),
  /** Fraction (0-1) of the launch-page-load cascade's cache reads that hit - in-memory since process start, not a 24h window. */
  cacheHitRatio: z15.number()
});

// src/error-log.schema.ts
import { z as z16 } from "zod";
var ErrorLogSourceEnum = z16.enum(["server", "client"]);
var ErrorLogSeverityEnum = z16.enum(["error", "warning"]);
var ErrorLogKindEnum = z16.enum(["database", "http", "network", "external-api", "response", "crash"]);
var ErrorLogEntrySchema = z16.object({
  id: z16.string(),
  /** Short code shown to staff in the error toast ("ref E-7F3K2"), to find the matching entry. */
  reference: z16.string(),
  at: z16.string(),
  source: ErrorLogSourceEnum,
  severity: ErrorLogSeverityEnum,
  kind: ErrorLogKindEnum,
  message: z16.string(),
  detail: z16.string().nullable().optional(),
  statusCode: z16.number().nullable().optional(),
  method: z16.string().nullable().optional(),
  path: z16.string().nullable().optional(),
  /** Vendor/driver error code, e.g. Prisma's "P1001". */
  code: z16.string().nullable().optional(),
  stack: z16.string().nullable().optional(),
  user: z16.string().nullable().optional(),
  userAgent: z16.string().nullable().optional()
});
var ClientErrorReportSchema = z16.object({
  reference: z16.string().max(20),
  occurredAt: z16.string().max(40),
  severity: ErrorLogSeverityEnum,
  kind: ErrorLogKindEnum,
  message: z16.string().max(500),
  detail: z16.string().max(4e3).optional(),
  statusCode: z16.number().int().optional(),
  method: z16.string().max(10).optional(),
  path: z16.string().max(500).optional(),
  stack: z16.string().max(4e3).optional()
});
var ClientErrorReportBatchSchema = z16.object({
  reports: z16.array(ClientErrorReportSchema).max(50)
});
function createErrorReference() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 5; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return `E-${out}`;
}

// src/kb.schema.ts
import { z as z17 } from "zod";
var KB_CATEGORIES = [
  "sales",
  "trading",
  "operations",
  "compliance",
  "storage",
  "systems",
  "directory",
  "meta"
];
var KbCategoryEnum = z17.enum(KB_CATEGORIES);
var KbJurisdictionEnum = z17.enum(["all", "IE", "UK", "ES"]);
var KbStatusEnum = z17.enum(["draft", "approved", "retired"]);
var KbVisibilityEnum = z17.enum(["all", "ie_only"]);
var SetKbVisibilityRequestSchema = z17.object({ visibility: KbVisibilityEnum });
var KbSlugSchema = z17.string().max(128).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "slug must be lowercase, hyphenated");
var isoDay = z17.iso.date();
var KbFrontmatterSchema = z17.object({
  slug: KbSlugSchema,
  title: z17.string().trim().min(1),
  category: KbCategoryEnum,
  jurisdiction: KbJurisdictionEnum,
  owner: z17.string().trim().min(1),
  status: KbStatusEnum,
  version: z17.coerce.number().int().positive(),
  updatedAt: isoDay
});
var KbDocumentSchema = z17.object({
  slug: KbSlugSchema,
  title: z17.string(),
  category: KbCategoryEnum,
  jurisdiction: KbJurisdictionEnum,
  owner: z17.string(),
  status: KbStatusEnum,
  visibility: KbVisibilityEnum.default("ie_only"),
  version: z17.number().int(),
  contentUpdatedOn: isoDay,
  markdown: z17.string(),
  /** When the row last changed. Send it back as `expectedUpdatedAt` when editing so a concurrent edit is refused, not overwritten. */
  updatedAt: z17.iso.datetime()
});
var KbDocumentListResponseSchema = z17.object({
  documents: z17.array(KbDocumentSchema)
});
var UpdateKbDocumentRequestSchema = z17.object({
  title: z17.string().trim().min(1).max(200),
  owner: z17.string().trim().min(1).max(100),
  markdown: z17.string().trim().min(1).max(1e5),
  /** The document's `updatedAt` when the editor was opened; the API answers 409 if it has changed since. */
  expectedUpdatedAt: z17.iso.datetime().optional()
});
var SetKbStatusRequestSchema = z17.object({ status: KbStatusEnum });
var KB_CATEGORY_INFO = {
  sales: { label: "Sales", description: "Inquiries, quotes, pricing and customer conversations" },
  trading: { label: "Trading", description: "Payment, price lock, hedging and cancellations" },
  operations: { label: "Operations", description: "Stock, fulfilment, collection, buyback and delivery" },
  compliance: { label: "Compliance", description: "KYC, AML and ID checks" },
  storage: { label: "Storage", description: "Bonded silver" },
  systems: { label: "Systems", description: "Which system is used for what" },
  directory: { label: "Directory", description: "Branches and contacts" },
  meta: { label: "About", description: "How SOPs are written" }
};

// src/kb-markdown.ts
var CODE_SEGMENT = /(```[\s\S]*?```|`[^`\n]*`)/g;
function mapOutsideCode(markdown, fn) {
  return markdown.split(CODE_SEGMENT).map((part, index) => index % 2 === 1 ? part : fn(part)).join("");
}
function textOutsideCode(markdown) {
  return markdown.split(CODE_SEGMENT).filter((_, index) => index % 2 === 0).join("\n");
}
function splitFrontmatter(raw) {
  const text4 = raw.replace(/^﻿/, "").replace(/\r\n/g, "\n");
  const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text4);
  if (!match) return null;
  const data = {};
  const [, header = "", body = ""] = match;
  for (const line of header.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const colon = trimmed.indexOf(":");
    if (colon < 1) continue;
    const key = trimmed.slice(0, colon).trim();
    const value = trimmed.slice(colon + 1).trim().replace(/^(['"])(.*)\1$/, "$2");
    data[key] = value;
  }
  return { data, body: body.trim() };
}
function headingAnchor(text4) {
  return text4.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
var TODO_PATTERN = /\[TODO:?\s*([^\]]*)\]/gi;
function findTodos(markdown) {
  const found = [];
  for (const match of textOutsideCode(markdown).matchAll(TODO_PATTERN)) {
    found.push((match[1] ?? "").trim());
  }
  return found;
}
function plainHeading(text4) {
  return text4.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*_`]/g, "").trim();
}
function splitSections(body) {
  const lines = body.split("\n");
  const raw = [{ heading: "", lines: [] }];
  let inFence = false;
  for (const line of lines) {
    if (/^\s*```/.test(line)) inFence = !inFence;
    const heading = !inFence ? /^#{1,2}\s+(.+?)\s*#*\s*$/.exec(line) : null;
    if (heading) {
      raw.push({ heading: plainHeading(heading[1] ?? ""), lines: [] });
    } else {
      raw[raw.length - 1]?.lines.push(line);
    }
  }
  const used = /* @__PURE__ */ new Map();
  return raw.filter((section, index) => index > 0 || section.lines.join("").trim() !== "").map((section) => {
    const markdown = section.lines.join("\n").trim();
    const base = headingAnchor(section.heading);
    let anchor = base;
    if (base) {
      const seen = used.get(base) ?? 0;
      used.set(base, seen + 1);
      if (seen > 0) anchor = `${base}-${seen + 1}`;
    }
    const todos = findTodos(markdown);
    return {
      anchor,
      heading: section.heading,
      markdown,
      hasTodo: todos.length > 0,
      todos,
      isProposed: /proposed controls/i.test(section.heading)
    };
  });
}
var LINK_PATTERN = /\[\[([a-z0-9]+(?:-[a-z0-9]+)*)(?:#([a-z0-9-]+))?\]\]/g;
function findLinks(markdown) {
  return [...textOutsideCode(markdown).matchAll(LINK_PATTERN)].map((m) => ({ slug: m[1] ?? "", anchor: m[2] ?? null }));
}
function kbArticlePath(slug2, anchor) {
  return `/knowledge/articles/${slug2}${anchor ? `#${anchor}` : ""}`;
}
var KB_UNRESOLVED_HREF_PREFIX = "#unresolved-sop:";
function rewriteKbLinks(markdown, resolve) {
  return mapOutsideCode(
    markdown,
    (text4) => text4.replace(LINK_PATTERN, (_raw, slug2, anchor) => {
      const ref = { slug: slug2, anchor: anchor ?? null };
      const resolved = resolve(ref);
      return resolved ? `[${resolved.label}](${resolved.href}${resolved.title ? ` "${resolved.title.replace(/"/g, "'")}"` : ""})` : `[${slug2}](${KB_UNRESOLVED_HREF_PREFIX}${slug2})`;
    })
  );
}
function parseKbDocument(raw) {
  const file = splitFrontmatter(raw);
  if (!file) return { ok: false, errors: ["Missing frontmatter: the file must start with a --- block."] };
  const frontmatter = KbFrontmatterSchema.safeParse(file.data);
  if (!frontmatter.success) {
    return {
      ok: false,
      errors: frontmatter.error.issues.map((issue) => `${issue.path.join(".") || "frontmatter"}: ${issue.message}`)
    };
  }
  return {
    ok: true,
    doc: {
      frontmatter: frontmatter.data,
      body: file.body,
      sections: splitSections(file.body),
      links: findLinks(file.body)
    }
  };
}
function findBrokenLinks(docs) {
  const bySlug = new Map(docs.map((doc) => [doc.slug, doc]));
  const broken = [];
  for (const doc of docs) {
    for (const link of doc.links) {
      const target = bySlug.get(link.slug);
      if (!target) {
        broken.push({ from: doc.slug, slug: link.slug, anchor: link.anchor, reason: "missing-document" });
      } else if (link.anchor && !target.sections.some((section) => section.anchor === link.anchor)) {
        broken.push({ from: doc.slug, slug: link.slug, anchor: link.anchor, reason: "missing-section" });
      }
    }
  }
  return broken;
}

// src/kb-search.ts
function toPlainText(markdown) {
  return mapOutsideCode(
    markdown,
    (text4) => text4.replace(/\[\[([a-z0-9-]+)(?:#([a-z0-9-]+))?\]\]/g, (_m, slug2, anchor) => anchor ? anchor.replace(/-/g, " ") : slug2.replace(/-/g, " ")).replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/^\s*(?:[-*+]|\d+\.)\s+/gm, "").replace(/^\s*\|?\s*[-:| ]+\|[-:| ]*$/gm, "").replace(/\|/g, " ").replace(/[*_~]/g, "").replace(/^#{1,6}\s+/gm, "")
  ).replace(/`/g, "").replace(/\s+/g, " ").trim();
}
function indexKbDocument(doc) {
  const body = doc.markdown.replace(/^---\n[\s\S]*?\n---\n?/, "");
  return {
    slug: doc.slug,
    title: doc.title,
    category: doc.category,
    sections: splitSections(body).map((section) => ({
      anchor: section.anchor,
      heading: section.heading,
      text: toPlainText(section.markdown),
      hasTodo: section.hasTodo
    }))
  };
}
function tokenize(query) {
  return query.toLowerCase().split(/\s+/).map((token) => token.replace(/[^\p{L}\p{N}-]/gu, "")).filter((token) => token.length > 0);
}
function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
var SNIPPET_RADIUS = 70;
function buildSnippet(text4, tokens) {
  if (!text4) return [];
  const lower2 = text4.toLowerCase();
  const first = tokens.map((token) => lower2.indexOf(token)).filter((index) => index >= 0).sort((a, b) => a - b)[0];
  const start = first === void 0 ? 0 : Math.max(0, first - SNIPPET_RADIUS / 2);
  const end = Math.min(text4.length, start + SNIPPET_RADIUS * 2);
  const window = `${start > 0 ? "\u2026" : ""}${text4.slice(start, end).trim()}${end < text4.length ? "\u2026" : ""}`;
  if (tokens.length === 0) return [{ text: window, hit: false }];
  const pattern = new RegExp(`(${tokens.map(escapeRegExp).join("|")})`, "gi");
  return window.split(pattern).filter((part) => part !== "").map((part) => ({ text: part, hit: tokens.includes(part.toLowerCase()) }));
}
function searchKb(docs, query, limit = 20) {
  const tokens = tokenize(query);
  if (tokens.length === 0) return [];
  const hits = [];
  let order = 0;
  for (const doc of docs) {
    const title = doc.title.toLowerCase();
    const titleHasAll = tokens.every((token) => title.includes(token));
    for (const section of doc.sections) {
      order += 1;
      const heading = section.heading.toLowerCase();
      const text4 = section.text.toLowerCase();
      const haystack = `${title} ${heading} ${text4}`;
      if (!tokens.every((token) => haystack.includes(token))) continue;
      let score = 0;
      for (const token of tokens) {
        if (title.includes(token)) score += 10;
        if (heading.includes(token)) score += 6;
        const occurrences = text4.split(token).length - 1;
        score += Math.min(occurrences, 3);
      }
      hits.push({
        slug: doc.slug,
        title: doc.title,
        category: doc.category,
        sectionAnchor: section.anchor || null,
        sectionHeading: section.heading || null,
        hasTodo: section.hasTodo,
        score,
        snippet: buildSnippet(section.text, tokens),
        order
      });
    }
    if (titleHasAll && !hits.some((hit) => hit.slug === doc.slug)) {
      order += 1;
      hits.push({
        slug: doc.slug,
        title: doc.title,
        category: doc.category,
        sectionAnchor: null,
        sectionHeading: null,
        hasTodo: false,
        score: 10 * tokens.length,
        snippet: [],
        order
      });
    }
  }
  return hits.sort((a, b) => b.score - a.score || a.order - b.order).slice(0, limit).map(({ order: _order, ...hit }) => hit);
}

// src/kb-guide.ts
var KB_BC_HUB_PATH = "/knowledge/business-central";
var KB_GUIDE = {
  start: {
    title: "Who is paying whom?",
    hint: "Pick the side of the trade. Each step shows what to do at the desk and what to click in BC."
  },
  businessCentral: {
    title: "Business Central",
    hint: "The exact clicks for every job. Lost on a BC screen? Find it by name.",
    start: { label: "New to BC? Start here", target: { slug: "bc-quick-start" } },
    hub: { label: "Both flows on one page", target: { href: KB_BC_HUB_PATH } },
    stuck: { label: "Stuck? When to stop", target: { slug: "bc-troubleshooting-and-escalation" } }
  },
  branches: [
    {
      id: "price",
      title: "Price",
      tag: "Customer buys from us",
      blurb: "They pay us. Quote, take payment, lock the price, hand over.",
      icon: "receipt",
      phases: [
        {
          title: "Quote",
          desk: [
            {
              title: "Quote the customer",
              hint: "Identify them, price it, check stock, send it",
              target: { slug: "customer-inquiry-to-quote", anchor: "steps" }
            },
            { title: "Work out the Price", hint: "Spot, premium and VAT", target: { slug: "pricing", anchor: "sell-price" } }
          ],
          bc: [
            {
              title: "New customer",
              hint: "Only if they are not in BC yet",
              target: { slug: "bc-new-customer", anchor: "steps" },
              optional: true
            },
            {
              title: "Sales Quote",
              hint: "Create it and send it with the payment reference",
              target: { slug: "bc-sales-quote", anchor: "create-the-quote" }
            }
          ]
        },
        {
          title: "Wait for money",
          gate: {
            title: "STOP - has the money landed?",
            hint: "Nothing moves until the funds are confirmed. A screenshot or the customer\u2019s word is not proof.",
            target: { slug: "payment-lock-and-hedge", anchor: "confirming-funds" }
          },
          desk: [
            {
              title: "Take payment",
              hint: "Bank transfer, card or cash, and the fees",
              target: { slug: "payment-lock-and-hedge", anchor: "accepted-payment-methods" }
            }
          ],
          bc: [
            {
              title: "Nothing to do in BC yet",
              hint: "Do not convert the quote",
              target: { slug: "bc-sales-quote", anchor: "stop-here" },
              kind: "external"
            }
          ]
        },
        {
          title: "Lock it in",
          desk: [
            {
              title: "Lock the price and hedge",
              hint: "At current spot. A manager places the hedge",
              target: { slug: "payment-lock-and-hedge", anchor: "steps" }
            },
            {
              title: "Price moved?",
              hint: "Reprice, call the customer, record their choice",
              target: { slug: "customer-inquiry-to-quote", anchor: "price-changed-before-funds-landed" },
              kind: "soft"
            }
          ],
          bc: [
            {
              title: "Sales Order",
              hint: "Make Order from the quote",
              target: { slug: "bc-sales-order-and-prepayment", anchor: "convert-the-quote-to-a-sales-order" }
            },
            {
              title: "Prepayment Invoice",
              hint: "Enter the prepayment, post it, check it posted",
              target: { slug: "bc-sales-order-and-prepayment", anchor: "post-the-prepayment-invoice" }
            },
            { title: "Record the payment", hint: "Cash Receipt Journal. Amount is negative", target: { slug: "bc-record-customer-payment" } },
            {
              title: "Release and confirm",
              hint: "Fills the Hedging table, then email the customer",
              target: { slug: "bc-release-and-confirm", anchor: "steps" }
            }
          ]
        },
        {
          title: "Hand over",
          desk: [
            {
              title: "Check ID and hand it over",
              hint: "Signature, mark as collected",
              target: { slug: "customer-collection", anchor: "steps" }
            }
          ],
          bc: [
            {
              title: "Collect or ship",
              hint: "Serials, then Post \u2192 Ship and Invoice",
              target: { slug: "bc-collection-and-shipment", anchor: "final-posting" }
            }
          ]
        }
      ],
      alsoSee: [
        { label: "Bonded silver (VAT-free)", target: { slug: "bonded-silver-storage" } },
        { label: "Cash of \u20AC10,000 or more", target: { slug: "cash-transactions-ie" } }
      ]
    },
    {
      id: "buyback",
      title: "Buyback",
      tag: "Customer sells to us",
      blurb: "We pay them. Test the item, agree a price, record it, pay by bank transfer.",
      icon: "hand-coins",
      phases: [
        {
          title: "Identify",
          desk: [
            {
              title: "Identify the customer",
              hint: "Check photo ID and run the AML checks",
              target: { slug: "customer-buyback", anchor: "steps" }
            }
          ],
          bc: [
            {
              title: "New vendor",
              hint: "A customer selling to us is a vendor in BC",
              target: { slug: "bc-new-vendor", anchor: "steps" }
            }
          ]
        },
        {
          title: "Test and price",
          desk: [
            {
              title: "Test the item",
              hint: "Tester, weight, dimensions, condition",
              target: { slug: "customer-buyback", anchor: "testing" }
            },
            {
              title: "Work out the Buyback",
              hint: "Spot value less the product discount",
              target: { slug: "pricing", anchor: "buy-price" }
            }
          ],
          bc: [
            {
              title: "Nothing to do in BC yet",
              hint: "Test first, then record",
              target: { slug: "bc-purchase-orders", anchor: "rules" },
              kind: "external"
            }
          ]
        },
        {
          title: "Agree and record",
          desk: [
            {
              title: "Agree it and do the paperwork",
              hint: "Receipt, copies, price, signatures",
              target: { slug: "buyback-paperwork-and-testing", anchor: "at-the-desk" }
            }
          ],
          bc: [
            {
              title: "Purchase Order",
              hint: "Vendor, item, quantity, unit cost",
              target: { slug: "bc-purchase-orders", anchor: "steps" }
            },
            {
              title: "Serial numbers",
              hint: "Bars only. One serial per bar",
              target: { slug: "bc-purchase-orders", anchor: "serial-numbers-for-bars" }
            }
          ]
        },
        {
          title: "Pay",
          desk: [
            {
              title: "Pay by bank transfer",
              hint: "Tell them the timing first",
              target: { slug: "customer-buyback", anchor: "paying-the-customer" }
            }
          ],
          bc: [
            {
              title: "Accounts pay the seller",
              hint: "Not a branch step",
              target: { slug: "bc-purchase-orders", anchor: "who-does-what" },
              kind: "external"
            }
          ]
        },
        {
          title: "Into stock",
          desk: [
            {
              title: "Put it into stock",
              hint: "Counted in the monthly stock take",
              target: { slug: "stock-management", anchor: "monthly-stock-take" }
            }
          ],
          bc: [
            {
              title: "Receive and invoice",
              hint: "Goods and serials checked? Home \u2192 Post",
              target: { slug: "bc-purchase-orders", anchor: "steps" }
            }
          ]
        }
      ],
      alsoSee: [
        { label: "Scrap and non-standard items", target: { slug: "pricing", anchor: "scrap-and-non-standard-items" } },
        { label: "Selling bonded silver back", target: { slug: "bonded-silver-storage", anchor: "selling-bonded-silver-back" } }
      ]
    }
  ],
  quickLinks: [
    {
      label: "Checking a customer\u2019s ID",
      hint: "Accepted documents and the rules",
      icon: "id-card",
      target: { slug: "customer-collection", anchor: "identity-check" }
    },
    {
      label: "Who do I escalate to?",
      hint: "Contacts by topic",
      icon: "phone",
      target: { slug: "branch-directory", anchor: "escalation" }
    },
    {
      label: "Which system do I use?",
      hint: "BC, StoneX, Zoho and the rest",
      icon: "blocks",
      target: { slug: "systems-overview", anchor: "system-map" }
    },
    {
      label: "Monthly stock take",
      hint: "Count, compare with BC, report differences",
      icon: "boxes",
      target: { slug: "stock-management", anchor: "monthly-stock-take" }
    },
    {
      label: "Is gold going up?",
      hint: "What to say, and what not to",
      icon: "messages",
      target: { slug: "customer-market-questions" }
    }
  ],
  tools: [
    {
      label: "Pricing Workbook",
      hint: "Live spot and product prices",
      icon: "layout-dashboard",
      target: { href: "/dashboard" }
    },
    {
      label: "Pricing & VAT",
      hint: "Spot, premiums, VAT rules",
      icon: "calculator",
      target: { slug: "pricing" }
    },
    {
      label: "Stock",
      hint: "Monthly count and the customer safe",
      icon: "boxes",
      target: { slug: "stock-management" }
    },
    {
      label: "Bonded silver",
      hint: "VAT-free storage and serial numbers",
      icon: "vault",
      target: { slug: "bonded-silver-storage" }
    },
    {
      label: "Branch directory",
      hint: "Addresses, hours and contacts",
      icon: "book-user",
      target: { slug: "branch-directory" }
    },
    {
      label: "Compliance & ID",
      hint: "KYC and AML checks",
      icon: "shield-check",
      target: { slug: "kyc-aml" }
    }
  ]
};
var KB_BC_HUB = {
  title: "Two jobs, two flows.",
  intro: "Everything you do in Business Central is either a customer buying from us, or us buying in. Learn the shape of each flow first, then tap any step for the exact clicks.",
  flows: [
    {
      id: "price",
      title: "Customer buys from us",
      sub: "Price flow",
      items: [
        {
          kind: "step",
          title: "Sales Quote",
          hint: "Price it and send it with the payment reference",
          screen: "Sales Quotes \u2192 New",
          target: { slug: "bc-sales-quote" }
        },
        {
          kind: "stop",
          title: "STOP: payment confirmed?",
          hint: "Nothing moves until it is",
          target: { slug: "bc-sales-quote", anchor: "stop-here" }
        },
        {
          kind: "step",
          title: "Sales Order",
          hint: "Convert the quote, check the price",
          screen: "Quote \u2192 Make Order",
          target: { slug: "bc-sales-order-and-prepayment", anchor: "convert-the-quote-to-a-sales-order" }
        },
        {
          kind: "step",
          title: "Prepayment Invoice",
          hint: "Enter the prepayment, post it, check it posted",
          screen: "Actions \u2192 Posting \u2192 Prepayment",
          target: { slug: "bc-sales-order-and-prepayment", anchor: "post-the-prepayment-invoice" }
        },
        {
          kind: "step",
          title: "Cash Receipt Journal",
          hint: "Record the money, apply it to the invoice",
          screen: "Cash Receipt Journals",
          target: { slug: "bc-record-customer-payment" }
        },
        {
          kind: "step",
          title: "Release",
          hint: "Fills the Hedging table, then confirm",
          screen: "Home \u2192 Release",
          target: { slug: "bc-release-and-confirm" }
        },
        {
          kind: "step",
          title: "Collect or Ship",
          hint: "Ship and Invoice removes the stock",
          screen: "Orders Awaiting Collection",
          target: { slug: "bc-collection-and-shipment" }
        }
      ],
      foot: { label: "The whole sale in one page", target: { slug: "bc-customer-sales-workflow" } }
    },
    {
      id: "buyback",
      title: "We buy in",
      sub: "Customer Buyback or supplier order",
      items: [
        {
          kind: "step",
          title: "Vendor",
          hint: "Search first. New ones use DOM-VEND",
          screen: "Vendors \u2192 New",
          target: { slug: "bc-new-vendor" }
        },
        {
          kind: "step",
          title: "Purchase Order",
          hint: "Item, quantity, direct unit cost",
          screen: "Purchase Orders \u2192 New",
          target: { slug: "bc-purchase-orders", anchor: "steps" }
        },
        {
          kind: "step",
          title: "Serial numbers",
          hint: "Bars only: one serial per bar",
          screen: "Line \u2192 Item Tracking Lines",
          target: { slug: "bc-purchase-orders", anchor: "serial-numbers-for-bars" }
        },
        {
          kind: "step",
          title: "Check and print",
          hint: "Total vs the agreed deal. PO for signatures",
          screen: "Print/Send",
          target: { slug: "bc-purchase-orders", anchor: "steps" }
        },
        {
          kind: "external",
          title: "Accounts pays the seller",
          hint: "Not a branch step. Just wait for it",
          target: { slug: "bc-purchase-orders", anchor: "who-does-what" }
        },
        {
          kind: "step",
          title: "Receive and Invoice",
          hint: "Puts the stock into inventory",
          screen: "Home \u2192 Post",
          target: { slug: "bc-purchase-orders", anchor: "steps" }
        }
      ],
      foot: { label: "Stuck on a Purchase Order?", target: { slug: "bc-troubleshooting-and-escalation", anchor: "common-problems" } }
    }
  ],
  chain: [
    { label: "Quote", target: { slug: "bc-sales-quote" } },
    { label: "Wait", target: { slug: "bc-sales-quote", anchor: "stop-here" }, tone: "stop" },
    { label: "Order", target: { slug: "bc-sales-order-and-prepayment" } },
    { label: "Prepay Invoice", target: { slug: "bc-sales-order-and-prepayment", anchor: "post-the-prepayment-invoice" } },
    { label: "Journal", target: { slug: "bc-record-customer-payment" } },
    { label: "Release", target: { slug: "bc-release-and-confirm" } },
    { label: "Hand over", target: { slug: "bc-collection-and-shipment" }, tone: "end" }
  ],
  screens: [
    { title: "Customers", hint: "Search before you create", flow: "price", target: { slug: "bc-new-customer", anchor: "steps" } },
    { title: "Sales Quotes", hint: "New quote, lines, Print/Send", flow: "price", target: { slug: "bc-sales-quote", anchor: "create-the-quote" } },
    {
      title: "Sales Orders",
      hint: "Prepayment and Post Prepayment Invoice",
      flow: "price",
      target: { slug: "bc-sales-order-and-prepayment", anchor: "post-the-prepayment-invoice" }
    },
    {
      title: "Cash Receipt Journals",
      hint: "Negative amount, then Apply Entries",
      flow: "price",
      target: { slug: "bc-record-customer-payment", anchor: "fill-in-the-journal" }
    },
    {
      title: "Apply Entries",
      hint: "Link the payment to the invoice",
      flow: "price",
      target: { slug: "bc-record-customer-payment", anchor: "link-the-payment-to-the-invoice" }
    },
    {
      title: "Orders Awaiting Collection",
      hint: "Find the order and the balance owing",
      flow: "price",
      target: { slug: "bc-collection-and-shipment", anchor: "find-the-customer-s-order" }
    },
    {
      title: "Item Tracking Lines",
      hint: "One serial per bar, Quantity (Base) 1",
      flow: "price",
      target: { slug: "bc-collection-and-shipment", anchor: "serial-numbers-for-bars" }
    },
    { title: "Vendors", hint: "DOM-VEND template", flow: "buyback", target: { slug: "bc-new-vendor", anchor: "steps" } },
    { title: "Purchase Orders", hint: "Lines, serials, Receive and invoice", flow: "buyback", target: { slug: "bc-purchase-orders", anchor: "steps" } },
    { title: "Hedging table", hint: "Filled by Release", flow: "price", target: { slug: "bc-release-and-confirm", anchor: "steps" } }
  ],
  zoho: [
    { zoho: "Estimate", bc: "Sales Quote", target: { slug: "bc-sales-quote" } },
    { zoho: "Invoice", bc: "Sales Order + Prepayment Invoice", target: { slug: "bc-sales-order-and-prepayment" } },
    { zoho: "Record Payment", bc: "Cash Receipt Journal + Apply Entries", target: { slug: "bc-record-customer-payment" } },
    { zoho: "(no equivalent)", bc: "Release \u2192 fills the Hedging table", target: { slug: "bc-release-and-confirm" } },
    { zoho: "Mark as delivered", bc: "Post \u2192 Ship and Invoice", target: { slug: "bc-collection-and-shipment", anchor: "final-posting" } }
  ],
  traps: [
    {
      title: "Journal amount is negative",
      hint: "\u20AC4,495 received \u2192 -4495",
      target: { slug: "bc-record-customer-payment", anchor: "fill-in-the-journal" }
    },
    {
      title: "Prepayment field is 100",
      hint: "Even if only part has been paid",
      target: { slug: "bc-sales-order-and-prepayment", anchor: "the-prepayment-value" }
    },
    { title: "Release before confirming", hint: "No Release, no Hedging table", target: { slug: "bc-release-and-confirm", anchor: "steps" } },
    {
      title: "One serial per bar",
      hint: "Quantity (Base) = 1 on every line",
      target: { slug: "bc-collection-and-shipment", anchor: "serial-numbers-for-bars" }
    },
    { title: "Start from a Quote", hint: "Never a standalone Sales Order", target: { slug: "bc-sales-quote" } },
    { title: "Location Code DU", hint: "On every sales quote line", target: { slug: "bc-sales-quote", anchor: "create-the-quote" } }
  ],
  stop: {
    title: "Stop and ask a manager",
    hint: "Amendments, cancellations, reversals, posting corrections, or anything that doesn\u2019t match these flows. Don\u2019t use a function just because it\u2019s in the menu.",
    target: { slug: "bc-troubleshooting-and-escalation", anchor: "when-to-stop" }
  }
};
var KB_FLOW_BARS = [
  {
    id: "bc-price",
    label: "In Business Central \xB7 Customer buys from us",
    tone: "price",
    sequential: true,
    overview: { href: KB_BC_HUB_PATH },
    overviewSlug: "bc-customer-sales-workflow",
    items: [
      { slug: "bc-new-customer", label: "New customer" },
      { slug: "bc-sales-quote", label: "Sales Quote" },
      { slug: "bc-sales-order-and-prepayment", label: "Order + prepayment" },
      { slug: "bc-record-customer-payment", label: "Record payment" },
      { slug: "bc-release-and-confirm", label: "Release" },
      { slug: "bc-collection-and-shipment", label: "Collect / ship" }
    ]
  },
  {
    id: "bc-buy",
    label: "In Business Central \xB7 We buy in",
    tone: "buyback",
    sequential: true,
    overview: { href: KB_BC_HUB_PATH },
    items: [
      { slug: "bc-new-vendor", label: "New vendor" },
      { slug: "bc-purchase-orders", label: "Purchase Order" }
    ]
  },
  {
    id: "desk-price",
    label: "At the desk \xB7 Price",
    tone: "price",
    sequential: false,
    overview: { href: "/knowledge?flow=price" },
    items: [
      { slug: "customer-inquiry-to-quote", label: "Quote" },
      { slug: "pricing", label: "Price" },
      { slug: "payment-lock-and-hedge", label: "Payment and lock" },
      { slug: "customer-collection", label: "Hand over" }
    ]
  },
  {
    id: "desk-buyback",
    label: "At the desk \xB7 Buyback",
    tone: "buyback",
    sequential: false,
    overview: { href: "/knowledge?flow=buyback" },
    items: [
      { slug: "customer-buyback", label: "Buyback" },
      { slug: "buyback-paperwork-and-testing", label: "Paperwork and testing" },
      { slug: "stock-management", label: "Stock" }
    ]
  }
];
function flowBarFor(slug2, bars = KB_FLOW_BARS) {
  for (const bar of bars) {
    const index = bar.items.findIndex((item) => item.slug === slug2);
    if (index >= 0) return { bar, index };
  }
  return null;
}
function procedureFlow(slug2, bars = KB_FLOW_BARS) {
  for (const [barIndex, bar] of bars.entries()) {
    if (bar.overviewSlug === slug2) return { bar, barIndex, position: -1 };
    const position = bar.items.findIndex((item) => item.slug === slug2);
    if (position >= 0) return { bar, barIndex, position };
  }
  return null;
}
function compareProcedures(a, b, bars = KB_FLOW_BARS) {
  const rank2 = (slug2) => {
    const found = procedureFlow(slug2, bars);
    if (!found) return [0, 0, 0];
    return [found.bar.tone === "price" ? 1 : 2, found.barIndex, found.position];
  };
  const [a1, a2, a3] = rank2(a);
  const [b1, b2, b3] = rank2(b);
  return a1 - b1 || a2 - b2 || a3 - b3;
}
function flowNextSlug(slug2, bars = KB_FLOW_BARS) {
  const found = flowBarFor(slug2, bars);
  if (!found || !found.bar.sequential) return null;
  return found.bar.items[found.index + 1]?.slug ?? null;
}
function guideLibraryTargets(guide = KB_GUIDE, hub = KB_BC_HUB, bars = KB_FLOW_BARS) {
  const out = [];
  const add = (target, pendingSop = false) => {
    if ("slug" in target) out.push({ slug: target.slug, anchor: target.anchor, pendingSop });
  };
  const bc = guide.businessCentral;
  [bc.start, bc.hub, bc.stuck].forEach((link) => add(link.target));
  for (const branch of guide.branches) {
    for (const phase of branch.phases) {
      if (phase.gate) add(phase.gate.target);
      [...phase.desk, ...phase.bc].forEach((node) => add(node.target));
    }
    branch.alsoSee.forEach((link) => add(link.target));
  }
  [...guide.quickLinks, ...guide.tools].forEach((shortcut) => add(shortcut.target, shortcut.pendingSop));
  for (const flow of hub.flows) {
    flow.items.forEach((item) => add(item.target));
    add(flow.foot.target);
  }
  hub.chain.forEach((link) => add(link.target));
  hub.screens.forEach((screen) => add(screen.target));
  hub.zoho.forEach((row) => add(row.target));
  hub.traps.forEach((trap) => add(trap.target));
  add(hub.stop.target);
  for (const bar of bars) {
    bar.items.forEach((item) => add({ slug: item.slug }));
    add(bar.overview);
  }
  return out;
}

// src/kb-terms.ts
var KB_TERMS = [
  { id: "price-lock", phrases: ["price is locked", "lock the price", "locks the price", "price lock", "locked price", "hedged", "hedging", "hedge"], target: { slug: "payment-lock-and-hedge", anchor: "core-rule" } },
  { id: "funds-landed", phrases: ["funds have landed", "funds landed", "funds land", "confirm the funds", "confirming funds"], target: { slug: "payment-lock-and-hedge", anchor: "confirming-funds" } },
  { id: "customer-safe", phrases: ["customer safe", "CST Safe"], target: { slug: "stock-management", anchor: "customer-safe-cst-safe" } },
  { id: "bonded-silver", phrases: ["bonded silver", "bonded warehouse", "in bond"], target: { slug: "bonded-silver-storage" } },
  { id: "scrap", phrases: ["non-standard items", "scrap"], target: { slug: "pricing", anchor: "scrap-and-non-standard-items" } },
  { id: "spot-price", phrases: ["live spot", "spot price"], target: { slug: "pricing", anchor: "spot-price" } },
  { id: "buy-price", phrases: ["buy price"], target: { slug: "pricing", anchor: "buy-price" } },
  { id: "sell-price", phrases: ["sell price"], target: { slug: "pricing", anchor: "sell-price" } },
  { id: "vat", phrases: ["investment gold", "VAT"], target: { slug: "pricing", anchor: "vat" }, caseSensitive: true },
  { id: "identity-check", phrases: ["identity check", "ID check"], target: { slug: "customer-collection", anchor: "identity-check" } },
  { id: "third-party", phrases: ["third-party collection"], target: { slug: "customer-collection", anchor: "third-party-collection" } },
  { id: "quote-validity", phrases: ["quote validity", "indicative"], target: { slug: "customer-inquiry-to-quote", anchor: "quote-validity" } },
  { id: "paying-customer", phrases: ["paying the customer"], target: { slug: "customer-buyback", anchor: "paying-the-customer" } },
  { id: "signature-tablet", phrases: ["signature tablet", "signature capture"], target: { slug: "systems-overview", anchor: "customer-id-and-signatures" } },
  { id: "hedging-platforms", phrases: ["StoneX", "CoinInvest"], target: { slug: "systems-overview", anchor: "system-map" }, caseSensitive: true },
  { id: "bc", phrases: ["Business Central", "Zoho", "BC"], target: { slug: "systems-overview", anchor: "bc-and-zoho" }, caseSensitive: true },
  { id: "buyback", phrases: ["Buyback", "buyback"], target: { slug: "customer-buyback" }, caseSensitive: true },
  { id: "kyc-aml", phrases: ["KYC", "AML"], target: { slug: "kyc-aml" }, caseSensitive: true }
];
function escapeRegExp2(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function termRegExp(term) {
  const phrases = [...term.phrases].sort((a, b) => b.length - a.length).map(escapeRegExp2);
  return new RegExp(`(?<![\\w-])(?:${phrases.join("|")})(?![\\w-])`, term.caseSensitive ? "g" : "gi");
}
function linkableText(markdown) {
  return mapOutsideCode(
    markdown,
    (text4) => text4.replace(/\[\[[^\]]*\]\]/g, " ").replace(/\[TODO:?[^\]]*\]/gi, " ").replace(/\[[^\]]*\]\([^)]*\)/g, " ").replace(/^#{1,6}\s.*$/gm, " ")
  ).split("`").filter((_, index) => index % 2 === 0).join(" ");
}
function planAutolinks(sections, currentSlug, isAvailable, terms = KB_TERMS) {
  const plan = /* @__PURE__ */ new Map();
  const used = /* @__PURE__ */ new Set();
  const candidates = terms.filter((term) => term.target.slug !== currentSlug && isAvailable(term.target));
  for (const section of sections) {
    if (section.anchor === "related") continue;
    const text4 = linkableText(section.markdown);
    const linked = [];
    for (const term of candidates) {
      if (used.has(term.id)) continue;
      if (termRegExp(term).test(text4)) {
        used.add(term.id);
        linked.push(term);
      }
    }
    if (linked.length > 0) plan.set(section.anchor, linked);
  }
  return plan;
}

// src/kb-layout.ts
var MARKER = /^(\d{1,3}[.)]|[-*+])\s+(.*)$/;
var FENCE = /^\s*```/;
var HEADING = /^\s{0,3}#{1,6}\s/;
var TABLE_ROW = /^\s*\|/;
var QUOTE = /^\s*>/;
var RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;
var startsAnotherBlock = (line) => HEADING.test(line) || FENCE.test(line) || TABLE_ROW.test(line) || QUOTE.test(line) || RULE.test(line);
function indentOf(line) {
  return /^ */.exec(line)?.[0].length ?? 0;
}
function dedent(lines) {
  const indents = lines.filter((line) => line.trim() !== "").map(indentOf);
  const cut = indents.length > 0 ? Math.min(...indents, 4) : 0;
  return lines.map((line) => line.slice(Math.min(cut, indentOf(line))));
}
function parseBlocks(markdown) {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? "";
    if (line.trim() === "") {
      i++;
      continue;
    }
    if (FENCE.test(line)) {
      const start2 = i;
      i++;
      while (i < lines.length && !FENCE.test(lines[i] ?? "")) i++;
      i = Math.min(i + 1, lines.length);
      blocks.push({ type: "other", markdown: lines.slice(start2, i).join("\n") });
      continue;
    }
    if (startsAnotherBlock(line)) {
      const start2 = i;
      const same2 = (candidate) => TABLE_ROW.test(line) ? TABLE_ROW.test(candidate) : QUOTE.test(line) ? QUOTE.test(candidate) : false;
      i++;
      while (i < lines.length && same2(lines[i] ?? "")) i++;
      blocks.push({ type: "other", markdown: lines.slice(start2, i).join("\n") });
      continue;
    }
    const marker = MARKER.exec(line);
    if (marker) {
      const ordered = /^\d/.test(marker[1] ?? "");
      const rawStart = i;
      const itemLines = [];
      while (i < lines.length) {
        const current = lines[i] ?? "";
        const item = MARKER.exec(current);
        if (item && !RULE.test(current)) {
          if (/^\d/.test(item[1] ?? "") !== ordered) break;
          itemLines.push([item[2] ?? ""]);
          i++;
          continue;
        }
        if (current.trim() === "") {
          let next = i + 1;
          while (next < lines.length && (lines[next] ?? "").trim() === "") next++;
          const after = lines[next] ?? "";
          const continues = next < lines.length && (indentOf(after) > 0 || MARKER.test(after) && /^\d/.test(MARKER.exec(after)?.[1] ?? "") === ordered && !RULE.test(after));
          if (!continues) break;
          itemLines[itemLines.length - 1]?.push("");
          i++;
          continue;
        }
        const lazy = indentOf(current) === 0 && (lines[i - 1] ?? "").trim() !== "" && !startsAnotherBlock(current);
        if (indentOf(current) > 0 || lazy) {
          itemLines[itemLines.length - 1]?.push(current);
          i++;
          continue;
        }
        break;
      }
      const items = itemLines.map((parts) => {
        const [first = "", ...rest] = parts;
        const body = [first, ...dedent(rest)].join("\n").replace(/\n+$/, "");
        return { markdown: body, text: toPlainText(body), hasNested: rest.some((part) => MARKER.test(part.trim())) };
      });
      blocks.push({ type: "list", ordered, items, raw: lines.slice(rawStart, i).join("\n").replace(/\n+$/, "") });
      continue;
    }
    const start = i;
    i++;
    while (i < lines.length && (lines[i] ?? "").trim() !== "" && !MARKER.test(lines[i] ?? "") && !startsAnotherBlock(lines[i] ?? "")) i++;
    blocks.push({ type: "paragraph", markdown: lines.slice(start, i).join("\n") });
  }
  return blocks;
}
var LEAD_ANCHORS = /* @__PURE__ */ new Set(["purpose", "summary"]);
var STOP_HEADING = /^(stop|when to stop|if it does not match|if the payment)/i;
function classifySection(section, index, blocks = parseBlocks(section.markdown)) {
  const heading = section.heading.toLowerCase();
  if (index === 0 && LEAD_ANCHORS.has(section.anchor)) return "lead";
  if (section.anchor === "related") return "related";
  if (section.anchor === "next") return "next";
  if (heading.startsWith("before you start")) return "before";
  if (STOP_HEADING.test(heading)) return "stop";
  if (section.isProposed || heading.startsWith("proposed controls")) return "proposal";
  if (blocks.some((block) => block.type === "list" && block.ordered)) return "steps";
  return "ref";
}
var STOP_STEP = /^[\s*_]*(stop|do not|never)\b/i;
var RULE_NO = /^[\s*_]*(do not|don[’']t|never|stop)\b/i;
var RULE_YES = /^[\s*_]*always\b/i;
var CHECK_LEAD_IN = /check each|check that|make sure|before you/i;
var RIGHT_WRONG = /^Right:\s*([\s\S]*?)\s+Wrong:\s*([\s\S]*)$/;
function isStopStep(text4) {
  return STOP_STEP.test(text4);
}
function ruleTone(text4) {
  if (RULE_NO.test(text4)) return "no";
  if (RULE_YES.test(text4)) return "yes";
  return "neutral";
}
function splitField(item) {
  const colon = item.text.indexOf(":");
  if (colon <= 1 || colon >= 34) return null;
  const match = /^([^:\n]{2,34}):\s*([\s\S]*)$/.exec(item.markdown);
  if (!match) return null;
  const label = (match[1] ?? "").replace(/[*_`]/g, "").trim();
  const value = (match[2] ?? "").replace(/^\*+\s*/, "").replace(/^([*_`[]*)([a-z])/, (_m, lead, ch) => lead + ch.toUpperCase());
  return label ? { label, value } : null;
}
function emitList(items, ordered) {
  const lines = [];
  const itemLines = [];
  items.forEach((item, index) => {
    itemLines.push(lines.length + 1);
    const [first = "", ...rest] = item.markdown.split("\n");
    lines.push(`${ordered ? `${index + 1}.` : "-"} ${first}`);
    for (const line of rest) lines.push(line.trim() === "" ? "" : `   ${line}`);
  });
  return { markdown: lines.join("\n"), itemLines };
}
function renderOrdered(items, out) {
  const fields = items.map(splitField);
  const fieldy = fields.filter((field2) => field2 !== null).length;
  if (items.length >= 4 && fieldy / items.length >= 0.7) {
    const leadIns = [];
    const rows = [];
    items.forEach((item, index) => {
      const field2 = fields[index];
      if (!field2) {
        leadIns.push(item.markdown);
        return;
      }
      rows.push({ ...field2, danger: /negative|never|do not/i.test(item.text) });
    });
    out.push({ type: "form", leadIns, rows });
    return;
  }
  if (items.length >= 3 && items.length <= 6 && items.every((item) => item.text.length <= 80 && !item.hasNested)) {
    out.push({ type: "markdown", variant: "miniflow", ...emitList(items, true) });
    return;
  }
  let rest = items;
  const first = items[0];
  if (items.length > 2 && first && isStopStep(first.text)) {
    out.push({ type: "stop", markdown: first.markdown });
    rest = items.slice(1);
  }
  out.push({ type: "markdown", variant: "steps", ...emitList(rest, true) });
}
function renderBullets(block, previous, kind, out) {
  const introduced = previous?.type === "paragraph" && CHECK_LEAD_IN.test(toPlainText(previous.markdown));
  if (kind === "before" || introduced) {
    out.push({ type: "markdown", variant: "checklist", markdown: emitList(block.items, false).markdown });
  } else if (block.items.some((item) => ruleTone(item.text) !== "neutral")) {
    out.push({ type: "markdown", variant: "rules", markdown: emitList(block.items, false).markdown });
  } else {
    out.push({ type: "markdown", variant: "plain", markdown: block.raw });
  }
}
function buildBlocks(markdown, kind) {
  const blocks = parseBlocks(markdown);
  const out = [];
  let plain3 = [];
  const flush = () => {
    if (plain3.length > 0) out.push({ type: "markdown", variant: "plain", markdown: plain3.join("\n\n") });
    plain3 = [];
  };
  blocks.forEach((block, index) => {
    if (block.type === "paragraph") {
      const pair = RIGHT_WRONG.exec(block.markdown.replace(/\n/g, " "));
      if (pair) {
        flush();
        out.push({ type: "rightwrong", right: pair[1] ?? "", wrong: pair[2] ?? "" });
      } else {
        plain3.push(block.markdown);
      }
    } else if (block.type === "other") {
      plain3.push(block.markdown);
    } else {
      const previous = blocks[index - 1];
      const sink = [];
      if (block.ordered) renderOrdered(block.items, sink);
      else renderBullets(block, previous, kind, sink);
      const only = sink[0];
      if (sink.length === 1 && only?.type === "markdown" && only.variant === "plain") {
        plain3.push(only.markdown);
      } else {
        flush();
        out.push(...sink);
      }
    }
  });
  flush();
  return out;
}
var COLLAPSE_ABOVE_CHARACTERS = 700;
var MAIN_SECTION_ANCHORS = /* @__PURE__ */ new Set(["steps", "the-steps", "workflow"]);
function extractSources(markdown) {
  const lines = markdown.split("\n");
  const start = lines.findIndex((line) => /^\s*\**sources?:\**/i.test(line));
  if (start < 0) return { markdown, sources: null };
  let end = start + 1;
  while (end < lines.length && (lines[end] ?? "").trim() !== "") end++;
  const text4 = toPlainText(lines.slice(start, end).join(" ")).replace(/^sources?:\s*/i, "").replace(/\.$/, "").trim();
  return { markdown: [...lines.slice(0, start), ...lines.slice(end)].join("\n").trim(), sources: text4 || null };
}
function firstSentence(text4) {
  return (text4.split(/(?<=[.:])\s/)[0] ?? "").slice(0, 120);
}
function countItems(blocks) {
  return blocks.reduce((total, block) => total + (block.type === "list" ? block.items.length : 0), 0);
}
function buildArticleLayout(sections) {
  let sources = null;
  const parsed = /* @__PURE__ */ new Map();
  const entries = sections.map((section, index) => {
    let markdown = section.markdown;
    const provisional = classifySection(section, index);
    if (provisional === "lead") {
      const lifted = extractSources(markdown);
      markdown = lifted.markdown;
      sources = lifted.sources;
    }
    const blocks = parseBlocks(markdown);
    const kind = classifySection(section, index, blocks);
    parsed.set(section.anchor, blocks);
    const text4 = toPlainText(markdown);
    return {
      section,
      kind,
      blocks: buildBlocks(markdown, kind),
      collapsed: kind === "ref" && text4.length > COLLAPSE_ABOVE_CHARACTERS && !MAIN_SECTION_ANCHORS.has(section.anchor) || kind === "proposal",
      preview: firstSentence(text4),
      itemCount: countItems(blocks)
    };
  });
  const nextEntry = entries.find((entry) => entry.kind === "next");
  return {
    entries,
    sources,
    next: nextEntry ? findLinks(nextEntry.section.markdown)[0] ?? null : null,
    contents: entries.filter((entry) => entry.kind !== "lead" && entry.kind !== "related" && entry.section.heading && entry.section.anchor).map((entry) => ({ anchor: entry.section.anchor, heading: entry.section.heading, hasTodo: entry.section.hasTodo }))
  };
}
function shareTermsAcrossBlocks(blocks, terms) {
  const shared = /* @__PURE__ */ new Map();
  let pending = terms;
  blocks.forEach((block, index) => {
    if (block.type !== "markdown" || pending.length === 0) return;
    const text4 = toPlainText(block.markdown);
    const taken = pending.filter((term) => {
      const pattern = termRegExp(term);
      pattern.lastIndex = 0;
      return pattern.test(text4);
    });
    if (taken.length === 0) return;
    shared.set(index, taken);
    pending = pending.filter((term) => !taken.includes(term));
  });
  return shared;
}

// src/kb-review.ts
var KB_REVIEW_MONTHS = 6;
var KB_REVIEW_WARNING_DAYS = 30;
var DAY_MS = 24 * 60 * 60 * 1e3;
function parseDay(day) {
  return /* @__PURE__ */ new Date(`${day}T00:00:00.000Z`);
}
function kbReviewDueOn(contentUpdatedOn, months = KB_REVIEW_MONTHS) {
  const start = parseDay(contentUpdatedOn);
  const year = start.getUTCFullYear();
  const month = start.getUTCMonth() + months;
  const lastDayOfTarget = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const due = new Date(Date.UTC(year, month, Math.min(start.getUTCDate(), lastDayOfTarget)));
  return due.toISOString().slice(0, 10);
}
function kbReviewStatus(contentUpdatedOn, now = /* @__PURE__ */ new Date()) {
  const dueOn = kbReviewDueOn(contentUpdatedOn);
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const daysUntilDue = Math.round((parseDay(dueOn).getTime() - today) / DAY_MS);
  return {
    dueOn,
    daysUntilDue,
    state: daysUntilDue < 0 ? "overdue" : daysUntilDue <= KB_REVIEW_WARNING_DAYS ? "due-soon" : "ok"
  };
}

// src/ai.schema.ts
import { z as z18 } from "zod";
var AiModeEnum = z18.enum(["procedures", "email", "whatsapp"]);
var AI_QUESTION_MAX_LENGTH = 500;
var AI_MESSAGE_MAX_LENGTH = 4e3;
function aiInputLimit(mode) {
  return mode === "procedures" ? AI_QUESTION_MAX_LENGTH : AI_MESSAGE_MAX_LENGTH;
}
var AI_STAFF_NOTES_MAX_LENGTH = 1e3;
var AskRequestSchema = z18.object({
  /** A question (procedures) or the customer's pasted message (email, whatsapp). */
  question: z18.string().trim().min(1).max(AI_MESSAGE_MAX_LENGTH),
  mode: AiModeEnum.default("procedures"),
  /**
   * Email and WhatsApp only (F-56): the staff member's own instructions or context for the reply, e.g. stock,
   * an ordering timeframe or a payment step. Trusted drafting guidance, but never above the procedures, tool
   * figures or policy. Kept apart from `question` all the way to the model. Empty or blank means none;
   * non-empty notes in procedures mode are refused (a question has no reply to instruct).
   */
  staffNotes: z18.string().trim().max(AI_STAFF_NOTES_MAX_LENGTH).transform((notes) => notes || void 0).optional(),
  /**
   * The spot the product table is quoting from, when the user has frozen or typed one - otherwise
   * the live spot is used. Sent so a price the assistant quotes matches the price on screen.
   */
  spotOverrides: RecalculateOverridesSchema.optional()
}).refine((request) => request.question.length <= aiInputLimit(request.mode), {
  path: ["question"],
  message: "That is too long for a question. Keep it under 500 characters."
}).refine((request) => request.mode !== "procedures" || request.staffNotes === void 0, {
  path: ["staffNotes"],
  message: "Staff notes are only for drafting an email or WhatsApp reply."
});
var AiAnswerStatusEnum = z18.enum(["answered", "refused", "uncited"]);
var AiCitationSchema = z18.object({
  slug: z18.string(),
  anchor: z18.string().nullable(),
  title: z18.string(),
  heading: z18.string().nullable()
});
var AiUsageSchema = z18.object({
  inputTokens: z18.number().int(),
  /** The part of the input served from the model vendor's prompt cache (billed at a fraction). */
  cachedInputTokens: z18.number().int(),
  /** The part of the input written to the prompt cache (some vendors bill it above the normal input rate). */
  cacheWriteInputTokens: z18.number().int().optional(),
  outputTokens: z18.number().int()
});
var AiSpotNoteSchema = z18.object({
  tone: z18.enum(["custom", "stale", "healthy"]),
  message: z18.string()
});
var AskResponseSchema = z18.object({
  /** The logged question's id, used to rate the answer. Null when the log row could not be written. */
  questionId: z18.number().int().nullable().default(null),
  /** Markdown. Citations are left in as `[[slug#section]]`, which the reader turns into links. */
  answer: z18.string(),
  mode: AiModeEnum,
  status: AiAnswerStatusEnum,
  citations: z18.array(AiCitationSchema),
  model: z18.string(),
  usage: AiUsageSchema,
  latencyMs: z18.number().int(),
  /** Which SOPs the answer was based on - the audit trail for "what did it know when it said that?". */
  corpus: z18.object({ documents: z18.number().int(), hash: z18.string() }),
  /** Served from the answer cache: no model call, so usage is zero. */
  cached: z18.boolean(),
  /** Email/WhatsApp only: notes for the staff member (what the reply assumes, what to check), apart from the message to send. `answer` is the message itself. */
  notes: z18.string().nullable(),
  /** Things to check before relying on the answer, e.g. a figure that did not come from a price lookup, or prices that may be out of date. */
  warnings: z18.array(z18.string()),
  /** Present only when the answer used a price lookup. Shown to staff beside the answer, never written into it. */
  spotNote: AiSpotNoteSchema.nullable(),
  /** Which live lookups the answer used (getSpot, findProductPrices, getBranch). Empty for a pure SOP answer. */
  toolsUsed: z18.array(z18.string())
});
var AiStatusSchema = z18.object({
  enabled: z18.boolean(),
  model: z18.string()
});
var AskStreamEventSchema = z18.discriminatedUnion("type", [
  z18.object({ type: z18.literal("delta"), text: z18.string() }),
  z18.object({ type: z18.literal("tool"), name: z18.string() }),
  z18.object({ type: z18.literal("done"), response: AskResponseSchema }),
  z18.object({ type: z18.literal("error"), status: z18.number().int(), message: z18.string() })
]);
var REPLY_STYLE_SETTING_KEY = "ai.replyStyle";
var REPLY_STYLE_MAX_LENGTH = 4e4;
var ReplyStyleSchema = z18.object({
  guide: z18.string().max(REPLY_STYLE_MAX_LENGTH),
  examples: z18.string().max(REPLY_STYLE_MAX_LENGTH)
});
var ReplyStyleResponseSchema = ReplyStyleSchema.extend({
  updatedAt: z18.string().nullable(),
  updatedBy: z18.string().nullable()
});
var AiUnansweredStatusEnum = z18.enum(["refused", "uncited"]);
var AI_UNANSWERED_WEEKS = 8;
var AiUnansweredQuerySchema = z18.object({
  /** Leave out for both statuses. */
  status: AiUnansweredStatusEnum.optional(),
  page: z18.coerce.number().int().min(1).default(1),
  pageSize: z18.coerce.number().int().min(1).max(100).default(20)
});
var AiUnansweredItemSchema = z18.object({
  id: z18.number().int(),
  createdAt: z18.iso.datetime(),
  status: AiUnansweredStatusEnum,
  mode: AiModeEnum,
  /** The scrubbed question. Null for email and WhatsApp, whatever was stored. */
  question: z18.string().nullable(),
  /** Length of the pasted customer message. Email and WhatsApp only; null when unknown. */
  length: z18.number().int().nullable()
});
var AiUnansweredWeekSchema = z18.object({
  /** ISO week, e.g. "2026-W50". */
  week: z18.string(),
  /** The Monday the week starts on, YYYY-MM-DD. */
  weekStart: z18.string(),
  refused: z18.number().int(),
  uncited: z18.number().int()
});
var AiUnansweredReportSchema = z18.object({
  items: z18.array(AiUnansweredItemSchema),
  page: z18.number().int(),
  pageSize: z18.number().int(),
  /** Rows matching the status filter. */
  total: z18.number().int(),
  /** The last 8 ISO weeks, oldest first, both statuses always counted (the filter does not apply). */
  weeks: z18.array(AiUnansweredWeekSchema)
});

// src/health.schema.ts
import { z as z19 } from "zod";
var HealthDependencyEnum = z19.enum(["postgres", "redis", "metalsVendor"]);
var HealthCheckStatusEnum = z19.enum(["up", "degraded", "down", "unknown"]);
var HealthCheckResultSchema = z19.object({
  dependency: HealthDependencyEnum,
  status: HealthCheckStatusEnum,
  latencyMs: z19.number().int().nullable(),
  detail: z19.string()
});
var HealthCheckRecordSchema = HealthCheckResultSchema.extend({
  id: z19.string(),
  checkedAt: z19.iso.datetime()
});
var PriceQuotaSchema = z19.object({
  periodStart: z19.iso.datetime(),
  /** Live-price calls recorded this calendar month (UTC). Historic backfills are not recorded. */
  used: z19.number().int(),
  /** The plan's monthly allowance, or null when it has not been configured. */
  limit: z19.number().int().nullable()
});
var MetalFeedSchema = z19.object({
  metal: MetalTypeEnum,
  /** When the vendor struck the price; null when none is stored. */
  priceAt: z19.iso.datetime().nullable(),
  /** When we stored it. */
  receivedAt: z19.iso.datetime().nullable(),
  source: z19.string().nullable(),
  /** Vendor calls in the last 24 hours that brought no usable rate for this metal. */
  failures24h: z19.number().int()
});
var HealthSnapshotSchema = z19.object({
  checkedAt: z19.iso.datetime(),
  commitSha: z19.string().nullable(),
  startedAt: z19.iso.datetime(),
  uptimeSeconds: z19.number().int(),
  priceCronRunning: z19.boolean(),
  vendorLastAttemptAt: z19.iso.datetime().nullable(),
  vendorLastSuccessAt: z19.iso.datetime().nullable(),
  dependencies: z19.array(HealthCheckResultSchema),
  /** Null when the database can't be read. */
  priceQuota: PriceQuotaSchema.nullable(),
  /** Null when the database can't be read. */
  metals: z19.array(MetalFeedSchema).nullable()
});
var dateRange = {
  from: z19.iso.datetime().optional(),
  to: z19.iso.datetime().optional()
};
var exportLimit = z19.coerce.number().int().min(1).max(5e3).default(200);
var HealthHistoryQuerySchema = z19.object({
  dependency: HealthDependencyEnum.optional(),
  status: HealthCheckStatusEnum.optional(),
  ...dateRange,
  limit: exportLimit
});
var HealthFetchHistoryQuerySchema = z19.object({
  success: z19.enum(["true", "false"]).optional(),
  triggeredBy: FetchTriggerEnum.optional(),
  ...dateRange,
  limit: exportLimit
});
var SettingEntrySchema = z19.object({
  name: z19.string(),
  secret: z19.boolean(),
  set: z19.boolean(),
  /** Always null for a secret. */
  value: z19.string().nullable()
});
var HealthDiagnosticsSchema = z19.object({
  snapshot: HealthSnapshotSchema,
  settings: z19.array(SettingEntrySchema),
  /** Null when the database can't be read, so the file still downloads during an outage. */
  healthHistory: z19.array(HealthCheckRecordSchema).nullable(),
  fetchHistory: z19.array(FetchAttemptSchema).nullable()
});

// src/roadmap.schema.ts
import { z as z20 } from "zod";
var RoadmapDocumentSchema = z20.object({
  markdown: z20.string(),
  version: z20.number().int().nonnegative(),
  updatedBy: z20.string().nullable(),
  updatedAt: z20.iso.datetime().nullable()
});
var TaskText = z20.string().trim().min(1, "Task text is required").max(500).refine((t) => !/[\r\n]/.test(t), "Task text must be one line");
var Line = z20.number().int().nonnegative();
var RoadmapEditSchema = z20.discriminatedUnion("type", [
  z20.object({ type: z20.literal("toggle"), line: Line, text: z20.string().max(2e3), checked: z20.boolean() }),
  z20.object({ type: z20.literal("add"), sectionLine: Line, parentLine: Line.optional(), text: TaskText }),
  z20.object({ type: z20.literal("delete"), line: Line, text: z20.string().max(2e3) }),
  z20.object({ type: z20.literal("edit"), line: Line, text: z20.string().max(2e3), newText: TaskText })
]);
var RoadmapEditRequestSchema = z20.object({
  /** The document version the edit was made against. */
  version: z20.number().int().nonnegative(),
  edit: RoadmapEditSchema
});

// src/roadmap.ts
var TASK_LINE = /^(\s*)- \[( |x|X)\] (.*)$/;
var HEADING2 = /^(#{1,2}) (.+)$/;
var PRIORITY_EMOJI = { "\u{1F534}": "P0", "\u{1F7E0}": "P1", "\u{1F7E1}": "P2", "\u26AA": "P3" };
var indentOf2 = (line) => line.length - line.trimStart().length;
var eolOf = (markdown) => markdown.includes("\r\n") ? "\r\n" : "\n";
var linesOf = (markdown) => markdown.split(/\r?\n/);
function slug(text4) {
  return text4.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
function parseHeading(raw, group2, headingLine, taken) {
  let text4 = raw.trim();
  let priority = null;
  for (const [emoji, level] of Object.entries(PRIORITY_EMOJI)) {
    if (text4.includes(emoji)) {
      priority ??= level;
      text4 = text4.replace(emoji, "");
    }
  }
  let depends = null;
  const arrow = text4.indexOf("\u2190");
  if (arrow >= 0) {
    depends = text4.slice(arrow + 1).replace(/^\s*depends:\s*/i, "").trim() || null;
    text4 = text4.slice(0, arrow);
  }
  let note = null;
  text4 = text4.replace(/\*\(([^)]*)\)\*/, (_m, inner) => {
    note = inner.trim();
    return "";
  });
  text4 = text4.replace(/`/g, "").replace(/\s*→\s*$/, "").replace(/\s+/g, " ").trim();
  const idMatch = /^(\d+\.\d+)\s+(.*)$/.exec(text4);
  const id4 = idMatch ? idMatch[1] ?? null : null;
  const title = idMatch ? idMatch[2] ?? text4 : text4;
  const phase = /^PHASE (\d+)/.exec(title);
  let key = id4 ?? (phase ? `phase-${phase[1]}` : slug(title).slice(0, 30).replace(/-$/, ""));
  while (taken.has(key)) key += "-2";
  taken.add(key);
  return { key, id: id4, title, note, depends, priority, group: group2, headingLine, body: "", tasks: [] };
}
function parseRoadmap(markdown) {
  const lines = linesOf(markdown);
  const sections = [];
  const taken = /* @__PURE__ */ new Set();
  let group2 = "";
  let current = null;
  let stack = [];
  let body = [];
  let inFence = false;
  const close = () => {
    if (current) current.body = body.join("\n").trim();
    body = [];
    stack = [];
  };
  lines.forEach((line, index) => {
    if (line.trimStart().startsWith("```")) inFence = !inFence;
    const heading = inFence ? null : HEADING2.exec(line);
    if (heading) {
      close();
      const level = heading[1].length;
      const headingText = heading[2];
      if (level === 1) group2 = headingText.trim();
      current = parseHeading(headingText, level === 1 ? headingText.trim() : group2, index, taken);
      if (level === 1 && index === 0) current = null;
      else sections.push(current);
      return;
    }
    if (!current) return;
    const task = inFence ? null : TASK_LINE.exec(line);
    if (task) {
      const indent = task[1].length;
      const node = { line: index, checked: task[2] !== " ", text: task[3].trim(), notes: [], children: [] };
      while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
      (stack.length ? stack[stack.length - 1].task.children : current.tasks).push(node);
      stack.push({ indent, task: node });
      return;
    }
    const owner = line.trim() === "" ? void 0 : [...stack].reverse().find((entry) => indentOf2(line) > entry.indent);
    if (owner) owner.task.notes.push(line.trim().replace(/^- /, ""));
    else {
      if (line.trim() !== "") stack = [];
      body.push(line);
    }
  });
  close();
  return sections.filter((s) => s.id !== null || s.body !== "" || s.tasks.length > 0 || s.group !== s.title);
}
function countTasks(tasks) {
  let done = 0;
  let total = 0;
  for (const task of tasks) {
    total += 1;
    if (task.checked) done += 1;
    const inner = countTasks(task.children);
    done += inner.done;
    total += inner.total;
  }
  return { done, total };
}
var RoadmapEditError = class extends Error {
};
function requireTask(lines, line, text4) {
  const match = TASK_LINE.exec(lines[line] ?? "");
  if (!match) throw new RoadmapEditError(`Line ${line + 1} is not a task. Reload and try again.`);
  if (match[3].trim() !== text4.trim()) throw new RoadmapEditError("That task changed since you loaded the page. Reload and try again.");
  return match;
}
function blockEnd(lines, line) {
  const indent = indentOf2(lines[line]);
  let end = line;
  for (let i = line + 1; i < lines.length; i++) {
    if (lines[i].trim() === "") continue;
    if (indentOf2(lines[i]) <= indent) break;
    end = i;
  }
  return end;
}
function applyRoadmapEdit(markdown, edit) {
  const eol = eolOf(markdown);
  const lines = linesOf(markdown);
  switch (edit.type) {
    case "toggle": {
      const m = requireTask(lines, edit.line, edit.text);
      lines[edit.line] = `${m[1]}- [${edit.checked ? "x" : " "}] ${m[3]}`;
      break;
    }
    case "edit": {
      const m = requireTask(lines, edit.line, edit.text);
      lines[edit.line] = `${m[1]}- [${m[2]}] ${edit.newText}`;
      break;
    }
    case "delete": {
      requireTask(lines, edit.line, edit.text);
      lines.splice(edit.line, blockEnd(lines, edit.line) - edit.line + 1);
      break;
    }
    case "add": {
      const heading = HEADING2.exec(lines[edit.sectionLine] ?? "");
      if (!heading && edit.parentLine === void 0) throw new RoadmapEditError("Section not found. Reload and try again.");
      if (edit.parentLine !== void 0) {
        const parent = TASK_LINE.exec(lines[edit.parentLine] ?? "");
        if (!parent) throw new RoadmapEditError("Parent task not found. Reload and try again.");
        const end = blockEnd(lines, edit.parentLine);
        lines.splice(end + 1, 0, `${parent[1]}  - [ ] ${edit.text}`);
        break;
      }
      let sectionEnd = lines.length;
      for (let i = edit.sectionLine + 1; i < lines.length; i++) {
        if (HEADING2.test(lines[i])) {
          sectionEnd = i;
          break;
        }
      }
      let lastTop = -1;
      for (let i = edit.sectionLine + 1; i < sectionEnd; i++) if (TASK_LINE.test(lines[i]) && indentOf2(lines[i]) === 0) lastTop = i;
      if (lastTop >= 0) {
        lines.splice(blockEnd(lines, lastTop) + 1, 0, `- [ ] ${edit.text}`);
      } else {
        let at2 = sectionEnd;
        while (at2 > edit.sectionLine + 1 && lines[at2 - 1].trim() === "") at2--;
        lines.splice(at2, 0, ...at2 === edit.sectionLine + 1 ? [""] : [], `- [ ] ${edit.text}`);
      }
      break;
    }
  }
  return lines.join(eol);
}

// src/roadmap-merge.ts
var splitLines = (markdown) => markdown.replace(/\r\n/g, "\n").split("\n");
var same = (a, b) => a.length === b.length && a.every((line, i) => line === b[i]);
function matchLines(a, b) {
  const n = a.length;
  const m = b.length;
  const width = m + 1;
  const table = new Uint32Array((n + 1) * width);
  for (let i2 = n - 1; i2 >= 0; i2--) {
    for (let j2 = m - 1; j2 >= 0; j2--) {
      table[i2 * width + j2] = a[i2] === b[j2] ? table[(i2 + 1) * width + j2 + 1] + 1 : Math.max(table[(i2 + 1) * width + j2], table[i2 * width + j2 + 1]);
    }
  }
  const partner = new Array(n).fill(-1);
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      partner[i] = j;
      i++;
      j++;
    } else if (table[(i + 1) * width + j] >= table[i * width + j + 1]) i++;
    else j++;
  }
  return partner;
}
var firstText = (...regions) => regions.flat().map((line) => line.trim()).find((line) => line !== "") ?? "";
function hunksOf(partner, side, baseLength) {
  const hunks = [];
  let b = 0;
  let x = 0;
  while (b <= baseLength) {
    let next = b;
    while (next < baseLength && partner[next] < 0) next++;
    const sideEnd = next < baseLength ? partner[next] : side.length;
    if (next > b || sideEnd > x) hunks.push({ start: b, end: next, lines: side.slice(x, sideEnd) });
    b = next + 1;
    x = sideEnd + 1;
  }
  return hunks;
}
function collide(a, b) {
  if (a.start === a.end && b.start === b.end) return a.start === b.start;
  if (a.start === a.end) return a.start > b.start && a.start < b.end;
  if (b.start === b.end) return b.start > a.start && b.start < a.end;
  return a.start < b.end && b.start < a.end;
}
function applyHunks(base, start, end, hunks) {
  const out = [];
  let at2 = start;
  for (const h of hunks) {
    out.push(...base.slice(at2, h.start), ...h.lines);
    at2 = h.end;
  }
  out.push(...base.slice(at2, end));
  return out;
}
function mergeRoadmap(baseText, fileText, appText) {
  const base = splitLines(baseText);
  const file = splitLines(fileText);
  const app = splitLines(appText);
  const fileHunks = hunksOf(matchLines(base, file), file, base.length);
  const appHunks = hunksOf(matchLines(base, app), app, base.length);
  const forApp = [];
  const forFile = [];
  const log = [];
  let at2 = 0;
  let fi = 0;
  let ai = 0;
  while (fi < fileHunks.length || ai < appHunks.length) {
    const nextF = fileHunks[fi];
    const nextA = appHunks[ai];
    const first = !nextA || nextF && nextF.start <= nextA.start ? nextF : nextA;
    const untouched = base.slice(at2, first.start);
    forApp.push(...untouched);
    forFile.push(...untouched);
    const inFile = [];
    const inApp = [];
    let start = first.start;
    let end = first.end;
    (first === nextF ? inFile : inApp).push(first);
    if (first === nextF) fi++;
    else ai++;
    for (let grew = true; grew; ) {
      grew = false;
      const cluster = { start, end, lines: [] };
      const f = fileHunks[fi];
      const a = appHunks[ai];
      if (f && collide(cluster, f)) {
        inFile.push(f);
        fi++;
        end = Math.max(end, f.end);
        grew = true;
      } else if (a && collide(cluster, a)) {
        inApp.push(a);
        ai++;
        end = Math.max(end, a.end);
        grew = true;
      }
    }
    const B = base.slice(start, end);
    const F = applyHunks(base, start, end, inFile);
    const A = applyHunks(base, start, end, inApp);
    const entry = (kind) => log.push({ kind, baseLine: start + 1, text: firstText(A, F, B) });
    if (same(F, B) && same(A, B)) {
      forApp.push(...B);
      forFile.push(...B);
    } else if (same(F, B)) {
      forApp.push(...A);
      forFile.push(...A);
      entry("to-file");
    } else if (same(A, B)) {
      if (F.length === 0 && B.length > 0) {
        forApp.push(...B);
        entry("missing-from-file");
      } else {
        forApp.push(...F);
        entry("to-app");
      }
      forFile.push(...F);
    } else if (same(A, F)) {
      forApp.push(...A);
      forFile.push(...A);
    } else if (B.length === 0) {
      forApp.push(...F, ...A);
      forFile.push(...F, ...A);
      entry("both-added");
    } else if (A.length === 0) {
      forApp.push(...F);
      forFile.push(...F);
      entry("kept-file-edit");
    } else {
      forApp.push(...A);
      forFile.push(...A);
      entry("conflict-app-wins");
    }
    at2 = end;
  }
  const rest = base.slice(at2);
  forApp.push(...rest);
  forFile.push(...rest);
  const eol = appText.includes("\r\n") ? "\r\n" : "\n";
  return {
    forApp: forApp.join(eol),
    forFile: forFile.join(fileText.includes("\r\n") ? "\r\n" : "\n"),
    log,
    fileChanged: !same(forFile, file),
    appChanged: !same(forApp, app)
  };
}

// src/roadmap-sync.schema.ts
import { z as z21 } from "zod";
var RoadmapSyncStatusSchema = z21.object({
  /** `unconfigured` no GitHub token; `in-sync` same text; `differs` the app and main disagree; `unavailable` GitHub could not be reached. */
  state: z21.enum(["unconfigured", "in-sync", "differs", "unavailable"]),
  /** `owner/name` the status was read from. */
  repo: z21.string(),
  branch: z21.string(),
  /** Commit of the branch tip the file was read at. */
  masterCommit: z21.string().nullable(),
  appVersion: z21.number().int().nonnegative(),
  appUpdatedAt: z21.iso.datetime().nullable(),
  /** Lines in the app's copy that main does not have. */
  appOnlyLines: z21.number().int().nonnegative(),
  /** Lines on main that the app's copy does not have. */
  masterOnlyLines: z21.number().int().nonnegative(),
  /** A short `+`/`-` preview of the difference (app against main), capped. */
  preview: z21.array(z21.string()),
  /** The open `[roadmap-sync]` pull request, if there is one. */
  openSyncPr: z21.object({ number: z21.number().int(), title: z21.string(), url: z21.string() }).nullable(),
  /** When the GitHub token expires, as GitHub reports it. */
  tokenExpiresAt: z21.iso.datetime().nullable(),
  /** Why the state is `unavailable`. */
  error: z21.string().nullable(),
  /** App edits a push would send to GitHub; null when sync is not set up or could not be worked out. */
  appEditsToPush: z21.number().int().nonnegative().nullable()
});
var RoadmapPullRequestSchema = z21.object({
  /** Show what would change and write nothing. */
  dryRun: z21.boolean().optional(),
  /** The first pull replaces the app's copy; it is refused unless this is true. */
  confirmReplace: z21.boolean().optional()
});
var MergeEntrySchema = z21.object({
  kind: z21.enum(["to-file", "to-app", "conflict-app-wins", "kept-file-edit", "missing-from-file", "both-added"]),
  baseLine: z21.number().int(),
  text: z21.string()
});
var TaskRefSchema = z21.object({
  /** Section key, e.g. `1.12`. */
  section: z21.string(),
  title: z21.string(),
  checked: z21.boolean()
});
var RoadmapPullResultSchema = z21.object({
  mode: z21.enum(["adopt", "merge", "nothing"]),
  /** False for a dry run. */
  applied: z21.boolean(),
  /** Main commit the pull read. */
  commit: z21.string(),
  /** Whether the app's text changes (or changed). */
  appChanged: z21.boolean(),
  /** The merge log: what was brought in, kept, flagged or decided in the app's favour. */
  log: z21.array(MergeEntrySchema),
  /** First run only: tasks that exist only in the app, so would be replaced. Capped at 50. */
  appOnlyTasks: z21.array(TaskRefSchema),
  appOnlyTaskCount: z21.number().int().nonnegative(),
  /** First run only: tasks ticked in the app but not on main. Capped at 50. */
  ticksOnlyInApp: z21.array(TaskRefSchema),
  ticksOnlyInAppCount: z21.number().int().nonnegative(),
  /** Lines only in the app and only on main (first run). */
  appOnlyLines: z21.number().int().nonnegative(),
  masterOnlyLines: z21.number().int().nonnegative(),
  /** The snapshot of the app's previous text, when one was taken. */
  snapshotId: z21.number().int().nullable(),
  /** The app's roadmap version after the pull. */
  appVersion: z21.number().int().nonnegative()
});
var RoadmapPushRequestSchema = z21.object({
  /** Show what would be sent and write nothing. */
  dryRun: z21.boolean().optional()
});
var RoadmapPushResultSchema = z21.object({
  mode: z21.enum(["push", "nothing"]),
  /** False for a dry run. */
  applied: z21.boolean(),
  /** Main commit the push was built on. */
  commit: z21.string(),
  /** The app's edits being sent (the merge log's `to-file` entries). */
  edits: z21.array(MergeEntrySchema),
  /** A short `+`/`-` preview of main against the new file, capped. */
  diffPreview: z21.array(z21.string()),
  /** The pull request opened or updated; null for a dry run or when there was nothing to push. */
  prNumber: z21.number().int().nullable(),
  prUrl: z21.string().nullable()
});

// src/roadmap-inbox.schema.ts
import { z as z22 } from "zod";
var RoadmapInboxItemSchema = z22.object({
  id: z22.number().int(),
  issueNumber: z22.number().int(),
  title: z22.string(),
  body: z22.string(),
  /** Idea, Task or Fix when the issue says so; otherwise null. */
  kind: z22.string().nullable(),
  url: z22.string(),
  status: z22.enum(["new", "promoted", "dismissed"]),
  issueCreatedAt: z22.iso.datetime(),
  handledAt: z22.iso.datetime().nullable(),
  handledBy: z22.string().nullable()
});
var RoadmapInboxSchema = z22.object({
  items: z22.array(RoadmapInboxItemSchema),
  /** False when no GitHub token is set, so nothing can be fetched. */
  configured: z22.boolean()
});
var RoadmapInboxRefreshSchema = z22.object({
  added: z22.number().int().nonnegative(),
  /** Items that were new here but have since been closed on GitHub, now marked dismissed. */
  closedOnGithub: z22.number().int().nonnegative()
});
var RoadmapInboxPromoteSchema = z22.object({
  sectionLine: z22.number().int().nonnegative(),
  text: z22.string().trim().min(1).max(500).refine((t) => !/[\r\n]/.test(t), "Task text must be one line"),
  version: z22.number().int().nonnegative()
});

// src/roadmap-sync.ts
function absorbFile(base, file) {
  return mergeRoadmap(base, file, base).forApp;
}
var keyOf = (text4) => text4.toLowerCase().replace(/[^a-z0-9]/g, "");
var HEAD = 48;
var MIN_HEAD = 24;
function flatten(tasks, into) {
  for (const task of tasks) {
    into.push({ text: task.text, checked: task.checked });
    flatten(task.children, into);
  }
}
function tasksBySection(markdown) {
  const out = /* @__PURE__ */ new Map();
  for (const section of parseRoadmap(markdown)) {
    const list2 = out.get(section.key) ?? [];
    flatten(section.tasks, list2);
    out.set(section.key, list2);
  }
  return out;
}
function findAppOnlyTasks(app, master) {
  const mine = tasksBySection(app);
  const theirs = tasksBySection(master);
  const result = { appOnly: [], ticksOnlyInApp: [] };
  for (const [section, tasks] of mine) {
    const remote = theirs.get(section) ?? [];
    const full = /* @__PURE__ */ new Map();
    const head = /* @__PURE__ */ new Map();
    for (const task of remote) {
      const key = keyOf(task.text);
      if (!full.has(key)) full.set(key, task);
      if (key.length >= MIN_HEAD && !head.has(key.slice(0, HEAD))) head.set(key.slice(0, HEAD), task);
    }
    for (const task of tasks) {
      const key = keyOf(task.text);
      const match = full.get(key) ?? (key.length >= MIN_HEAD ? head.get(key.slice(0, HEAD)) : void 0);
      if (!match) result.appOnly.push({ section, title: task.text, checked: task.checked });
      else if (task.checked && !match.checked) result.ticksOnlyInApp.push({ section, title: task.text, checked: true });
    }
  }
  return result;
}

// src/roadmap-scope.schema.ts
import { z as z23 } from "zod";
var ROADMAP_SCOPE_FILES = [
  { key: "features", path: "docs/roadmap/features.md", required: true },
  { key: "fixes", path: "docs/roadmap/fixes.md", required: true },
  { key: "ops", path: "docs/roadmap/ops.md", required: true },
  { key: "decisions", path: "docs/roadmap/decisions.md", required: true },
  { key: "now", path: "docs/NOW.md", required: false }
];
var RoadmapScopeKeySchema = z23.enum(["features", "fixes", "ops"]);
var RoadmapScopeTaskSchema = z23.object({
  checked: z23.boolean(),
  text: z23.string(),
  /** 0 for a top-level subtask, 1 for one nested under it, and so on. */
  depth: z23.number().int().nonnegative()
});
var RoadmapScopeItemSchema = z23.object({
  id: z23.string(),
  scope: RoadmapScopeKeySchema,
  title: z23.string(),
  priority: z23.enum(["P0", "P1", "P2", "P3"]),
  effort: z23.enum(["S", "M", "L", "XL"]),
  status: z23.enum(["idea", "planned", "next", "doing", "done", "dropped"]),
  after: z23.array(z23.string()),
  flags: z23.array(z23.string()),
  /** Commit the evidence was last checked at, null when never verified. */
  verified: z23.string().nullable(),
  /** Number in an older numbering, for example `1.8`. */
  was: z23.string().nullable(),
  evidence: z23.array(z23.string()),
  spec: z23.string().nullable(),
  deadline: z23.string().nullable(),
  /** Prose lines of the block that are not metadata or subtasks. */
  body: z23.string(),
  tasks: z23.array(RoadmapScopeTaskSchema)
});
var RoadmapScopeDoneSchema = z23.object({
  id: z23.string(),
  scope: RoadmapScopeKeySchema,
  text: z23.string()
});
var RoadmapScopeDecisionSchema = z23.object({
  id: z23.string(),
  /** Open decisions have a title; settled ones carry their whole line in `text`. */
  title: z23.string(),
  settled: z23.boolean(),
  default: z23.string().nullable(),
  blocks: z23.string().nullable(),
  text: z23.string()
});
var RoadmapScopeViewSchema = z23.object({
  items: z23.array(RoadmapScopeItemSchema),
  done: z23.array(RoadmapScopeDoneSchema),
  decisions: z23.array(RoadmapScopeDecisionSchema),
  /** The generated "what next" page, verbatim, or null. */
  now: z23.string().nullable()
});
var RoadmapScopeSchema = z23.object({
  /** True when ROADMAP_SOURCE=scope on the API. */
  enabled: z23.boolean(),
  /** True when a token is configured and a roadmap repository is named. */
  configured: z23.boolean(),
  /** Nothing has been pulled yet. */
  empty: z23.boolean(),
  repo: z23.string().nullable(),
  branch: z23.string().nullable(),
  commit: z23.string().nullable(),
  version: z23.number().int().nonnegative(),
  syncedAt: z23.iso.datetime().nullable(),
  syncedBy: z23.string().nullable(),
  view: RoadmapScopeViewSchema
});
var RoadmapScopeRefreshSchema = z23.object({
  /** False when the repository already matched what is stored. */
  changed: z23.boolean(),
  commit: z23.string(),
  version: z23.number().int().nonnegative(),
  items: z23.number().int().nonnegative(),
  decisions: z23.number().int().nonnegative()
});

// src/roadmap-scope.ts
var MARK = /^<!--roadmap-file:(.+)-->$/;
function bundleScopeFiles(files) {
  return files.map((f) => `<!--roadmap-file:${f.path}-->
${f.content.replace(/\r\n/g, "\n").replace(/\n*$/, "\n")}`).join("");
}
function splitScopeBundle(bundle) {
  const out = /* @__PURE__ */ new Map();
  let path = null;
  let buf = [];
  const flush = () => {
    if (path) out.set(path, buf.join("\n"));
  };
  for (const line of bundle.split("\n")) {
    const m = MARK.exec(line);
    if (m) {
      flush();
      path = m[1] ?? null;
      buf = [];
    } else buf.push(line);
  }
  flush();
  return out;
}
var META = /^`([^`]+)`(?: · verified `([^`]+)` \(([\d-]+)\))?/;
var TASK = /^(\s*)- \[( |x|X)\] (.*)$/;
var PRIORITY = /^P[0-3]$/;
var EFFORT = /^(S|M|L|XL)$/;
var STATUS = /^(idea|planned|next|doing|done|dropped)$/;
var field = (parts, name) => {
  const hit = parts.find((p) => p.startsWith(`${name}:`));
  const value = hit?.slice(name.length + 1).trim();
  return value && value !== "none" ? value : null;
};
var list = (value) => value ? value.split(/[,\s]+/).filter(Boolean) : [];
function parseScopeFile(scope, markdown) {
  const text4 = markdown.replace(/\r\n/g, "\n");
  const [open = "", doneText = ""] = text4.split(/^## Done\s*$/m);
  const items = [];
  for (const block of open.split(/^### /m).slice(1)) {
    const lines = block.split("\n");
    const head = /^([FBO]-\d+) · (.+)$/.exec(lines[0] ?? "");
    const metaLine = lines.find((l) => l.startsWith("`"));
    const meta = metaLine ? META.exec(metaLine) : null;
    if (!head || !meta) continue;
    const parts = (meta[1] ?? "").split(" \xB7 ").map((s) => s.trim());
    const [priority = "", effort = "", status = ""] = parts;
    if (!PRIORITY.test(priority) || !EFFORT.test(effort) || !STATUS.test(status)) continue;
    const tasks = [];
    const prose = [];
    for (const l of lines.slice(1)) {
      const t = TASK.exec(l);
      if (t) tasks.push({ checked: t[2] !== " ", text: t[3] ?? "", depth: Math.floor((t[1] ?? "").length / 2) });
      else if (l !== metaLine && !/^(Evidence|Was|Spec|Deadline|fp|group):/.test(l)) prose.push(l);
    }
    const line = (name) => lines.find((l) => l.startsWith(`${name}:`))?.slice(name.length + 1).trim() ?? null;
    items.push({
      id: head[1] ?? "",
      scope,
      title: head[2] ?? "",
      priority,
      effort,
      status,
      after: list(field(parts, "after")),
      flags: (field(parts, "flags") ?? "").split(",").map((f) => f.trim()).filter(Boolean),
      verified: meta[2] ?? null,
      was: line("Was"),
      evidence: [...(line("Evidence") ?? "").matchAll(/`([^`]+)`/g)].map((m) => m[1] ?? ""),
      spec: line("Spec")?.replace(/^`|`$/g, "") ?? null,
      deadline: line("Deadline"),
      body: prose.join("\n").trim(),
      tasks
    });
  }
  const done = doneText.split("\n").map((l) => /^- ([FBO]-\d+)\b\s*·?\s*(.*)$/.exec(l)).filter((m) => m !== null).map((m) => ({ id: m[1] ?? "", scope, text: m[2] ?? "" }));
  return { items, done };
}
function parseDecisions(markdown) {
  const text4 = markdown.replace(/\r\n/g, "\n");
  const [open = "", settled = ""] = text4.split(/^## Settled\s*$/m);
  const out = [];
  for (const block of open.split(/^### /m).slice(1)) {
    const head = /^(D-\d+) · (.+)$/m.exec(block);
    if (!head) continue;
    const grab = (name) => new RegExp(`${name}: ([^\\n]*?)(?:\\.(?=\\s|$)|$)`, "m").exec(block)?.[1]?.trim() ?? null;
    const title = head[2] ?? "";
    out.push({ id: head[1] ?? "", title, settled: false, default: grab("Default"), blocks: grab("Blocks"), text: title });
  }
  for (const l of settled.split("\n")) {
    const m = /^- (D-\d+) · (.*)$/.exec(l);
    if (!m) continue;
    const text5 = m[2] ?? "";
    out.push({ id: m[1] ?? "", title: text5.split(":")[0] ?? text5, settled: true, default: null, blocks: null, text: text5 });
  }
  return out;
}
var SCOPES = ["features", "fixes", "ops"];
function parseScopeBundle(bundle) {
  const files = splitScopeBundle(bundle);
  const path = (key) => ROADMAP_SCOPE_FILES.find((f) => f.key === key)?.path ?? "";
  const items = [];
  const done = [];
  for (const scope of SCOPES) {
    const parsed = parseScopeFile(scope, files.get(path(scope)) ?? "");
    items.push(...parsed.items);
    done.push(...parsed.done);
  }
  return {
    items,
    done,
    decisions: parseDecisions(files.get(path("decisions")) ?? ""),
    now: files.get(path("now")) ?? null
  };
}
var EMPTY_SCOPE_VIEW = { items: [], done: [], decisions: [], now: null };

// src/roadmap-queue.schema.ts
import { z as z24 } from "zod";
var RoadmapQueueSourceSchema = z24.enum(["phone", "web"]);
var ROADMAP_QUEUE_MAX_TEXT = 500;
var RoadmapQueueRequestSchema = z24.object({
  text: z24.string().trim().min(1, "Note is required").max(ROADMAP_QUEUE_MAX_TEXT * 2)
});
var RoadmapQueueEntrySchema = z24.object({
  id: z24.number().int().positive(),
  text: z24.string(),
  source: RoadmapQueueSourceSchema,
  /** `new` until a laptop session has filed it into docs/INBOX.md, then `filed`. */
  status: z24.enum(["new", "filed"]),
  /** The INBOX line this note becomes: `- YYYY-MM-DD (source): text`. */
  line: z24.string(),
  createdAt: z24.iso.datetime(),
  filedAt: z24.iso.datetime().nullable()
});
var RoadmapQueueListSchema = z24.object({
  entries: z24.array(RoadmapQueueEntrySchema)
});
var RoadmapQueueAppendedSchema = z24.object({
  id: z24.number().int().positive(),
  line: z24.string()
});
var RoadmapQueueFiledRequestSchema = z24.object({
  ids: z24.array(z24.number().int().positive()).min(1).max(200)
});
var RoadmapQueueFiledResultSchema = z24.object({
  filed: z24.number().int().nonnegative()
});

// src/design-md.ts
var unquote = (value) => value.trim().replace(/^"(.*)"$/s, "$1").replace(/\\"/g, '"');
function splitDocSections(markdown) {
  const sections = [];
  let current = null;
  let inFence = false;
  for (const line of markdown.replace(/\r\n/g, "\n").split("\n")) {
    if (line.trimStart().startsWith("```")) inFence = !inFence;
    const heading = inFence ? null : /^## (.+)$/.exec(line);
    if (heading) {
      if (current) sections.push({ title: current.title, body: current.lines.join("\n").trim() });
      current = { title: heading[1].trim(), lines: [] };
    } else current?.lines.push(line);
  }
  if (current) sections.push({ title: current.title, body: current.lines.join("\n").trim() });
  return sections;
}
function parseFrontMatter(raw) {
  const text4 = raw.replace(/^﻿/, "").replace(/\r\n/g, "\n");
  const match = /^---\n([\s\S]*?)\n---\n?/.exec(text4);
  if (!match) return { data: {}, rest: text4 };
  const data = {};
  let top = null;
  let sub = null;
  for (const line of match[1].split("\n")) {
    if (!line.trim()) continue;
    const indent = line.length - line.trimStart().length;
    const pair = /^\s*([^:]+):\s*(.*)$/.exec(line);
    if (!pair) continue;
    const key = pair[1].trim();
    const value = pair[2];
    if (indent === 0) {
      top = key;
      sub = null;
      if (value) data[key] = unquote(value);
      else data[key] = {};
    } else if (top && typeof data[top] === "object") {
      const group2 = data[top];
      if (indent <= 2) {
        if (value) group2[key] = unquote(value);
        else {
          group2[key] = {};
          sub = key;
        }
      } else if (sub && typeof group2[sub] === "object") {
        group2[sub][key] = unquote(value);
      }
    }
  }
  return { data, rest: text4.slice(match[0].length) };
}
var flat = (value) => typeof value === "object" && value ? Object.fromEntries(Object.entries(value).filter(([, v]) => typeof v === "string")) : {};
var nested = (value) => typeof value === "object" && value ? Object.fromEntries(Object.entries(value).filter(([, v]) => typeof v === "object")) : {};
function listItems(body, heading) {
  const start = body.search(heading);
  if (start < 0) return [];
  const after = body.slice(start).split("\n").slice(1);
  const items = [];
  for (const line of after) {
    if (/^###? /.test(line)) break;
    const bullet = /^- (.+)$/.exec(line);
    if (bullet) items.push(bullet[1]);
    else if (items.length && line.startsWith("  ") && line.trim()) items[items.length - 1] += ` ${line.trim()}`;
  }
  return items;
}
function parseDesignDoc(markdown) {
  const { data, rest } = parseFrontMatter(markdown);
  const prose = rest.replace(/^# .+\n/, "");
  const sections = splitDocSections(prose);
  const rules = [];
  for (const match of prose.matchAll(/\*\*(The [^*]+? Rule)\.\*\*\s+([^\n]+)/g)) rules.push({ name: match[1], text: match[2] });
  const dosSection = sections.find((s) => /^Do's and Don'ts/i.test(s.title))?.body ?? "";
  return {
    name: typeof data.name === "string" ? data.name : "Design system",
    description: typeof data.description === "string" ? data.description : "",
    tokens: {
      colors: flat(data.colors),
      typography: nested(data.typography),
      rounded: flat(data.rounded),
      spacing: flat(data.spacing),
      components: nested(data.components)
    },
    sections,
    rules,
    dos: listItems(dosSection, /^### Do:/m),
    donts: listItems(dosSection, /^### Don't:/m)
  };
}

// src/stocktake.ts
function computeVariance(qtyCalculated, countedNormal, countedCustomer, counted) {
  if (!counted) return null;
  return qtyCalculated - ((countedNormal ?? 0) + (countedCustomer ?? 0));
}
function totalCounted(countedNormal, countedCustomer) {
  return (countedNormal ?? 0) + (countedCustomer ?? 0);
}
function parseTsv(text4) {
  const rows = [];
  let row = [];
  let cell2 = "";
  let quoted = false;
  const src = text4.replace(/\r\n?/g, "\n");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell2 += '"';
          i++;
        } else quoted = false;
      } else cell2 += ch;
    } else if (ch === '"' && cell2 === "") quoted = true;
    else if (ch === "	") {
      row.push(cell2);
      cell2 = "";
    } else if (ch === "\n") {
      row.push(cell2);
      cell2 = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else cell2 += ch;
  }
  row.push(cell2);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}
function parseQuantity(raw) {
  if (raw === void 0) return null;
  const cleaned = raw.trim().replace(/[,\s]/g, "");
  if (cleaned === "") return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}
function headerIndex(header) {
  const map = /* @__PURE__ */ new Map();
  header.forEach((h, i) => {
    const key = h.trim().toLowerCase();
    if (key && !map.has(key)) map.set(key, i);
  });
  return map;
}
function parseJournalPaste(text4) {
  const table = parseTsv(text4);
  const issues = [];
  if (table.length === 0) return { rows: [], issues: [{ row: 0, message: "Nothing to import." }] };
  const idx = headerIndex(table[0] ?? []);
  const col = (name) => idx.get(name.toLowerCase());
  const missing = ["Item No.", "Location Code", "Qty. (Calculated)"].filter((h) => col(h) === void 0);
  if (missing.length > 0) {
    return { rows: [], issues: [{ row: 1, message: `Missing column(s): ${missing.join(", ")}.` }] };
  }
  const cell2 = (r, name) => {
    const i = col(name);
    return i === void 0 ? "" : (r[i] ?? "").trim();
  };
  const rows = [];
  const seen = /* @__PURE__ */ new Set();
  table.slice(1).forEach((r, n) => {
    const rowNo = n + 2;
    const itemNo = cell2(r, "Item No.");
    const locationCode = cell2(r, "Location Code");
    const qty = parseQuantity(cell2(r, "Qty. (Calculated)"));
    if (!itemNo) return issues.push({ row: rowNo, message: "Item No. is blank." });
    if (!locationCode) return issues.push({ row: rowNo, message: `Item ${itemNo}: Location Code is blank.` });
    if (qty === null || !Number.isInteger(qty)) {
      return issues.push({ row: rowNo, message: `Item ${itemNo}: Qty. (Calculated) is not a whole number.` });
    }
    const key = `${itemNo}|${locationCode}`;
    if (seen.has(key)) return issues.push({ row: rowNo, message: `Item ${itemNo} at ${locationCode} appears twice.` });
    seen.add(key);
    rows.push({
      itemNo,
      description: cell2(r, "Description") || cell2(r, "ItemDescription"),
      locationCode,
      qtyCalculated: qty,
      batchName: cell2(r, "Batch Name") || null,
      documentNo: cell2(r, "Document No.") || null,
      entryType: cell2(r, "Entry Type") || null,
      unitAmount: parseQuantity(cell2(r, "Unit Amount")),
      unitCost: parseQuantity(cell2(r, "Unit Cost"))
    });
  });
  return { rows, issues };
}
function normalizeSerial(raw) {
  return raw.trim().toUpperCase().replace(/\s+/g, "").replace(/^(\d+)\.0+$/, "$1");
}
function splitSerials(text4) {
  return text4.split(/[,;\t\n\r]+/).map(normalizeSerial).filter((s) => s !== "" && s !== "N/A" && s !== "NA" && s !== "-");
}
function duplicatesOf(list2) {
  const seen = /* @__PURE__ */ new Set();
  const dup = /* @__PURE__ */ new Set();
  for (const s of list2) (seen.has(s) ? dup : seen).add(s);
  return [...dup].sort();
}
function compareSerials(expectedRaw, foundRaw) {
  const expected = expectedRaw.map(normalizeSerial).filter(Boolean);
  const found = foundRaw.map(normalizeSerial).filter(Boolean);
  const exp = new Set(expected);
  const fnd = new Set(found);
  return {
    matched: [...fnd].filter((s) => exp.has(s)).sort(),
    missing: [...exp].filter((s) => !fnd.has(s)).sort(),
    unexpected: [...fnd].filter((s) => !exp.has(s)).sort(),
    duplicatesFound: duplicatesOf(found),
    duplicatesExpected: duplicatesOf(expected)
  };
}
function parseTrackingPaste(text4) {
  const table = parseTsv(text4);
  const issues = [];
  if (table.length === 0) return { entries: [], issues: [{ row: 0, message: "Nothing to import." }] };
  const idx = headerIndex(table[0] ?? []);
  const need = ["Item No.", "Location Code", "Serial No.", "Remaining Quantity"];
  const missing = need.filter((h) => !idx.has(h.toLowerCase()));
  if (missing.length > 0) {
    return { entries: [], issues: [{ row: 1, message: `Missing column(s): ${missing.join(", ")}.` }] };
  }
  const get = (r, h) => (r[idx.get(h.toLowerCase()) ?? -1] ?? "").trim();
  const entries = [];
  table.slice(1).forEach((r, n) => {
    const remaining = parseQuantity(get(r, "Remaining Quantity"));
    const itemNo = get(r, "Item No.");
    if (!itemNo) return issues.push({ row: n + 2, message: "Item No. is blank." });
    if (remaining === null) return issues.push({ row: n + 2, message: `Item ${itemNo}: Remaining Quantity is not a number.` });
    entries.push({
      itemNo,
      locationCode: get(r, "Location Code"),
      // A blank serial is kept as an empty string; it is a recorded fact, not a reason to drop the row.
      serialNo: normalizeSerial(get(r, "Serial No.")),
      remainingQuantity: remaining,
      entryNo: idx.has("entry no.") ? get(r, "Entry No.") || null : null
    });
  });
  return { entries, issues };
}
function onHandSerials(entries, itemNo, locationCode) {
  return entries.filter((e) => e.itemNo === itemNo && e.locationCode === locationCode && e.remainingQuantity > 0 && e.serialNo !== "").map((e) => e.serialNo);
}
function parseWeightGrams(description) {
  const d = description.toLowerCase();
  const frac = d.match(/(\d+)\s*\/\s*(\d+)\s*oz/);
  if (frac) return Number(frac[1]) / Number(frac[2]) * GRAMS_PER_TROY_OUNCE;
  const m = d.match(/(\d+(?:\.\d+)?)\s*(kg|g|oz)\b/);
  if (!m) return null;
  const n = Number(m[1]);
  if (m[2] === "kg") return n * 1e3;
  if (m[2] === "oz") return n * GRAMS_PER_TROY_OUNCE;
  return n;
}
function parseMetal(description) {
  const d = description.toLowerCase();
  const found = ["GOLD", "SILVER", "PLATINUM", "PALLADIUM"].filter((m) => d.split(/[^a-z]+/).includes(m.toLowerCase()));
  return found.length === 1 ? found[0] ?? null : null;
}
function suggestProductForBcItem(description, products) {
  const grams = parseWeightGrams(description);
  if (grams === null) return { status: "NONE" };
  const wantsBar = /\bbar\b/i.test(description);
  const wantsCoin = /\bcoin\b/i.test(description);
  const metal = parseMetal(description);
  const hits = products.filter((p) => {
    if (metal && p.metalType && p.metalType !== metal) return false;
    if (Math.abs(p.weight - grams) > Math.max(0.05, grams * 5e-3)) return false;
    if (wantsBar && p.category === "COIN") return false;
    if (wantsCoin && p.category === "BAR") return false;
    return true;
  });
  if (hits.length === 0) return { status: "NONE" };
  if (hits.length === 1) return { status: "SUGGESTED", productId: hits[0]?.id ?? 0 };
  const skip = /* @__PURE__ */ new Set(["mixed", "years", "year", "coin", "coins", "bars", "bar", "gold", "silver", "platinum", "palladium"]);
  const words2 = (s) => s.toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 4 && !skip.has(w));
  const wanted = words2(description);
  const score = (p) => {
    const have = new Set(words2(p.name));
    return wanted.filter((w) => have.has(w)).length;
  };
  const best = Math.max(...hits.map(score));
  const narrowed = best > 0 ? hits.filter((p) => score(p) === best) : hits;
  if (narrowed.length === 1) return { status: "SUGGESTED", productId: narrowed[0]?.id ?? 0 };
  return { status: "AMBIGUOUS", productIds: narrowed.map((p) => p.id) };
}
function summarizeLines(lines) {
  let counted = 0;
  let withVariance = 0;
  let netVariance = 0;
  for (const l of lines) {
    const v = computeVariance(l.qtyCalculated, l.countedNormal, l.countedCustomer, l.counted);
    if (v === null) continue;
    counted++;
    if (v !== 0) withVariance++;
    netVariance += v;
  }
  return { lines: lines.length, counted, uncounted: lines.length - counted, withVariance, netVariance };
}
var JOURNAL_EXPORT_HEADERS = [
  "Batch Name",
  "Posting Date",
  "Entry Type",
  "Document No.",
  "Item No.",
  "Description",
  "Location Code",
  "Salespers./Purch. Code",
  "Qty. (Calculated)",
  "Quantity Counted (normal Safe)",
  "Quantity Counted (customer Safe with sale after 1 Sept)",
  "Variance",
  "Reason for Variance",
  "Serial Numbers Checked (if applicable) (Yes/No/N/A)",
  "Note any serial number discrepancies",
  "Qty. (Phys. Inventory)",
  "Quantity",
  "Unit Amount",
  "Amount",
  "Unit Cost",
  "Applies-to Entry",
  "ItemDescription"
];
var SERIALS_LABEL = { YES: "Yes", NO: "No", NA: "N/A" };
function buildJournalExportRows(lines, postingDate) {
  return lines.map((l) => {
    const variance = computeVariance(l.qtyCalculated, l.countedNormal, l.countedCustomer, l.counted);
    const phys = l.counted ? totalCounted(l.countedNormal, l.countedCustomer) : l.qtyCalculated;
    return [
      l.batchName ?? "",
      postingDate ?? "",
      l.entryType ?? "",
      l.documentNo ?? "",
      l.itemNo,
      l.description,
      l.locationCode,
      "",
      l.qtyCalculated,
      l.countedNormal ?? "",
      l.countedCustomer ?? "",
      variance ?? "",
      l.reason ?? "",
      l.serialsChecked ? SERIALS_LABEL[l.serialsChecked] : "",
      l.serialNote ?? "",
      phys,
      l.counted ? phys - l.qtyCalculated : "",
      l.unitAmount ?? "",
      "",
      l.unitCost ?? "",
      "",
      l.description
    ];
  });
}
var DISCREPANCY_ISSUE_TYPES = ["QUANTITY", "LOCATION", "SERIAL", "PAID_NOT_COLLECTED", "OTHER"];
var ISSUE_TYPE_LABELS = {
  QUANTITY: "Quantity",
  LOCATION: "Location",
  SERIAL: "Serial Number",
  PAID_NOT_COLLECTED: "Paid-but-not-collected",
  OTHER: "Other"
};
var REGISTER_EXPORT_HEADERS = [
  "Item No.",
  "Description",
  "Issue Type",
  "BC Shows",
  "Physical Count / Found",
  "Serial No.",
  "Action / Notes",
  "Resolved"
];
function buildRegisterExportRows(entries) {
  return entries.map((e) => [
    e.itemNo ?? "",
    e.description,
    ISSUE_TYPE_LABELS[e.issueType],
    e.bcShows,
    e.physicalFound,
    e.serialNo ?? "",
    e.action,
    e.resolved ? "Yes" : "No"
  ]);
}
function toCsv(headers, rows) {
  const esc = (v) => {
    let s = String(v);
    if (typeof v === "string" && /^[=+\-@\t\r]/.test(s) && Number.isNaN(Number(s))) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))].join("\r\n");
}

// src/stocktake.schema.ts
import { z as z25 } from "zod";

// src/stocktake-physical.ts
var STOCK_METALS = ["GOLD", "SILVER", "PGM"];
var BAR_STATUSES = ["UNCONFIRMED", "CONFIRMED", "NEW", "GONE"];
function indexOf(header) {
  const m = /* @__PURE__ */ new Map();
  header.forEach((h, i) => {
    const k = h.trim().toLowerCase();
    if (k && !m.has(k)) m.set(k, i);
  });
  return m;
}
var NO_VALUE = /* @__PURE__ */ new Set(["", "n/a", "na", "-", "none"]);
var clean = (v) => {
  const t = (v ?? "").trim();
  return NO_VALUE.has(t.toLowerCase()) ? null : t;
};
function parseBarsPaste(text4) {
  const table = parseTsv(text4);
  const issues = [];
  const header = table[0];
  if (!header) return { rows: [], issues: [{ row: 0, message: "Nothing to import." }] };
  const idx = indexOf(header);
  const weightCol = idx.get("weight") ?? idx.get("weight/product") ?? idx.get("product");
  if (weightCol === void 0 || !idx.has("branch")) {
    return { rows: [], issues: [{ row: 1, message: "Needs at least a Branch and a Weight column." }] };
  }
  const get = (r, name) => idx.has(name) ? r[idx.get(name) ?? -1] : void 0;
  const rows = [];
  table.slice(1).forEach((r, n) => {
    const branch = clean(get(r, "branch"));
    const weight = clean(r[weightCol]);
    if (!branch && !weight) return;
    if (!branch) return issues.push({ row: n + 2, message: "Branch is blank." });
    if (!weight) return issues.push({ row: n + 2, message: "Weight is blank." });
    let refinery = clean(get(r, "refinery"));
    let serialRaw = clean(get(r, "serial"));
    if (serialRaw && !refinery && serialRaw.includes(":")) {
      const [maker, ...rest] = serialRaw.split(":");
      refinery = clean(maker);
      serialRaw = clean(rest.join(":"));
    }
    const serial = serialRaw ? normalizeSerial(serialRaw) : null;
    rows.push({
      locationCode: branch.toUpperCase(),
      weightLabel: weight,
      refinery,
      serial: serial || null,
      grams: parseQuantity(get(r, "gram") ?? get(r, "grams")),
      details: clean(get(r, "details"))
    });
  });
  return { rows, issues };
}
function parseCoinsPaste(text4) {
  const table = parseTsv(text4);
  const issues = [];
  const header = table[0];
  if (!header) return { rows: [], issues: [{ row: 0, message: "Nothing to import." }] };
  const idx = indexOf(header);
  const itemCol = idx.get("item") ?? idx.get("product") ?? idx.get("weight");
  const qtyCol = idx.get("quantity") ?? idx.get("qty") ?? idx.get("oct") ?? idx.get("sept");
  if (itemCol === void 0 || qtyCol === void 0) {
    return { rows: [], issues: [{ row: 1, message: "Needs an Item column and a Quantity column." }] };
  }
  const branchCol = idx.get("branch");
  const seen = /* @__PURE__ */ new Set();
  const rows = [];
  table.slice(1).forEach((r, n) => {
    const item = (r[itemCol] ?? "").trim();
    if (!item) return;
    const qty = parseQuantity(r[qtyCol]);
    if (qty === null || !Number.isInteger(qty) || qty < 0) {
      return issues.push({ row: n + 2, message: `${item}: quantity is not a whole number.` });
    }
    const loc = branchCol === void 0 ? "" : (r[branchCol] ?? "").trim().toUpperCase();
    const key = `${loc}|${item.toLowerCase()}`;
    if (seen.has(key)) return issues.push({ row: n + 2, message: `${item} appears twice.` });
    seen.add(key);
    rows.push({ locationCode: loc, item, quantity: qty });
  });
  return { rows, issues };
}
function findDuplicateSerials(bars) {
  const by = /* @__PURE__ */ new Map();
  for (const b of bars) {
    if (!b.serial || b.status === "GONE") continue;
    by.set(b.serial, [...by.get(b.serial) ?? [], b.id]);
  }
  for (const [k, ids] of by) if (ids.length < 2) by.delete(k);
  return by;
}
function summarizeBars(bars) {
  const s = { total: 0, confirmed: 0, added: 0, gone: 0, unconfirmed: 0, withoutSerial: 0 };
  for (const b of bars) {
    if (b.status === "GONE") {
      s.gone++;
      continue;
    }
    s.total++;
    if (b.status === "CONFIRMED") s.confirmed++;
    else if (b.status === "NEW") s.added++;
    else s.unconfirmed++;
    if (!b.serial) s.withoutSerial++;
  }
  return s;
}
function isClosingBar(status) {
  return status === "CONFIRMED" || status === "NEW";
}
function planBarImport(existing, incoming) {
  const liveSerials = new Set(existing.filter((b) => b.serial && b.status !== "GONE").map((b) => b.serial));
  const key = (b) => `${b.locationCode}|${b.weightLabel.toLowerCase()}|${(b.refinery ?? "").toLowerCase()}`;
  const unnumbered = /* @__PURE__ */ new Map();
  for (const b of existing) {
    if (!b.serial && b.status !== "GONE") unnumbered.set(key(b), (unnumbered.get(key(b)) ?? 0) + 1);
  }
  const toAdd = [];
  let skipped = 0;
  for (const row of incoming) {
    if (row.serial) {
      if (liveSerials.has(row.serial)) {
        skipped++;
        continue;
      }
      liveSerials.add(row.serial);
      toAdd.push(row);
      continue;
    }
    const left = unnumbered.get(key(row)) ?? 0;
    if (left > 0) {
      unnumbered.set(key(row), left - 1);
      skipped++;
    } else toAdd.push(row);
  }
  return { toAdd, skipped };
}
var BAR_EXPORT_HEADERS = ["Metal", "Branch", "Weight", "Refinery", "Serial", "Gram", "Status", "Details"];
var BAR_STATUS_TEXT = {
  UNCONFIRMED: "Not seen",
  CONFIRMED: "Confirmed",
  NEW: "Found (new)",
  GONE: "Gone"
};
function buildBarExportRows(bars) {
  return bars.map((b) => [b.metal, b.locationCode, b.weightLabel, b.refinery ?? "", b.serial ?? "", b.grams ?? "", BAR_STATUS_TEXT[b.status], b.details ?? ""]);
}
var COIN_EXPORT_HEADERS = ["Metal", "Branch", "Item", "Last count", "Counted now", "Change", "Details"];
function buildCoinExportRows(coins) {
  return coins.map((c) => [
    c.metal,
    c.locationCode,
    c.item,
    c.previousQty ?? "",
    c.countedQty ?? "",
    c.previousQty !== null && c.countedQty !== null ? c.countedQty - c.previousQty : "",
    c.details ?? ""
  ]);
}

// src/stocktake.schema.ts
var StocktakeStatusEnum = z25.enum(["DRAFT", "COUNTING", "RECONCILING", "FINALISED"]);
var DiscrepancyIssueTypeEnum = z25.enum(DISCREPANCY_ISSUE_TYPES);
var SerialsCheckedEnum = z25.enum(["YES", "NO", "NA"]);
var dateOnly = z25.iso.date();
var CreateStocktakeRequestSchema = z25.object({
  name: z25.string().trim().min(1, "Name is required").max(120),
  /** The day stock was physically counted. */
  countDate: dateOnly,
  /** The month-end position the count is reconciled to (may differ from countDate). */
  cutoffDate: dateOnly,
  stocktakeLead: z25.string().trim().max(120).optional(),
  secondChecker: z25.string().trim().max(120).optional()
});
var UpdateStocktakeRequestSchema = z25.object({
  status: StocktakeStatusEnum.optional(),
  stocktakeLead: z25.string().trim().max(120).nullable().optional(),
  secondChecker: z25.string().trim().max(120).nullable().optional(),
  notes: z25.string().max(2e3).nullable().optional()
});
var ImportJournalRequestSchema = z25.object({
  text: z25.string().min(1).max(2e6)
});
var count = z25.number().int().min(0).max(1e6);
var UpdateStocktakeLineRequestSchema = z25.object({
  countedNormal: count.nullable().optional(),
  countedCustomer: count.nullable().optional(),
  counted: z25.boolean().optional(),
  reason: z25.string().max(1e3).nullable().optional(),
  serialsChecked: SerialsCheckedEnum.nullable().optional(),
  serialNote: z25.string().max(2e3).nullable().optional()
});
var StocktakeLineSchema = z25.object({
  id: z25.number(),
  itemNo: z25.string(),
  description: z25.string(),
  locationCode: z25.string(),
  qtyCalculated: z25.number(),
  countedNormal: z25.number().nullable(),
  countedCustomer: z25.number().nullable(),
  counted: z25.boolean(),
  /** Qty. (Calculated) minus the counts; null until the line is counted. */
  variance: z25.number().nullable(),
  reason: z25.string().nullable(),
  serialsChecked: SerialsCheckedEnum.nullable(),
  serialNote: z25.string().nullable(),
  batchName: z25.string().nullable(),
  documentNo: z25.string().nullable(),
  entryType: z25.string().nullable(),
  unitAmount: z25.number().nullable(),
  unitCost: z25.number().nullable()
});
var CreateDiscrepancyRequestSchema = z25.object({
  itemNo: z25.string().trim().max(40).nullable().optional(),
  description: z25.string().trim().min(1).max(300),
  issueType: DiscrepancyIssueTypeEnum,
  bcShows: z25.string().trim().max(500).default(""),
  physicalFound: z25.string().trim().max(500).default(""),
  serialNo: z25.string().trim().max(80).nullable().optional(),
  action: z25.string().trim().max(2e3).default("")
});
var UpdateDiscrepancyRequestSchema = z25.object({
  bcShows: z25.string().trim().max(500).optional(),
  physicalFound: z25.string().trim().max(500).optional(),
  serialNo: z25.string().trim().max(80).nullable().optional(),
  action: z25.string().trim().max(2e3).optional(),
  resolved: z25.boolean().optional()
});
var DiscrepancySchema = z25.object({
  id: z25.number(),
  itemNo: z25.string().nullable(),
  description: z25.string(),
  issueType: DiscrepancyIssueTypeEnum,
  bcShows: z25.string(),
  physicalFound: z25.string(),
  serialNo: z25.string().nullable(),
  action: z25.string(),
  resolved: z25.boolean(),
  createdBy: z25.string()
});
var StocktakeSchema = z25.object({
  id: z25.number(),
  name: z25.string(),
  countDate: dateOnly,
  cutoffDate: dateOnly,
  status: StocktakeStatusEnum,
  stocktakeLead: z25.string().nullable(),
  secondChecker: z25.string().nullable(),
  notes: z25.string().nullable(),
  createdBy: z25.string(),
  finalisedBy: z25.string().nullable(),
  finalisedAt: z25.iso.datetime().nullable(),
  createdAt: z25.iso.datetime()
});
var StocktakeDetailSchema = StocktakeSchema.extend({
  lines: z25.array(StocktakeLineSchema),
  discrepancies: z25.array(DiscrepancySchema)
});
var ImportJournalResultSchema = z25.object({
  added: z25.number(),
  /** Already present for this stocktake: left untouched so an import can be repeated safely. */
  skippedExisting: z25.number(),
  issues: z25.array(z25.object({ row: z25.number(), message: z25.string() }))
});
var BcItemSchema = z25.object({
  itemNo: z25.string(),
  description: z25.string(),
  productId: z25.number().nullable(),
  productName: z25.string().nullable(),
  /** Weight-based hints for the person confirming the link. Never applied automatically. */
  suggestedProductIds: z25.array(z25.number())
});
var LinkBcItemRequestSchema = z25.object({
  productId: z25.number().int().positive().nullable()
});
var BcItemProductOptionSchema = z25.object({
  id: z25.number(),
  name: z25.string(),
  /** Shown beside the name: several products share a name across metals (1oz Britannia in gold and silver). */
  metalType: z25.enum(["GOLD", "SILVER", "PLATINUM", "PALLADIUM"]),
  category: z25.enum(["BAR", "COIN"]).nullable()
});
var BcItemsResponseSchema = z25.object({
  items: z25.array(BcItemSchema),
  /** The products an item can be linked to (managers cannot read the admin product list). */
  products: z25.array(BcItemProductOptionSchema)
});
var StockMetalEnum = z25.enum(STOCK_METALS);
var BarStatusEnum = z25.enum(BAR_STATUSES);
var BarOriginEnum = z25.enum(["HAND", "PASTE", "CARRIED", "WORKBOOK"]);
var StocktakeBarSchema = z25.object({
  id: z25.number(),
  metal: StockMetalEnum,
  locationCode: z25.string(),
  weightLabel: z25.string(),
  refinery: z25.string().nullable(),
  serial: z25.string().nullable(),
  grams: z25.number().nullable(),
  details: z25.string().nullable(),
  status: BarStatusEnum,
  /** The bar row in the earlier stocktake this one was carried from; null for bars found or pasted in. */
  carriedFromId: z25.number().nullable(),
  origin: BarOriginEnum,
  /** Another live bar in this stocktake has the same serial. */
  duplicateSerial: z25.boolean()
});
var AddBarRequestSchema = z25.object({
  metal: StockMetalEnum,
  locationCode: z25.string().trim().min(1).max(20),
  weightLabel: z25.string().trim().min(1).max(80),
  refinery: z25.string().trim().max(80).nullable().optional(),
  serial: z25.string().trim().max(80).nullable().optional(),
  grams: z25.number().positive().max(1e5).nullable().optional(),
  details: z25.string().trim().max(500).nullable().optional()
});
var UpdateBarRequestSchema = z25.object({
  status: BarStatusEnum.optional(),
  weightLabel: z25.string().trim().min(1).max(80).optional(),
  refinery: z25.string().trim().max(80).nullable().optional(),
  serial: z25.string().trim().max(80).nullable().optional(),
  grams: z25.number().positive().max(1e5).nullable().optional(),
  details: z25.string().trim().max(500).nullable().optional()
});
var ImportPhysicalRequestSchema = z25.object({
  metal: StockMetalEnum,
  text: z25.string().min(1).max(2e6)
});
var ImportPhysicalResultSchema = z25.object({
  added: z25.number(),
  skipped: z25.number(),
  issues: z25.array(z25.object({ row: z25.number(), message: z25.string() }))
});
var StocktakeCoinSchema = z25.object({
  id: z25.number(),
  metal: StockMetalEnum,
  locationCode: z25.string(),
  item: z25.string(),
  /** Last stocktake's counted quantity, for reference only. */
  previousQty: z25.number().nullable(),
  countedQty: z25.number().nullable(),
  details: z25.string().nullable()
});
var AddCoinRequestSchema = z25.object({
  metal: StockMetalEnum,
  locationCode: z25.string().trim().max(20).default(""),
  item: z25.string().trim().min(1).max(120)
});
var UpdateCoinRequestSchema = z25.object({
  countedQty: z25.number().int().min(0).max(1e7).nullable().optional(),
  details: z25.string().trim().max(500).nullable().optional()
});
var PhysicalRegisterSchema = z25.object({
  bars: z25.array(StocktakeBarSchema),
  coins: z25.array(StocktakeCoinSchema)
});
var CarryForwardRequestSchema = z25.object({
  /** Defaults to the most recent finalised stocktake. */
  fromStocktakeId: z25.number().int().positive().optional()
});
var CarryForwardResultSchema = z25.object({
  fromStocktakeId: z25.number(),
  fromName: z25.string(),
  barsCarried: z25.number(),
  barsAlreadyThere: z25.number(),
  coinsCarried: z25.number(),
  coinsAlreadyThere: z25.number()
});

// src/customer-orders.ts
var CUSTOMER_ORDER_STATUSES = ["TO_ORDER", "ORDERED", "IN_TRANSIT", "DELIVERED", "BAGGED", "ALLOCATED", "COLLECTED"];
var CUSTOMER_ORDER_STATUS_LABELS = {
  TO_ORDER: "To order (pending supplier)",
  ORDERED: "Ordered",
  IN_TRANSIT: "In transit",
  DELIVERED: "Here, not bagged",
  BAGGED: "Bagged (customer safe)",
  ALLOCATED: "Allocated (customer safe)",
  COLLECTED: "Collected"
};
function isPhysicallyHere(status) {
  return status === "DELIVERED" || status === "BAGGED" || status === "ALLOCATED";
}
var EVIDENCE_KINDS = ["TRADESHEET_COLLECTED", "ZOHO_INVOICE", "SIGNED_INVOICE", "BC_RECORD", "STAFF_NOTE"];
var EVIDENCE_KIND_LABELS = {
  TRADESHEET_COLLECTED: "Tradesheet says collected",
  ZOHO_INVOICE: "Zoho invoice",
  SIGNED_INVOICE: "Signed invoice",
  BC_RECORD: "Business Central record",
  STAFF_NOTE: "Staff note"
};
function normalizeReference(raw) {
  return (raw ?? "").toUpperCase().replace(/\s+/g, "");
}
function normalizeClient(raw) {
  return (raw ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
var wordSet = (s) => new Set(s.split(" ").filter(Boolean));
function matchTradeLine(order, tradeLines) {
  const ref = normalizeReference(order.reference);
  if (!ref) return { status: "NONE" };
  const byRef = tradeLines.filter((t) => normalizeReference(t.reference) === ref);
  if (byRef.length === 0) return { status: "NONE" };
  const name = normalizeClient(order.client);
  const sameName = byRef.filter((t) => normalizeClient(t.client) === name);
  if (sameName.length === 1) return { status: "EXACT", line: sameName[0] };
  if (sameName.length > 1) return { status: "AMBIGUOUS", lines: sameName };
  if (byRef.length === 1) {
    const only = byRef[0];
    const a = wordSet(name);
    const shared = [...wordSet(normalizeClient(only.client))].filter((w) => a.has(w)).length;
    return {
      status: "REVIEW",
      line: only,
      reason: shared > 0 ? "Reference matches; the client name is spelled differently." : "Reference matches but the client name is different."
    };
  }
  return { status: "AMBIGUOUS", lines: byRef };
}
function parseSheetDate(raw) {
  const t = (raw ?? "").trim();
  if (!t) return null;
  if (/^\d{4,6}(\.0+)?$/.test(t)) {
    const n = Math.floor(Number(t));
    if (n < 3e4 || n > 8e4) return null;
    return new Date(Date.UTC(1899, 11, 30) + n * 864e5).toISOString().slice(0, 10);
  }
  const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return iso[0];
  const dmy = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (dmy) {
    const year = dmy[3].length === 2 ? 2e3 + Number(dmy[3]) : Number(dmy[3]);
    const d = new Date(Date.UTC(year, Number(dmy[2]) - 1, Number(dmy[1])));
    return d.getUTCDate() === Number(dmy[1]) ? d.toISOString().slice(0, 10) : null;
  }
  return null;
}
var STATUS_WORDS = {
  "to order": "TO_ORDER",
  "needs product": "TO_ORDER",
  "pending supplier": "TO_ORDER",
  ordered: "ORDERED",
  "in transit": "IN_TRANSIT",
  transit: "IN_TRANSIT",
  delivered: "DELIVERED",
  bagged: "BAGGED",
  collected: "COLLECTED"
};
var none = (v) => {
  const t = (v ?? "").trim();
  return ["", "n/a", "na", "-"].includes(t.toLowerCase()) ? null : t;
};
function parseCustomerOrdersPaste(text4, fallbackStatus) {
  const table = parseTsv(text4);
  const issues = [];
  const header = table[0];
  if (!header) return { rows: [], issues: [{ row: 0, message: "Nothing to import." }] };
  const idx = /* @__PURE__ */ new Map();
  header.forEach((h, i) => {
    const k = h.trim().toLowerCase();
    if (k && !idx.has(k)) idx.set(k, i);
  });
  const col = (...names) => names.map((n) => idx.get(n)).find((v) => v !== void 0);
  const c = {
    status: col("status", "orderstatus", "order status"),
    collection: col("collection status"),
    branch: col("branch"),
    date: col("date ordered", "date"),
    client: col("client"),
    ref: col("reference"),
    qty: col("qty", "quantity"),
    product: col("product"),
    refinery: col("refinery"),
    serials: col("serials", "serial"),
    order: col("order number"),
    notes: col("notes"),
    missing: col("missing?", "missing")
  };
  if (c.client === void 0 || c.qty === void 0 || c.product === void 0) {
    return { rows: [], issues: [{ row: 1, message: "Needs at least Client, QTY and Product columns." }] };
  }
  const get = (r, i) => i === void 0 ? void 0 : r[i];
  const rows = [];
  table.slice(1).forEach((r, n) => {
    const rowNo = n + 2;
    const client = none(get(r, c.client));
    const product = none(get(r, c.product));
    if (!client && !product) return;
    if (!client) return issues.push({ row: rowNo, message: "Client is blank." });
    if (!product) return issues.push({ row: rowNo, message: `${client}: product is blank.` });
    const qty = parseQuantity(get(r, c.qty));
    if (qty === null || !Number.isInteger(qty) || qty < 1) {
      return issues.push({ row: rowNo, message: `${client}: quantity is not a whole number above zero.` });
    }
    const branch = none(get(r, c.branch));
    if (!branch) return issues.push({ row: rowNo, message: `${client}: branch is blank.` });
    let status = fallbackStatus;
    const statusText = (get(r, c.status) ?? "").trim().toLowerCase();
    if (statusText) {
      status = STATUS_WORDS[statusText] ?? null;
      if (!status) return issues.push({ row: rowNo, message: `${client}: status "${statusText}" is not one the app knows.` });
    }
    if ((get(r, c.collection) ?? "").trim().toLowerCase() === "collected") status = "COLLECTED";
    if (!status) return issues.push({ row: rowNo, message: `${client}: no status on the row and none chosen.` });
    const serials = none(get(r, c.serials));
    const missingText = (get(r, c.missing) ?? "").trim().toLowerCase();
    rows.push({
      locationCode: branch.toUpperCase(),
      client,
      reference: none(get(r, c.ref)),
      supplierRef: none(get(r, c.order)),
      product,
      quantity: qty,
      refinery: none(get(r, c.refinery)),
      serials,
      status,
      orderedOn: parseSheetDate(get(r, c.date)),
      missing: ["yes", "y", "true", "1", "missing"].includes(missingText),
      notes: none(get(r, c.notes))
    });
  });
  return { rows, issues };
}
var STATUS_RANK = {
  TO_ORDER: 0,
  ORDERED: 1,
  IN_TRANSIT: 2,
  DELIVERED: 3,
  BAGGED: 4,
  ALLOCATED: 4,
  COLLECTED: 5
};
function customerOrderChanges(stored, row, options = {}) {
  const changes = {};
  if (STATUS_RANK[row.status] > STATUS_RANK[stored.status]) changes.status = row.status;
  if (options.fields === "statusOnly") {
    if (row.missing && !stored.missing) changes.missing = true;
    return changes;
  }
  for (const f of ["serials", "notes", "supplierRef", "refinery"]) {
    const next = row[f]?.trim();
    if (next && next !== (stored[f] ?? "").trim()) changes[f] = next;
  }
  if (row.orderedOn && row.orderedOn !== stored.orderedOn) changes.orderedOn = row.orderedOn;
  if (row.missing && !stored.missing) changes.missing = true;
  return changes;
}
function planCustomerOrderImport(existing, incoming, options = {}) {
  const key = (r) => [r.locationCode.toUpperCase(), normalizeClient(r.client), normalizeReference(r.reference), r.product.trim().toLowerCase(), r.quantity].join("|");
  const have = /* @__PURE__ */ new Map();
  const push = (map, k, e) => {
    const bucket = map.get(k);
    if (bucket) bucket.push(e);
    else map.set(k, [e]);
  };
  for (const e of existing) push(have, key(e), e);
  const next = /* @__PURE__ */ new Map();
  const toAdd = [];
  const toUpdate = [];
  const used = /* @__PURE__ */ new Set();
  let unchanged = 0;
  const apply = (stored, row) => {
    used.add(stored.id);
    const changes = customerOrderChanges(stored, row, options);
    if (Object.keys(changes).length > 0) toUpdate.push({ id: stored.id, changes });
    else unchanged++;
  };
  const leftover = [];
  for (const row of incoming) {
    const k = key(row);
    const at2 = next.get(k) ?? 0;
    const stored = have.get(k)?.[at2];
    if (stored) next.set(k, at2 + 1);
    if (stored) apply(stored, row);
    else leftover.push(row);
  }
  const loose = (r) => [r.locationCode.toUpperCase(), normalizeReference(r.reference), r.product.trim().toLowerCase(), r.quantity].join("|");
  const byLoose = /* @__PURE__ */ new Map();
  if (options.fields === "statusOnly") for (const e of existing) push(byLoose, loose(e), e);
  const looseNext = /* @__PURE__ */ new Map();
  for (const row of leftover) {
    let stored;
    if (options.fields === "statusOnly" && normalizeReference(row.reference)) {
      const k = loose(row);
      const bucket = byLoose.get(k) ?? [];
      let at2 = looseNext.get(k) ?? 0;
      while (at2 < bucket.length && used.has(bucket[at2].id)) at2++;
      stored = bucket[at2];
      looseNext.set(k, at2);
    }
    if (stored) apply(stored, row);
    else toAdd.push(row);
  }
  return { toAdd, toUpdate, unchanged };
}
function expectedCustomerStock(orders) {
  const by = /* @__PURE__ */ new Map();
  for (const o of orders) {
    if (!isPhysicallyHere(o.status)) continue;
    const key = `${o.locationCode.toUpperCase()}|${o.product.trim().toLowerCase()}`;
    const cur = by.get(key);
    if (cur) cur.quantity += o.quantity;
    else by.set(key, { locationCode: o.locationCode.toUpperCase(), product: o.product.trim(), quantity: o.quantity });
  }
  return [...by.values()].sort((a, b) => a.locationCode.localeCompare(b.locationCode) || a.product.localeCompare(b.product));
}
var stripHeader = (h) => h.trim().toLowerCase().replace(/[:?]+$/, "").trim();
function parseTradesheetPaste(text4) {
  const table = parseTsv(text4);
  const issues = [];
  const header = table[0];
  if (!header) return { lines: [], issues: [{ row: 0, message: "Nothing to import." }] };
  const idx = /* @__PURE__ */ new Map();
  header.forEach((h, i) => {
    const k = stripHeader(h);
    if (k && !idx.has(k)) idx.set(k, i);
  });
  const col = (...names) => names.map((n) => idx.get(n)).find((v) => v !== void 0);
  const c = {
    client: col("client"),
    ref: col("reference"),
    qty: col("qty", "quantity"),
    product: col("product", "order"),
    date: col("date", "received", "date received"),
    collected: col("collected")
  };
  if (c.client === void 0 || c.ref === void 0) {
    return { lines: [], issues: [{ row: 1, message: "Needs a Client column and a Reference column." }] };
  }
  const get = (r, i) => i === void 0 ? "" : (r[i] ?? "").trim();
  const lines = [];
  table.slice(1).forEach((r, n) => {
    const reference = get(r, c.ref);
    const client = get(r, c.client);
    if (!reference && !client) return;
    if (!reference) return;
    const qty = parseQuantity(get(r, c.qty));
    lines.push({
      row: n + 2,
      reference,
      client,
      quantity: qty !== null && Number.isInteger(qty) ? qty : null,
      product: get(r, c.product) || null,
      date: parseSheetDate(get(r, c.date)),
      collected: get(r, c.collected) || null
    });
  });
  return { lines, issues };
}
function linkOrdersToTradesheet(orders, lines) {
  return orders.map((o) => {
    const m = matchTradeLine({ reference: o.reference ?? "", client: o.client }, lines);
    if (m.status === "NONE") return { orderId: o.id, status: "NONE", line: null, candidates: [], notes: [], sheetSaysCollected: false };
    if (m.status === "AMBIGUOUS") {
      return { orderId: o.id, status: "AMBIGUOUS", line: null, candidates: m.lines, notes: ["The same reference is on several tradesheet lines."], sheetSaysCollected: false };
    }
    const notes = m.status === "REVIEW" ? [m.reason] : [];
    if (m.line.quantity !== null && m.line.quantity !== o.quantity) {
      notes.push(`Quantity differs: order ${o.quantity}, tradesheet ${m.line.quantity}.`);
    }
    return { orderId: o.id, status: m.status, line: m.line, candidates: [], notes, sheetSaysCollected: m.line.collected !== null };
  });
}

// src/customer-orders.schema.ts
import { z as z26 } from "zod";
var CustomerOrderStatusEnum = z26.enum(CUSTOMER_ORDER_STATUSES);
var EvidenceKindEnum = z26.enum(EVIDENCE_KINDS);
var dateOnly2 = z26.iso.date();
var CustomerOrderEvidenceSchema = z26.object({
  id: z26.number(),
  kind: EvidenceKindEnum,
  reference: z26.string().nullable(),
  note: z26.string().nullable(),
  observedOn: dateOnly2.nullable(),
  recordedBy: z26.string(),
  createdAt: z26.iso.datetime()
});
var CustomerOrderSchema = z26.object({
  id: z26.number(),
  locationCode: z26.string(),
  client: z26.string(),
  /** The tradesheet reference as written, e.g. DU-G20261002. */
  reference: z26.string().nullable(),
  /** The Business Central sales order, e.g. SOR-100014. */
  bcOrderNo: z26.string().nullable(),
  /** The supplier order, e.g. StoneX #505097. */
  supplierRef: z26.string().nullable(),
  metal: StockMetalEnum.nullable(),
  product: z26.string(),
  /** Optional BC item number, entered by a person. */
  bcItemNo: z26.string().nullable(),
  quantity: z26.number(),
  refinery: z26.string().nullable(),
  serials: z26.string().nullable(),
  status: CustomerOrderStatusEnum,
  orderedOn: dateOnly2.nullable(),
  missing: z26.boolean(),
  notes: z26.string().nullable(),
  createdBy: z26.string(),
  createdAt: z26.iso.datetime(),
  updatedAt: z26.iso.datetime(),
  evidence: z26.array(CustomerOrderEvidenceSchema)
});
var text = (max) => z26.string().trim().max(max);
var CreateCustomerOrderRequestSchema = z26.object({
  locationCode: text(20).min(1),
  client: text(200).min(1),
  reference: text(60).nullable().optional(),
  bcOrderNo: text(40).nullable().optional(),
  supplierRef: text(80).nullable().optional(),
  metal: StockMetalEnum.nullable().optional(),
  product: text(200).min(1),
  bcItemNo: text(40).nullable().optional(),
  quantity: z26.number().int().min(1).max(1e6),
  refinery: text(80).nullable().optional(),
  serials: text(2e3).nullable().optional(),
  status: CustomerOrderStatusEnum.default("ORDERED"),
  orderedOn: dateOnly2.nullable().optional(),
  notes: text(2e3).nullable().optional()
});
var UpdateCustomerOrderRequestSchema = z26.object({
  locationCode: text(20).min(1).optional(),
  client: text(200).min(1).optional(),
  reference: text(60).nullable().optional(),
  bcOrderNo: text(40).nullable().optional(),
  supplierRef: text(80).nullable().optional(),
  metal: StockMetalEnum.nullable().optional(),
  product: text(200).min(1).optional(),
  bcItemNo: text(40).nullable().optional(),
  quantity: z26.number().int().min(1).max(1e6).optional(),
  refinery: text(80).nullable().optional(),
  serials: text(2e3).nullable().optional(),
  status: CustomerOrderStatusEnum.optional(),
  orderedOn: dateOnly2.nullable().optional(),
  missing: z26.boolean().optional(),
  notes: text(2e3).nullable().optional()
});
var AddEvidenceRequestSchema = z26.object({
  kind: EvidenceKindEnum,
  reference: text(200).nullable().optional(),
  note: text(2e3).nullable().optional(),
  observedOn: dateOnly2.nullable().optional()
});
var CUSTOMER_ORDERS_MAX_ROWS = 2e4;
var ImportCustomerOrdersRequestSchema = z26.object({
  metal: StockMetalEnum,
  /** Used for rows that carry no status of their own (for example the Not bagged sheet). */
  fallbackStatus: CustomerOrderStatusEnum.nullable().optional(),
  text: z26.string().min(1).max(2e6).refine((t) => t.trimEnd().split("\n").length <= CUSTOMER_ORDERS_MAX_ROWS, {
    message: "This paste has more than 20,000 rows. Split it into smaller pastes."
  })
});
var ImportCustomerOrdersResultSchema = z26.object({
  added: z26.number(),
  updated: z26.number(),
  unchanged: z26.number(),
  issues: z26.array(z26.object({ row: z26.number(), message: z26.string() }))
});
var ExpectedCustomerStockSchema = z26.array(
  z26.object({ locationCode: z26.string(), product: z26.string(), quantity: z26.number() })
);

// src/orders.ts
var ORDER_LIFECYCLE = ["QUOTE", "PAID", "ORDERED", "ARRIVED", "ALLOCATED", "MATCHED", "COLLECTED", "POSTED"];
var ORDER_LIFECYCLE_LABELS = {
  QUOTE: "Quote",
  PAID: "Paid",
  ORDERED: "Ordered",
  ARRIVED: "Arrived",
  ALLOCATED: "Allocated",
  MATCHED: "Matched",
  COLLECTED: "Collected",
  POSTED: "Posted in BC"
};
var ORDER_STEPS = ["ORDERED", "ARRIVED", "ALLOCATED", "MATCHED", "COLLECTED", "POSTED"];
var rank = (l) => ORDER_LIFECYCLE.indexOf(l);
function hedgeAsksToOrder(cptyRaw) {
  return /^\s*hedged\b.*\border\b/i.test(cptyRaw ?? "");
}
function orderSource(f) {
  if (f.cptyKind === "DEFERRED") return "NEEDS_ORDER";
  if (f.hasLot || f.cptyKind === "LOT_REF") return "STOCK";
  if (f.supplierInvoice || f.cptyKind === "SUPPLIER_INVOICE" || f.steps.includes("ORDERED")) return "SUPPLIER";
  if (f.cptyKind === "HEDGED" && hedgeAsksToOrder(f.cptyRaw)) return "NEEDS_ORDER";
  if (f.steps.includes("ALLOCATED")) return "STOCK";
  return "UNDECIDED";
}
function orderLifecycle(f) {
  if (f.cptyKind === "QUOTE_ONLY") return "QUOTE";
  let best = "PAID";
  const reach = (l) => {
    if (rank(l) > rank(best)) best = l;
  };
  if (f.supplierInvoice || f.cptyKind === "SUPPLIER_INVOICE" || f.steps.includes("ORDERED")) reach("ORDERED");
  if (f.steps.includes("ARRIVED")) reach("ARRIVED");
  if (f.steps.includes("ALLOCATED")) reach("ALLOCATED");
  if (f.hasLot || f.steps.includes("MATCHED")) reach("MATCHED");
  if (f.collected || f.steps.includes("COLLECTED")) reach("COLLECTED");
  const collected = best === "COLLECTED";
  if (f.steps.includes("POSTED") || collected && f.bcOpen === false) reach("POSTED");
  return best;
}
function deriveOrder(f) {
  const lifecycle = orderLifecycle(f);
  const source = orderSource(f);
  const q = [];
  if (f.cptyKind === "DEFERRED") q.push("defer");
  else if (lifecycle === "QUOTE") q.push("quote");
  else {
    if (lifecycle === "PAID" && source === "NEEDS_ORDER") q.push("order");
    if (lifecycle === "ORDERED") q.push("arrive");
    if (lifecycle === "ARRIVED" || lifecycle === "PAID" && source !== "NEEDS_ORDER") q.push("alloc");
    const noLine = !f.hasLot && source !== "SUPPLIER" && (f.cptyKind === "HEDGED" || f.cptyKind === "EMPTY");
    if (noLine && rank(lifecycle) >= rank("PAID") && rank(lifecycle) <= rank("ALLOCATED")) q.push("pline");
    if (lifecycle === "COLLECTED" && f.bcOpen === true) q.push("nopost");
    if ((lifecycle === "COLLECTED" || lifecycle === "POSTED") && !f.collected) q.push("tsmark");
    if (f.bcAnomaly) q.push("bcanom");
    if (f.lotOverAllocated) q.push("over");
  }
  return { lifecycle, source, queues: q };
}
function isOpenOrder(d, bcOpen) {
  switch (d.lifecycle) {
    case "QUOTE":
      return false;
    case "COLLECTED":
      return bcOpen === true || d.queues.length > 0;
    case "POSTED":
      return d.queues.includes("tsmark");
    default:
      return true;
  }
}
function nextAction(lifecycle, source, queues, stockAdvice) {
  if (queues.includes("defer")) return { code: "DEFERRED", label: "Open the rows named in the notes and track those", who: "manager", step: null };
  switch (lifecycle) {
    case "QUOTE":
      return { code: "NONE", label: "Nothing: a quote reserves no stock", who: null, step: null };
    case "PAID":
      if (source === "NEEDS_ORDER") return { code: "ORDER", label: "Order the whole order from the supplier", who: "manager", step: "ORDERED" };
      return { code: "ALLOCATE_OR_ORDER", label: source === "UNDECIDED" && stockAdvice || "Check stock: allocate it, or order the whole order", who: "broker", step: "ALLOCATED" };
    case "ORDERED":
      return { code: "ARRIVE", label: "Mark arrived when the delivery is here", who: "manager", step: "ARRIVED" };
    case "ARRIVED":
      return { code: "ALLOCATE", label: "Allocate it", who: "broker", step: "ALLOCATED" };
    case "ALLOCATED":
      if (source === "SUPPLIER") return { code: "READY", label: "Ready for collection", who: null, step: null };
      return { code: "MATCH", label: "Find the P-line, then write it in CPTY", who: "broker", step: "MATCHED" };
    case "MATCHED":
      return { code: "COLLECT", label: "Ready for collection", who: "manager", step: "COLLECTED" };
    case "COLLECTED":
      if (queues.includes("tsmark")) return { code: "TICK", label: "Tick Collected on the tradesheet", who: "manager", step: null };
      return { code: "POST", label: "Post, Ship and Invoice in BC", who: "manager", step: "POSTED" };
    case "POSTED":
      if (queues.includes("tsmark")) return { code: "TICK", label: "Tick Collected on the tradesheet", who: "manager", step: null };
      return { code: "DONE", label: "Done", who: null, step: null };
  }
}
function allowedSteps(lifecycle, source) {
  switch (lifecycle) {
    case "PAID":
      return source === "NEEDS_ORDER" ? ["ORDERED"] : ["ALLOCATED", "ORDERED"];
    case "ORDERED":
      return ["ARRIVED"];
    case "ARRIVED":
      return ["ALLOCATED"];
    case "ALLOCATED":
      return source === "SUPPLIER" ? ["COLLECTED"] : ["MATCHED", "COLLECTED"];
    case "MATCHED":
      return ["COLLECTED"];
    case "COLLECTED":
      return ["POSTED"];
    default:
      return [];
  }
}
var STEP_ROLE = {
  ORDERED: "manager",
  ARRIVED: "manager",
  ALLOCATED: "broker",
  MATCHED: "broker",
  COLLECTED: "manager",
  POSTED: "manager"
};
var SHEETS = ["Tradesheet", "Purchase tab", "Stock sheet", "Customer safe sheet"];
function customerSafeRow(c) {
  return ["Allocated", "DU", c.date ?? "", c.client, c.reference, c.qty ?? "", c.product, c.refinery ?? "", (c.serials ?? []).join(", ")].join("	");
}
function sheetTasksForStep(step, c) {
  switch (step) {
    case "ORDERED":
      return [{ sheet: "Tradesheet", what: "Put the supplier invoice in CPTY", value: c.supplierInvoice ?? "The supplier invoice number", check: "TRADE_CPTY" }];
    case "ALLOCATED": {
      const t = [];
      if (c.stockChange) t.push({ sheet: "Stock sheet", what: "Change the stock sheet", value: c.stockChange, check: "MANUAL" });
      t.push({ sheet: "Customer safe sheet", what: "Add the customer safe row", value: customerSafeRow(c), check: "MANUAL" });
      return t;
    }
    case "MATCHED": {
      const t = [{ sheet: "Tradesheet", what: "Write the P-line in CPTY", value: c.pline ?? "The P-line reference", check: "TRADE_CPTY" }];
      if (c.soldComment) t.push({ sheet: "Purchase tab", what: "Type into that P-line\u2019s Comments", value: c.soldComment, check: "MANUAL" });
      return t;
    }
    case "COLLECTED":
      return [
        { sheet: "Tradesheet", what: "Tick Collected (C or the date)", value: "C", check: "TRADE_COLLECTED" },
        { sheet: "Customer safe sheet", what: "Set the status to Collected", value: "Collected", check: "MANUAL" }
      ];
    default:
      return [];
  }
}
function taskShowsDone(task, trade) {
  if (task.check === "TRADE_COLLECTED") return trade.collected;
  if (task.check === "TRADE_CPTY") {
    const have = (trade.cptyRaw ?? "").trim().toLowerCase();
    const want = task.value.trim().toLowerCase();
    return want.length > 0 && have.length > 0 && have.includes(want);
  }
  return false;
}
var CASH_AML_THRESHOLD = 1e4;
var isCashOverThreshold = (mode, amount) => mode.trim().toLowerCase() === "cash" && amount >= CASH_AML_THRESHOLD;

// src/orders.schema.ts
import { z as z27 } from "zod";
var OrderLifecycleEnum = z27.enum(ORDER_LIFECYCLE);
var OrderStepEnum = z27.enum(ORDER_STEPS);
var SheetNameEnum = z27.enum(SHEETS);
var OrderSourceEnum = z27.enum(["STOCK", "SUPPLIER", "UNDECIDED", "NEEDS_ORDER"]);
var OrderQueueEnum = z27.enum(["order", "arrive", "alloc", "pline", "nopost", "tsmark", "bcanom", "over", "defer", "paidquote", "quote"]);
var TaskCheckEnum = z27.enum(["TRADE_COLLECTED", "TRADE_CPTY", "MANUAL"]);
var dateOnly3 = z27.iso.date();
var SheetTaskSchema = z27.object({
  id: z27.number(),
  tradeId: z27.number().nullable(),
  reference: z27.string(),
  client: z27.string(),
  sheet: SheetNameEnum,
  what: z27.string(),
  value: z27.string(),
  check: TaskCheckEnum,
  status: z27.enum(["OPEN", "DONE"]),
  createdAt: z27.iso.datetime(),
  createdBy: z27.string(),
  closedAt: z27.iso.datetime().nullable(),
  closedBy: z27.string().nullable(),
  closedVia: z27.enum(["MANUAL", "IMPORT"]).nullable()
});
var OrderEventSchema = z27.object({
  id: z27.number(),
  step: OrderStepEnum,
  by: z27.string(),
  at: z27.iso.datetime(),
  note: z27.string().nullable()
});
var OrderRowSchema = z27.object({
  id: z27.number(),
  reference: z27.string(),
  client: z27.string(),
  branchCode: z27.string().nullable(),
  metal: z27.string(),
  qty: z27.number().nullable(),
  product: z27.string(),
  date: dateOnly3.nullable(),
  amount: z27.number().nullable(),
  cpty: z27.string().nullable(),
  supplierInvoice: z27.string().nullable(),
  lifecycle: OrderLifecycleEnum,
  source: OrderSourceEnum,
  queues: z27.array(OrderQueueEnum),
  nextAction: z27.object({ code: z27.string(), label: z27.string(), who: z27.enum(["broker", "manager"]).nullable(), step: OrderStepEnum.nullable() }),
  openTasks: z27.number()
});
var OrderDetailSchema = OrderRowSchema.extend({
  events: z27.array(OrderEventSchema),
  tasks: z27.array(SheetTaskSchema),
  allowedSteps: z27.array(OrderStepEnum),
  notes: z27.string().nullable()
});
var OrderListQuerySchema = z27.object({
  queue: z27.union([OrderQueueEnum, z27.literal("all")]).optional(),
  q: z27.string().trim().max(80).optional(),
  branch: z27.string().trim().max(8).optional()
});
var OrderListResponseSchema = z27.object({
  rows: z27.array(OrderRowSchema),
  /** Rows per queue across the whole open set, not just the filtered rows. */
  counts: z27.record(z27.string(), z27.number()),
  openTasks: z27.number(),
  asOf: z27.iso.datetime()
});
var RecordStepRequestSchema = z27.object({
  supplierInvoice: z27.string().trim().max(60).optional(),
  pline: z27.string().trim().max(40).optional(),
  soldComment: z27.string().trim().max(60).optional(),
  serials: z27.array(z27.string().trim().max(40)).max(200).optional(),
  refinery: z27.string().trim().max(60).optional(),
  stockChange: z27.string().trim().max(200).optional(),
  note: z27.string().trim().max(500).optional()
});
var SheetTaskListQuerySchema = z27.object({ status: z27.enum(["OPEN", "DONE"]).optional() });
var ReconcileResultSchema = z27.object({ checked: z27.number(), closed: z27.number() });
var HandoverSchema = z27.object({ id: z27.number(), note: z27.string(), by: z27.string(), createdAt: z27.iso.datetime() });
var LatestHandoverSchema = z27.object({ handover: HandoverSchema.nullable() });
var SaveHandoverRequestSchema = z27.object({ note: z27.string().trim().min(1).max(2e3) });

// src/tradesheet-import.ts
var text2 = (v) => {
  if (v === null || v === void 0) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).trim();
};
function parseSheetNumber(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const t = text2(v).replace(/[£€$,\s]/g, "");
  if (!t || t === "-" || t.toLowerCase() === "n/a" || t.startsWith("#")) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
function toIsoDate(v) {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10);
  if (v === null || v === void 0 || v === "") return null;
  return parseSheetDate(String(v));
}
var FIRST_TRADE_YEAR = 2e3;
var isRealTradeYear = (iso) => Number(iso.slice(0, 4)) >= FIRST_TRADE_YEAR;
function fillKind(fill) {
  const f = (fill ?? "").replace("#", "").toUpperCase();
  const rgb = f.length === 8 ? f.slice(2) : f;
  if (rgb === "34A853") return "GREEN";
  if (rgb === "C9DAF8") return "BLUE";
  if (rgb === "FFE599") return "YELLOW";
  return "NONE";
}
function stripHeader2(h) {
  return text2(h).toLowerCase().replace(/[\s:?]+/g, "");
}
var SALE_FIELDS = [
  "branch",
  "initials",
  "client",
  "qty",
  "product",
  "date",
  "spot",
  "cpty",
  "cost",
  "receipt",
  "profit",
  "margin",
  "vatDue",
  "totalPrice",
  "aml",
  "paid",
  "ordered",
  "delivered",
  "collected",
  "notes",
  "netHedging",
  "boughtAt",
  "soldAt",
  "reference",
  "hedgingNotes"
];
var PURCHASE_FIELDS = [
  "branch",
  "initials",
  "client",
  "metal",
  "qty",
  "product",
  "spot",
  "received",
  "pricePaid",
  "pricePerItem",
  "datePaid",
  "hedgedAt",
  "melt",
  "comments",
  "reference"
];
var SALE_ALIASES = {
  branch: ["branch"],
  initials: ["initials"],
  client: ["client"],
  qty: ["qty", "quantity"],
  product: ["product", "order"],
  date: ["date"],
  spot: ["spot", "spotprice"],
  cpty: ["cpty"],
  cost: ["cost"],
  receipt: ["receipt"],
  profit: ["profit"],
  margin: ["margin"],
  vatDue: ["vatdue"],
  totalPrice: ["totalprice"],
  aml: ["aml"],
  paid: ["paid"],
  ordered: ["ordered"],
  delivered: ["delivered", "assigned"],
  collected: ["collected"],
  notes: ["notes"],
  netHedging: ["nethedging", "nethedgin"],
  boughtAt: ["bought@"],
  soldAt: ["sold@"],
  reference: ["reference", "ref"],
  hedgingNotes: ["hedgingnotes"]
};
var PURCHASE_ALIASES = {
  branch: ["branch"],
  initials: ["initials"],
  client: ["client"],
  metal: ["metal"],
  qty: ["qty", "quantity"],
  product: ["product"],
  spot: ["spot", "spotprice"],
  received: ["received", "datereceived"],
  pricePaid: ["pricepaid"],
  pricePerItem: ["price/item", "priceperitem"],
  datePaid: ["datepaid"],
  hedgedAt: ["hedgedat", "hedged"],
  melt: ["melt"],
  comments: ["comments"],
  reference: ["reference", "ref"]
};
function normaliseBackfillHeaders(headers) {
  const hits = headers.map((h, i) => stripHeader2(h) === "collected" ? i : -1).filter((i) => i !== -1);
  if (hits.length < 2) return headers;
  return headers.map((h, i) => i === hits[0] ? "Collected (flag)" : h);
}
function mapHeaders(headers, aliases) {
  const stripped2 = headers.map(stripHeader2);
  const map = {};
  for (const field2 of Object.keys(aliases)) {
    const index = stripped2.findIndex((h) => h !== "" && aliases[field2].includes(h));
    if (index !== -1) map[field2] = index;
  }
  return map;
}
var mapSaleHeaders = (headers) => mapHeaders(headers, SALE_ALIASES);
var mapPurchaseHeaders = (headers) => mapHeaders(headers, PURCHASE_ALIASES);
function guessSheetMonthFromTabs(tabs, now = /* @__PURE__ */ new Date()) {
  const latestAllowed = new Date(now.getTime() + 31 * 864e5).toISOString().slice(0, 10);
  const earliestAllowed = "2020-01-01";
  let best = null;
  for (const tab of tabs) {
    const columns = [mapSaleHeaders(tab.headers).date, mapPurchaseHeaders(tab.headers).received].filter((c) => c !== void 0);
    if (columns.length === 0) continue;
    for (const row of tab.rows) {
      for (const column of columns) {
        const iso = toIsoDate(row.cells[column] ?? null);
        if (iso && iso >= earliestAllowed && iso <= latestAllowed && (best === null || iso > best)) best = iso;
      }
    }
  }
  return best ? best.slice(0, 7) : null;
}
function findHeaderRow(rows, kind, lookAhead = 5) {
  const limit = Math.min(rows.length, lookAhead);
  for (let i = 0; i < limit; i++) {
    const row = rows[i] ?? [];
    const map = kind === "sale" ? mapSaleHeaders(row) : mapPurchaseHeaders(row);
    if (map.reference !== void 0 && Object.keys(map).length >= 6) return i;
  }
  return -1;
}
function classifyTab(name, source = "TRADESHEET") {
  const n = name.trim().toLowerCase().replace(/\s+/g, " ");
  if (source === "BACKFILL") {
    if (n === "rawg") return { kind: "IE_GOLD_SALES", skipReason: null };
    if (n === "rawgp") return { kind: "IE_GOLD_PURCHASES", skipReason: null };
    return { kind: null, skipReason: "A backfill file is read from its RawG and RawGP tabs only." };
  }
  if (n === "ie - gold") return { kind: "IE_GOLD_SALES", skipReason: null };
  if (n === "ie - silver") return { kind: "IE_SILVER_SALES", skipReason: null };
  if (n === "ie-gp" || n === "ie - gp" || n === "ie - purchases") return { kind: "IE_GOLD_PURCHASES", skipReason: null };
  if (n === "ie-sp" || n === "ie - sp") return { kind: "IE_SILVER_PURCHASES", skipReason: null };
  if (n === "bonded") return { kind: null, skipReason: "Bonded is modelled separately, later." };
  if (n.startsWith("es ")) return { kind: null, skipReason: "Spain tabs are imported later." };
  return { kind: null, skipReason: "Not a trade or purchase tab." };
}
var MONTH_NAMES = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
function guessSheetMonth(fileName) {
  const lower2 = fileName.toLowerCase();
  const year = /\b(20\d{2})\b/.exec(lower2)?.[1];
  if (!year) return null;
  const idx = MONTH_NAMES.findIndex((m) => new RegExp(`\\b${m}\\b|\\b${m.slice(0, 3)}\\b`).test(lower2));
  if (idx !== -1) return `${year}-${String(idx + 1).padStart(2, "0")}`;
  const numeric = /\b(20\d{2})[-_.](0[1-9]|1[0-2])\b/.exec(lower2);
  return numeric ? `${numeric[1]}-${numeric[2]}` : null;
}
var REFERENCE_RE = /^(?:([A-Z]{2})-?)?(GP|SP|G|S|P|B)-?(\d{4})(\d{2})(\d{1,4})$/;
function parseReference(raw) {
  const m = REFERENCE_RE.exec(normalizeReference(raw));
  if (!m) return null;
  const month = Number(m[4]);
  if (month < 1 || month > 12) return null;
  const type = m[2];
  return {
    branch: m[1] ?? null,
    type,
    role: type === "G" || type === "S" || type === "B" ? "SALE" : "PURCHASE",
    metal: type === "G" || type === "GP" ? "GOLD" : type === "S" || type === "SP" ? "SILVER" : null,
    year: Number(m[3]),
    month,
    counter: Number(m[5])
  };
}
function referenceMatchKey(raw) {
  return normalizeReference(raw).replace(/-/g, "");
}
function assignOccurrences(references) {
  const seen = /* @__PURE__ */ new Map();
  return references.map((r) => {
    const key = referenceMatchKey(r);
    if (!key) return 0;
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    return n;
  });
}
function classifyCpty(value) {
  const raw = text2(value);
  if (!raw) return { kind: "EMPTY", raw };
  const lower2 = raw.toLowerCase();
  if (/^quote\s*only\b/.test(lower2)) return { kind: "QUOTE_ONLY", raw };
  if (/^def+er+ed\b/.test(lower2)) return { kind: "DEFERRED", raw };
  if (/^hedged\b/.test(lower2)) return { kind: "HEDGED", raw };
  const ref = parseReference(raw);
  if (ref && ref.role === "PURCHASE") return { kind: "LOT_REF", raw, lotKey: referenceMatchKey(raw) };
  const supplier = /^([A-Za-z][A-Za-z. ]*?)\s*#?\s*(\d{4,})$/.exec(raw);
  if (supplier) return { kind: "SUPPLIER_INVOICE", raw, supplier: supplier[1].trim(), supplierInvoice: supplier[2] };
  return { kind: "OTHER", raw };
}
var TRADE_STATES = ["QUOTE", "AWAITING_HEDGE", "HEDGED", "INVOICED", "DEFERRED", "UNKNOWN"];
function deriveTradeState(cpty, cptyFill) {
  switch (cpty.kind) {
    case "QUOTE_ONLY":
      return { state: "QUOTE", fromColour: false };
    case "HEDGED":
      return { state: "HEDGED", fromColour: false };
    case "DEFERRED":
      return { state: "DEFERRED", fromColour: false };
    case "LOT_REF":
    case "SUPPLIER_INVOICE":
      return { state: "INVOICED", fromColour: false };
    case "EMPTY":
      return fillKind(cptyFill) === "BLUE" ? { state: "AWAITING_HEDGE", fromColour: true } : { state: "UNKNOWN", fromColour: false };
    default:
      return { state: "UNKNOWN", fromColour: false };
  }
}
function readCollected(cell2) {
  if (!cell2) return { collected: false, source: null, date: null };
  const value = cell2.value;
  const hasValue = value instanceof Date || typeof value === "number" && value !== 0 || typeof value === "string" && value.trim() !== "" || value === true;
  if (hasValue) return { collected: true, source: "VALUE", date: toIsoDate(value instanceof Date || typeof value === "string" ? value : null) };
  if (fillKind(cell2.fill) === "GREEN") return { collected: true, source: "FILL", date: null };
  return { collected: false, source: null, date: null };
}
var LINK_TOKEN_RE = /(?:[A-Za-z]{2}\s*-\s*)?[GS]\d{7,}/gi;
function parseDeferredLinks(...cells) {
  const out = { from: [], to: [] };
  const all = cells.filter(Boolean).join(" | ");
  const re = /deferred\s+(from|to)\s+([^|]*)/gi;
  let m;
  while ((m = re.exec(all)) !== null) {
    const refs = (m[2].match(LINK_TOKEN_RE) ?? []).map((t) => normalizeReference(t));
    const target = m[1].toLowerCase() === "from" ? out.from : out.to;
    for (const r of refs) if (!target.includes(r)) target.push(r);
  }
  return out;
}
var ALL_SOLD_RE = /\b(all\s*sold|sold\s*out|fully\s*matched|all\s*matched|matched\s*instantly|instantly\s*matched)\b/;
var CONCERN_RE = /damag|lost|missing|return|faulty|stolen/;
function parseSoldComment(comment, qty) {
  const raw = text2(comment);
  const lower2 = raw.toLowerCase();
  const none3 = { soldCount: null, allSold: false, remaining: qty, review: false, reason: null };
  if (!raw) return none3;
  if (ALL_SOLD_RE.test(lower2)) return { soldCount: qty, allSold: true, remaining: 0, review: false, reason: null };
  const counts = [...lower2.matchAll(/(\d+)\s*sold/g)].map((m) => Number(m[1]));
  if (counts.length > 0) {
    const sold = counts.reduce((a, b) => a + b, 0);
    const over = sold > qty;
    return {
      soldCount: sold,
      allSold: false,
      remaining: Math.max(0, qty - sold),
      review: over,
      reason: over ? `Comment says ${sold} sold but only ${qty} were bought.` : null
    };
  }
  const squashed = lower2.replace(/[^a-z]/g, "");
  if (squashed.includes("allsold")) {
    return { soldCount: qty, allSold: true, remaining: 0, review: true, reason: `Read "${raw}" as all sold; check the spelling.` };
  }
  if (/\bsold\b/.test(lower2)) {
    return { soldCount: qty, allSold: true, remaining: 0, review: true, reason: `"${raw}" has no number; read as all sold.` };
  }
  if (CONCERN_RE.test(lower2)) return { ...none3, review: true, reason: `Comment may affect stock: "${raw}".` };
  return none3;
}
function extractQtyAndProduct(value) {
  const s = text2(value).replace(/×/g, "x");
  if (!s) return { qty: null, product: "" };
  let m = /^(\d+)\s*x\s*(.+)$/i.exec(s);
  if (m) return { qty: Number(m[1]), product: m[2].trim() };
  m = /^(.+?)\s*x\s*(\d+)$/i.exec(s);
  if (m) return { qty: Number(m[2]), product: m[1].trim() };
  return { qty: null, product: s };
}
function fingerprint(parts) {
  const s = parts.map((p) => p === null || p === void 0 ? "" : String(p)).join("");
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}
var cellAt = (row, map, field2) => {
  const i = map[field2];
  return i === void 0 ? void 0 : row[i];
};
var valueAt = (row, map, field2) => cellAt(row, map, field2)?.value;
var orNull = (s) => s === "" ? null : s;
var isReferenceCell = (reference) => /[A-Za-z]/.test(reference);
var rowIsBlank = (row) => row.every((c) => text2(c?.value) === "");
function parseSaleRow(row, map, sourceRow) {
  const m = map;
  const reference = text2(valueAt(row, m, "reference"));
  if (!isReferenceCell(reference)) return null;
  const issues = [];
  const parsedReference = parseReference(reference);
  if (!parsedReference) issues.push("Reference is not in the expected format.");
  else if (parsedReference.role !== "SALE") issues.push("Reference looks like a purchase, not a sale.");
  const qtyAndProduct = extractQtyAndProduct(valueAt(row, m, "product"));
  const qtyCell = parseSheetNumber(valueAt(row, m, "qty"));
  const qty = qtyCell ?? qtyAndProduct.qty;
  if (qty === null || qty <= 0) issues.push("No quantity.");
  if (!qtyAndProduct.product) issues.push("No product.");
  const cptyCell = cellAt(row, m, "cpty");
  const cpty = classifyCpty(cptyCell?.value);
  const { state, fromColour } = deriveTradeState(cpty, cptyCell?.fill);
  if (state === "UNKNOWN") issues.push(cpty.kind === "OTHER" ? `CPTY "${cpty.raw}" is not recognised.` : "CPTY is empty and not marked as awaiting a hedge.");
  const sheetDate = toIsoDate(valueAt(row, m, "date"));
  const date = sheetDate && isRealTradeYear(sheetDate) ? sheetDate : null;
  if (sheetDate && !date) issues.push(`Date ${sheetDate} is not a real trade date (year before ${FIRST_TRADE_YEAR}); fix it in the sheet.`);
  else if (!date) issues.push("No date.");
  const notes = orNull(text2(valueAt(row, m, "notes")));
  const hedgingNotes = orNull(text2(valueAt(row, m, "hedgingNotes")));
  const collected = readCollected(cellAt(row, m, "collected"));
  const branchCode = orNull(text2(valueAt(row, m, "branch")).toUpperCase()) ?? parsedReference?.branch ?? null;
  const sale = {
    sourceRow,
    reference,
    parsedReference,
    branchCode,
    initials: orNull(text2(valueAt(row, m, "initials"))),
    client: text2(valueAt(row, m, "client")),
    qty,
    product: qtyAndProduct.product,
    date,
    spot: parseSheetNumber(valueAt(row, m, "spot")),
    cpty,
    state,
    stateFromColour: fromColour,
    collected,
    cost: parseSheetNumber(valueAt(row, m, "cost")),
    receipt: parseSheetNumber(valueAt(row, m, "receipt")),
    profit: parseSheetNumber(valueAt(row, m, "profit")),
    margin: parseSheetNumber(valueAt(row, m, "margin")),
    vatDue: parseSheetNumber(valueAt(row, m, "vatDue")),
    totalPrice: parseSheetNumber(valueAt(row, m, "totalPrice")),
    paid: orNull(text2(valueAt(row, m, "paid"))),
    netHedging: parseSheetNumber(valueAt(row, m, "netHedging")),
    boughtAt: parseSheetNumber(valueAt(row, m, "boughtAt")),
    soldAt: parseSheetNumber(valueAt(row, m, "soldAt")),
    notes,
    hedgingNotes,
    deferred: parseDeferredLinks(notes, cpty.raw),
    issues
  };
  return {
    ...sale,
    fingerprint: fingerprint([
      sale.client,
      sale.qty,
      sale.product,
      sale.date,
      sale.cpty.raw,
      sale.state,
      sale.collected.collected,
      sale.cost,
      sale.receipt,
      sale.boughtAt,
      sale.soldAt,
      sale.notes
    ])
  };
}
function parsePurchaseRow(row, map, sourceRow) {
  const m = map;
  const reference = text2(valueAt(row, m, "reference"));
  if (!isReferenceCell(reference)) return null;
  const issues = [];
  const parsedReference = parseReference(reference);
  if (!parsedReference) issues.push("Reference is not in the expected format.");
  else if (parsedReference.role !== "PURCHASE") issues.push("Reference looks like a sale, not a purchase.");
  const { qty: embeddedQty, product } = extractQtyAndProduct(valueAt(row, m, "product"));
  const qty = parseSheetNumber(valueAt(row, m, "qty")) ?? embeddedQty;
  if (qty === null || qty <= 0) issues.push("No quantity.");
  if (!product) issues.push("No product.");
  const comments = orNull(text2(valueAt(row, m, "comments")));
  const sold = parseSoldComment(comments, qty ?? 0);
  if (sold.review && sold.reason) issues.push(sold.reason);
  const purchase = {
    sourceRow,
    reference,
    parsedReference,
    branchCode: orNull(text2(valueAt(row, m, "branch")).toUpperCase()) ?? parsedReference?.branch ?? null,
    client: text2(valueAt(row, m, "client")),
    qty,
    product,
    received: toIsoDate(valueAt(row, m, "received")),
    datePaid: toIsoDate(valueAt(row, m, "datePaid")),
    pricePaid: parseSheetNumber(valueAt(row, m, "pricePaid")),
    pricePerItem: parseSheetNumber(valueAt(row, m, "pricePerItem")),
    hedgedAt: parseSheetNumber(valueAt(row, m, "hedgedAt")),
    melt: valueAt(row, m, "melt") === true || /^(true|yes|y|melt)$/i.test(text2(valueAt(row, m, "melt"))),
    comments,
    sold,
    issues
  };
  return {
    ...purchase,
    fingerprint: fingerprint([purchase.client, purchase.qty, purchase.product, purchase.received, purchase.pricePaid, purchase.hedgedAt, purchase.comments])
  };
}

// src/tradesheet-import.schema.ts
import { z as z28 } from "zod";
var CellValueSchema = z28.union([z28.string().max(4e3), z28.number(), z28.boolean(), z28.null()]);
var TradesheetTabSchema = z28.object({
  name: z28.string().min(1).max(100),
  /** 1-based row number of the header row in the sheet. */
  headerRow: z28.number().int().min(1),
  headers: z28.array(CellValueSchema).max(80),
  rows: z28.array(
    z28.object({
      /** 1-based row number in the sheet, for messages and traceability. */
      row: z28.number().int().min(1),
      cells: z28.array(CellValueSchema).max(80),
      /** Background colour (ARGB) by column index, only for cells whose colour means something. */
      fills: z28.record(z28.string().max(4), z28.string().max(12)).optional()
    })
  ).max(6e3)
});
var TradesheetImportRequestSchema = z28.object({
  fileName: z28.string().min(1).max(300),
  /** The month the file covers, "2026-10". */
  sheetMonth: z28.string().max(7).regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use the form 2026-10"),
  source: z28.enum(["TRADESHEET", "BACKFILL"]).default("TRADESHEET"),
  // The July copy has 25 tabs, most of them scratch tabs sent empty so the preview can name them as skipped.
  tabs: z28.array(TradesheetTabSchema).min(1).max(60)
});
var PLAN_ROW_STATUSES = ["ADDED", "CHANGED", "RESTORED", "MISSING", "UNCHANGED"];
var PlanRowStatusEnum = z28.enum(PLAN_ROW_STATUSES);
var PlanCountsSchema = z28.object({
  added: z28.number(),
  changed: z28.number(),
  restored: z28.number(),
  unchanged: z28.number(),
  missing: z28.number(),
  flagged: z28.number(),
  /** Unchanged rows whose product or issues the commit will rewrite. */
  refreshed: z28.number().default(0)
});
var PlanRowSchema = z28.object({
  reference: z28.string(),
  sourceRow: z28.number(),
  status: PlanRowStatusEnum,
  /** Fields that differ from what Goldilocks holds, for CHANGED rows. */
  changedFields: z28.array(z28.string()),
  issues: z28.array(z28.string()),
  /** The state (or collected flag) was read from a cell colour. The preview marks these. */
  fromColour: z28.boolean(),
  state: z28.enum(TRADE_STATES).nullable(),
  /** The same reference appears more than once in this file. */
  duplicate: z28.boolean()
});
var TabPlanSchema = z28.object({
  name: z28.string(),
  kind: z28.enum(["IE_GOLD_SALES", "IE_SILVER_SALES", "IE_GOLD_PURCHASES", "IE_SILVER_PURCHASES"]).nullable(),
  /** Why the tab is not imported, or what is wrong with its header. Empty when the tab is read. */
  problems: z28.array(z28.string()),
  counts: PlanCountsSchema,
  /** Rows worth showing: everything except clean unchanged rows. */
  rows: z28.array(PlanRowSchema),
  /** Product texts that matched no pricing product, with how many rows use each. */
  unmatchedProducts: z28.array(z28.object({ text: z28.string(), rows: z28.number() })),
  /** Rows with a product text, by how the product was found: a saved name decision, a built-in rule, or neither. */
  productMatches: z28.object({ saved: z28.number(), rule: z28.number(), none: z28.number(), notProduct: z28.number() })
});
var TradesheetImportPlanSchema = z28.object({
  fileName: z28.string(),
  sheetMonth: z28.string(),
  tabs: z28.array(TabPlanSchema),
  totals: PlanCountsSchema,
  /** Things to know about the whole file, e.g. that no saved product-name decisions exist yet. */
  warnings: z28.array(z28.string())
});
var AllocationSummarySchema = z28.object({
  /** Lots whose allocation was recomputed. */
  lotsChecked: z28.number(),
  /** Sales now linked to the lot their CPTY names. */
  salesLinked: z28.number(),
  /** Sales that name a purchase line which is not in the imported data (an older month, or a typo). */
  lotNotImported: z28.number(),
  /** Lots where the sales took more items than were bought. */
  overAllocated: z28.number(),
  /** Lots where the sheet's "N sold" comment disagrees with what the sales took. */
  soldMismatches: z28.number()
});
var TradesheetImportResultSchema = z28.object({
  batchId: z28.number(),
  plan: TradesheetImportPlanSchema,
  allocation: AllocationSummarySchema
});

// src/tradesheet-browse.schema.ts
import { z as z29 } from "zod";
var BrowseQueryShape = {
  /** Reference, client or product. Sent in a POST body so a client's name never reaches the address bar. */
  q: z29.string().trim().max(100).optional(),
  metal: z29.enum(["GOLD", "SILVER", "PGM"]).optional(),
  offset: z29.number().int().min(0).default(0),
  limit: z29.number().int().min(1).max(200).default(50)
};
var TradesheetSalesQuerySchema = z29.object(BrowseQueryShape);
var TRADESHEET_LOT_VIEWS = ["ALL", "IN_STOCK", "REVIEW"];
var TradesheetLotsQuerySchema = z29.object({
  ...BrowseQueryShape,
  view: z29.enum(TRADESHEET_LOT_VIEWS).default("ALL")
});
var TradesheetSaleSchema = z29.object({
  id: z29.number(),
  reference: z29.string(),
  metal: z29.enum(["GOLD", "SILVER", "PGM"]),
  branchCode: z29.string().nullable(),
  client: z29.string(),
  date: z29.string().nullable(),
  qty: z29.number().nullable(),
  product: z29.string(),
  state: z29.enum(TRADE_STATES),
  /** The CPTY cell as written. */
  cpty: z29.string().nullable(),
  /** The purchase line CPTY names, in compared form. Null when CPTY names none. */
  lotKey: z29.string().nullable(),
  /** The imported lot, null when CPTY names none or names one that is not imported. */
  lot: z29.object({ id: z29.number(), reference: z29.string(), qty: z29.number().nullable(), left: z29.number().nullable() }).nullable(),
  missingFromImport: z29.boolean(),
  /** The sale was deferred to another row, which is where its lot gets named. */
  carriedOver: z29.boolean().optional()
});
var TradesheetLotSchema = z29.object({
  id: z29.number(),
  reference: z29.string(),
  metal: z29.enum(["GOLD", "SILVER", "PGM"]),
  branchCode: z29.string().nullable(),
  /** Who the goods were bought from. */
  client: z29.string(),
  received: z29.string().nullable(),
  qty: z29.number().nullable(),
  product: z29.string(),
  /** Items the imported sales took. */
  sold: z29.number(),
  /** Null when the quantity is unknown, or the row repeats a reference and its sales are counted on the first row. */
  left: z29.number().nullable(),
  overBy: z29.number(),
  comment: z29.string().nullable(),
  /** The "N sold" figure read from the comment, null when it says none. */
  commentSold: z29.number().nullable(),
  /** The comment and the sales disagree about how much was sold. */
  disagrees: z29.boolean(),
  repeat: z29.boolean(),
  missingFromImport: z29.boolean()
});
var TradesheetSalesListSchema = z29.object({ total: z29.number(), rows: z29.array(TradesheetSaleSchema) });
var TradesheetLotsListSchema = z29.object({
  total: z29.number(),
  /** Lots needing review under the same search and metal, whichever view is open. */
  reviewTotal: z29.number(),
  rows: z29.array(TradesheetLotSchema)
});
var TradesheetLotDetailSchema = z29.object({ lot: TradesheetLotSchema, sales: z29.array(TradesheetSaleSchema) });
var canFindPLine = (s) => !s.lot && !s.carriedOver && s.state !== "QUOTE" && !(s.state === "INVOICED" && !s.lotKey);
var TradesheetPLineSchema = z29.object({
  lot: TradesheetLotSchema,
  /** The product cell reads the same as the sale's. False: a different wording matched to the same product. */
  sameName: z29.boolean(),
  sameBranch: z29.boolean(),
  /** The lot has enough left for the whole sale. Null when the sale gives no quantity. */
  covers: z29.boolean().nullable(),
  /** The lot was received after the sale's date. */
  receivedAfterSale: z29.boolean(),
  /** The lot's Comments cell says more than a plain "N sold", for example that an item is damaged. */
  checkComment: z29.boolean(),
  /** What the lot's Comments cell would read with this sale, only when that loses nothing written there. Null when a person has to work it out. */
  soldComment: z29.string().nullable()
});
var TradesheetPLinesSchema = z29.object({
  sale: TradesheetSaleSchema,
  /** False when the sale's product text was never read, so nothing can be matched to it. */
  productKnown: z29.boolean(),
  /** Lots that fit, of which `rows` holds the best. */
  total: z29.number(),
  rows: z29.array(TradesheetPLineSchema)
});

// src/product-order.ts
var METAL_RANK = { GOLD: 0, SILVER: 1, PLATINUM: 2, PALLADIUM: 3 };
var FEATURED_GRAMS = [GRAMS_PER_TROY_OUNCE, 100];
var featuredRank = (grams) => {
  const i = FEATURED_GRAMS.findIndex((g) => Math.abs(g - grams) <= Math.max(0.05, g * 5e-3));
  return i === -1 ? FEATURED_GRAMS.length : i;
};
function compareKeys(a, b) {
  return a.metal - b.metal || featuredRank(a.grams) - featuredRank(b.grams) || b.grams - a.grams || a.name.localeCompare(b.name);
}
function compareProducts(a, b) {
  return compareKeys({ metal: METAL_RANK[a.metalType], grams: a.weight, name: a.name }, { metal: METAL_RANK[b.metalType], grams: b.weight, name: b.name }) || a.id - b.id;
}
var STOCK_METAL_RANK = { GOLD: 0, SILVER: 1, PGM: 2 };
function compareStockLabels(a, b) {
  const key = (x) => ({
    metal: x.metal ? STOCK_METAL_RANK[x.metal] : 3,
    grams: parseWeightGrams(x.label) ?? -1,
    name: x.label
  });
  return compareKeys(key(a), key(b));
}

// src/import-workbook.schema.ts
import { z as z30 } from "zod";
var IMPORT_SCHEMA_VERSION = "1.1";
var oneOf = (...v) => ({ oneOf: v });
var SYSTEMS = ["ZOHO", "BC"];
var CPTY_KINDS = ["LOT_REF", "QUOTE_ONLY", "DEFERRED", "SUPPLIER_INVOICE", "HEDGED", "EMPTY", "OTHER"];
var COLLECTED_FLAGS = ["YES", "NO", "CHECK"];
var LINK_TYPES = [
  "trade_lot",
  "invoice_line_trade",
  "line_serial_bc_tracking",
  "trade_supplier_invoice",
  "stock_bar_bc_tracking",
  "safe_trade",
  "serial_customer_safe",
  "serial_stock_bar",
  "lot_supplier_invoice",
  "bc_trade"
];
var LINK_CONFIDENCES = ["EXACT", "PROBABLE"];
var SAFE_STATUSES = ["ALLOCATED", "COLLECTED", "ORDERED", "TO_ORDER"];
var sys = oneOf(...SYSTEMS);
var flag = oneOf(...COLLECTED_FLAGS);
var IMPORT_TABLE_SPECS = {
  trades: {
    id: "s",
    system: sys,
    branch_code: "s",
    ref_month: "m",
    source_month: "m",
    region: "s",
    metal: "s",
    branch: "s",
    initials: "s",
    client_code: "s",
    qty: "n",
    product_text: "s",
    product_norm: "s",
    date: "d",
    spot: "n",
    cpty_raw: "s",
    cpty_kind: oneOf(...CPTY_KINDS),
    hedged_order: "b",
    lot_key: "s",
    lot_id: "s",
    supplier_invoice_id: "s",
    receipt: "n",
    cost: "n",
    profit: "n",
    margin: "n",
    paid_by: "s",
    collected_raw: "s",
    collected_fill: "s",
    cpty_fill: "s",
    collected_flag: flag,
    collected_source: "s",
    notes: "s",
    reference: "s",
    reference_key: "s",
    occurrence: "i",
    source_file: "s",
    source_tab: "s",
    source_row: "i",
    issues: "s"
  },
  purchase_lots: {
    id: "s",
    system: sys,
    branch_code: "s",
    region: "s",
    metal: "s",
    branch: "s",
    seller_code: "s",
    supplier_invoice_id: "s",
    qty: "n",
    product_text: "s",
    product_norm: "s",
    received: "d",
    date_paid: "d",
    price_paid: "n",
    price_per_item: "n",
    hedged_at: "s",
    comments_raw: "s",
    comment_sold_qty: "n",
    comment_all_sold: "b",
    reference: "s",
    reference_key: "s",
    core_key: "s",
    occurrence: "i",
    source_file: "s",
    source_tab: "s",
    source_row: "i",
    issues: "s"
  },
  supplier_invoices: { id: "s", supplier: "s", number: "s", first_date: "d", last_date: "d", trade_rows: "i", lot_rows: "i" },
  invoices: { id: "s", system: sys, date: "d", customer_code: "s", status: "s", sales_order_number: "s", total: "n", line_count: "i" },
  invoice_lines: {
    id: "s",
    system: sys,
    invoice_id: "s",
    line_no: "i",
    date: "d",
    customer_code: "s",
    qty: "n",
    item_name: "s",
    product_norm: "s",
    unit_price: "n",
    line_total: "n",
    item_desc: "s",
    collected_flag: flag,
    collected_date: "d",
    refinery_detected: "s",
    delivered_brinks: "b",
    sold_back: "b",
    refs_found: "s",
    source_row: "i"
  },
  line_serials: { id: "s", invoice_line_id: "s", serial: "s", serial_norm: "s", refinery: "s", collected_flag: flag, collected_date: "d" },
  payments: {
    id: "s",
    system: sys,
    invoice_id: "s",
    customer_code: "s",
    zoho_customer_id: "s",
    date: "d",
    invoice_date: "d",
    amount: "n",
    invoice_amount: "n",
    mode: "s",
    reference: "s",
    type: "s"
  },
  purchase_orders: {
    id: "s",
    system: sys,
    po_number: "s",
    line_no: "i",
    date: "d",
    vendor_number: "s",
    vendor_code: "s",
    item_name: "s",
    product_norm: "s",
    qty_ordered: "n",
    qty_received: "n",
    qty_billed: "n",
    price: "n",
    item_total: "n",
    status: "s",
    reference: "s"
  },
  stock_bars: {
    id: "s",
    snapshot: "s",
    metal: "s",
    branch: "s",
    weight_label: "s",
    refinery: "s",
    serial: "s",
    serial_norm: "s",
    grams: "n",
    confirmed: "s",
    sold_tick: "b",
    details: "s",
    source_row: "i"
  },
  stock_coins: {
    id: "s",
    snapshot: "s",
    metal: "s",
    branch: "s",
    item: "s",
    product_norm: "s",
    qty_prev: "n",
    qty_counted: "n",
    qty_allocated_since: "n",
    qty_final: "n",
    counts_json: "s",
    details: "s",
    source_row: "i"
  },
  bc_journal_lines: {
    id: "s",
    snapshot: "s",
    item_no: "s",
    description: "s",
    location_code: "s",
    qty_calculated: "n",
    counted_normal: "n",
    counted_customer: "n",
    variance: "n",
    reason: "s",
    serials_checked: "s",
    serial_note: "s",
    batch_name: "s",
    posting_date: "d",
    document_no: "s",
    source_row: "i"
  },
  bc_tracking_entries: {
    id: "s",
    snapshot: "s",
    entry_no: "s",
    item_no: "s",
    location_code: "s",
    serial_no: "s",
    serial_norm: "s",
    lot_no: "s",
    remaining_quantity: "n",
    posting_date: "d",
    document_no: "s",
    entry_type: "s",
    source_row: "i"
  },
  bc_items: { id: "s", description: "s", product_norm: "s", refinery_hint: "s", source_row: "i" },
  zoho_products: { id: "s", sku: "s", item_name: "s", product_norm: "s", metal: "s", qty_sold: "n", amount: "n", avg_price: "n" },
  customer_safe_items: {
    id: "s",
    metal: "s",
    snapshot: "s",
    system: sys,
    branch_code: "s",
    status_raw: "s",
    status_norm: oneOf(...SAFE_STATUSES),
    branch: "s",
    date: "d",
    client_code: "s",
    reference: "s",
    reference_core: "s",
    qty: "n",
    product_text: "s",
    product_norm: "s",
    refinery: "s",
    serials: "s",
    notes: "s",
    source_row: "i"
  },
  bc_sales_orders: {
    id: "s",
    system: sys,
    branch_code: "s",
    snapshot: "s",
    snapshot_date: "d",
    bc_customer_no: "s",
    client_code: "s",
    ext_doc_no: "s",
    ext_doc_core: "s",
    location: "s",
    doc_date: "d",
    amount: "n",
    amount_incl_vat: "n",
    prepaid: "n",
    remaining: "n",
    paid: "b"
  },
  links: {
    id: "s",
    link_type: oneOf(...LINK_TYPES),
    from_table: "s",
    from_id: "s",
    to_table: "s",
    to_id: "s",
    method: "s",
    confidence: oneOf(...LINK_CONFIDENCES),
    note: "s"
  },
  customers: { id: "s", zoho_number: "s", zoho_status: "s", currency: "s", sources: "s", rows: "i" },
  vendors: { id: "s", zoho_number: "s", zoho_status: "s", currency: "s", sources: "s", rows: "i" },
  product_aliases: { id: "s", suggested_key: "s", example_text: "s", refinery: "s", uses: "i", sources: "s" }
};
var IMPORT_TABLE_NAMES = Object.keys(IMPORT_TABLE_SPECS);
var OPTIONAL_COLUMNS = {
  invoice_lines: ["refinery_detected"],
  product_aliases: ["refinery"]
};
var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
var MONTH_RE = /^\d{4}-\d{2}$/;
function kindSchema(kind) {
  if (kind === "s") return z30.string().nullable();
  if (kind === "n") return z30.number().finite().nullable();
  if (kind === "i") return z30.number().int().nullable();
  if (kind === "b") return z30.boolean().nullable();
  if (kind === "d") return z30.string().regex(DATE_RE).nullable();
  if (kind === "m") return z30.string().regex(MONTH_RE).nullable();
  return z30.enum(kind.oneOf).nullable();
}
var ImportTableSchemas = Object.fromEntries(
  IMPORT_TABLE_NAMES.map((name) => [
    name,
    z30.strictObject(Object.fromEntries(Object.entries(IMPORT_TABLE_SPECS[name]).map(([col, kind]) => [col, kindSchema(kind)])))
  ])
);
var ImportMetaSchema = z30.object({ schema_version: z30.literal(IMPORT_SCHEMA_VERSION) });
var ImportRowIssueCodeSchema = z30.enum([
  "BAD_NUMBER",
  "BAD_INTEGER",
  "BAD_BOOLEAN",
  "BAD_DATE",
  "IMPOSSIBLE_DATE",
  "BAD_VALUE",
  "EMAIL_OR_URL"
]);
var ImportRowIssueSchema = z30.object({
  table: z30.string(),
  /** 1-based sheet row (the header is row 1). */
  row: z30.number().int(),
  column: z30.string(),
  code: ImportRowIssueCodeSchema,
  /** Raw cell text for dates, numbers and flags only; never set for emails or free text. */
  raw: z30.string().optional()
});

// src/import-workbook.ts
var MAX_LISTED_ISSUES = 500;
var MIN_YEAR = 1990;
var MAX_YEAR = 2100;
var EMAIL_RE = /[^\s@]+@[^\s@]+\.[^\s@]+/;
var URL_RE = /\bhttps?:\/\/|\bwww\./i;
var ok = (value) => ({ value });
var bad = (issue, raw) => ({ value: null, issue, raw: String(raw).slice(0, 40) });
function isEmpty(v) {
  return v === void 0 || v === null || typeof v === "string" && v.trim() === "";
}
function ymd(y, m, d) {
  if (y < MIN_YEAR || y > MAX_YEAR || m < 1 || m > 12) return null;
  if (d !== null && (d < 1 || d > new Date(Date.UTC(y, m, 0)).getUTCDate())) return null;
  const p = (n, w = 2) => String(n).padStart(w, "0");
  return d === null ? `${y}-${p(m)}` : `${y}-${p(m)}-${p(d)}`;
}
function dateParts(v) {
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return null;
    return { y: v.getUTCFullYear(), m: v.getUTCMonth() + 1, d: v.getUTCDate(), hasDay: true };
  }
  if (typeof v === "number") {
    if (v < 2e4 || v > 8e4) return null;
    return dateParts(new Date(Math.round((v - 25569) * 864e5)));
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{1,4})-(\d{1,2})(?:-(\d{1,2}))?(?!\d)/);
  if (m) return { y: +m[1], m: +m[2], d: m[3] ? +m[3] : null, hasDay: Boolean(m[3]) };
  m = s.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{2,4})$/);
  if (m) return { y: m[3].length === 2 ? 2e3 + +m[3] : +m[3], m: +m[2], d: +m[1], hasDay: true };
  return null;
}
function coerceCell(kind, v) {
  if (isEmpty(v)) return ok(null);
  if (kind === "s") {
    let s;
    if (v instanceof Date) s = Number.isNaN(v.getTime()) ? "" : v.toISOString().slice(0, 10);
    else if (typeof v === "boolean") s = v ? "TRUE" : "FALSE";
    else s = String(v).trim();
    if (EMAIL_RE.test(s) || URL_RE.test(s)) return { value: s, issue: "EMAIL_OR_URL" };
    return ok(s);
  }
  if (kind === "n" || kind === "i") {
    let n;
    if (typeof v === "number") n = v;
    else {
      let t2 = String(v).replace(/[€£$\s]/g, "");
      if (/^-?\d+,\d{1,2}$/.test(t2)) t2 = t2.replace(",", ".");
      else t2 = t2.replace(/,/g, "");
      n = t2 === "" ? NaN : Number(t2);
    }
    if (!Number.isFinite(n)) return bad("BAD_NUMBER", v);
    if (kind === "i" && !Number.isInteger(n)) return bad("BAD_INTEGER", v);
    return ok(n);
  }
  if (kind === "b") {
    if (typeof v === "boolean") return ok(v);
    const t2 = String(v).trim().toUpperCase();
    if (t2 === "TRUE" || t2 === "1") return ok(true);
    if (t2 === "FALSE" || t2 === "0") return ok(false);
    return bad("BAD_BOOLEAN", v);
  }
  if (kind === "d" || kind === "m") {
    const p = dateParts(v);
    if (!p) return bad("BAD_DATE", v);
    const shown = v instanceof Date ? v.toISOString().slice(0, 10) : v;
    if (kind === "d" && !p.hasDay) return bad("BAD_DATE", shown);
    const out = ymd(p.y, p.m, kind === "d" ? p.d : null);
    return out === null ? bad("IMPOSSIBLE_DATE", shown) : ok(out);
  }
  const t = String(v).trim().toUpperCase();
  const canonical = kind.oneOf.find((o) => o.toUpperCase() === t);
  return canonical !== void 0 ? ok(canonical) : bad("BAD_VALUE", v);
}
var LINK_KEY_COLUMNS = ["link_type", "confidence"];
function emptyTables() {
  return Object.fromEntries(IMPORT_TABLE_NAMES.map((n) => [n, []]));
}
function readImportWorkbook(sheets) {
  const schemaErrors = [];
  const tables = emptyTables();
  const issues = [];
  const issueTotals = {};
  const droppedRows = {};
  let schemaVersion = null;
  const metaRows = sheets["meta"];
  if (!metaRows) schemaErrors.push('Missing sheet "meta".');
  else {
    for (const r of metaRows.slice(1)) if (String(r[0] ?? "").trim() === "schema_version") schemaVersion = String(r[1] ?? "").trim() || null;
    if (schemaVersion !== IMPORT_SCHEMA_VERSION) {
      schemaErrors.push(`Unsupported schema version "${schemaVersion ?? "none"}" (expected ${IMPORT_SCHEMA_VERSION}).`);
    }
  }
  for (const name of IMPORT_TABLE_NAMES) {
    const rows = sheets[name];
    if (!rows || rows.length === 0) {
      schemaErrors.push(`Missing sheet "${name}".`);
      continue;
    }
    const spec = IMPORT_TABLE_SPECS[name];
    const header = rows[0].map((h) => String(h ?? "").trim());
    const optional = OPTIONAL_COLUMNS[name] ?? [];
    const missing = Object.keys(spec).filter((c) => !header.includes(c) && !optional.includes(c));
    const unknown = header.filter((h) => h !== "" && !(h in spec));
    if (missing.length || unknown.length) {
      const parts = [];
      if (missing.length) parts.push(`missing column(s) ${missing.join(", ")}`);
      if (unknown.length) parts.push(`unknown column(s) ${unknown.join(", ")}`);
      schemaErrors.push(`Sheet "${name}": ${parts.join("; ")}.`);
      continue;
    }
    const colIndex = header.map((h) => h in spec ? h : null);
    const out = tables[name];
    for (let r = 1; r < rows.length; r++) {
      const cells = rows[r];
      if (cells.every(isEmpty)) continue;
      const row = Object.fromEntries(Object.keys(spec).map((c) => [c, null]));
      let drop = false;
      colIndex.forEach((col, i) => {
        if (!col) return;
        const res = coerceCell(spec[col], cells[i]);
        row[col] = res.value;
        if (!res.issue) return;
        const key = `${name}.${res.issue}`;
        issueTotals[key] = (issueTotals[key] ?? 0) + 1;
        if (issues.length < MAX_LISTED_ISSUES) {
          issues.push({ table: name, row: r + 1, column: col, code: res.issue, ...res.raw !== void 0 && res.issue !== "EMAIL_OR_URL" ? { raw: res.raw } : {} });
        }
        if (name === "links" && LINK_KEY_COLUMNS.includes(col)) drop = true;
      });
      if (drop) droppedRows[name] = (droppedRows[name] ?? 0) + 1;
      else out.push(row);
    }
  }
  const counts = Object.fromEntries(IMPORT_TABLE_NAMES.map((n) => [n, tables[n].length]));
  const total = (code) => Object.entries(issueTotals).filter(([k]) => k.endsWith(`.${code}`)).reduce((s, [, n]) => s + n, 0);
  return {
    ok: schemaErrors.length === 0,
    schemaErrors,
    schemaVersion,
    tables,
    counts,
    issues,
    issueTotals,
    droppedRows,
    warnings: { emailOrUrlCells: total("EMAIL_OR_URL"), impossibleDates: total("IMPOSSIBLE_DATE") }
  };
}

// src/unredact.ts
var REDACTED_CODE_COLUMNS = {
  trades: ["client_code"],
  purchase_lots: ["seller_code"],
  invoices: ["customer_code"],
  invoice_lines: ["customer_code"],
  payments: ["customer_code"],
  purchase_orders: ["vendor_code"],
  customer_safe_items: ["client_code"],
  bc_sales_orders: ["client_code"]
};
var REDACTED_NAME_TABLES = ["customers", "vendors"];
var REDACTED_TEXT_COLUMNS = {
  trades: ["notes", "cpty_raw", "reference", "collected_raw", "paid_by"],
  purchase_lots: ["comments_raw", "reference"],
  invoice_lines: ["item_desc"],
  payments: ["reference"],
  purchase_orders: ["reference"],
  customer_safe_items: ["notes", "reference", "serials"],
  stock_bars: ["details"],
  stock_coins: ["details"],
  bc_journal_lines: ["description", "reason", "serial_note"],
  links: ["note"]
};
var CODE = /^[CV]\d{6}$/;
var CODE_IN_TEXT = /\b[CV]\d{6}\b/g;
function unredactTables(tables, mapRows) {
  const names = /* @__PURE__ */ new Map();
  for (const m of mapRows) {
    const code = m.code?.trim();
    const original = m.original?.trim();
    if (code && original) names.set(code, original);
  }
  const unmapped = /* @__PURE__ */ new Set();
  let replaced = 0;
  const checkCode = (v) => {
    if (CODE.test(v) && !names.has(v)) unmapped.add(v);
  };
  const swapText = (v) => v.replace(CODE_IN_TEXT, (code) => {
    const name = names.get(code);
    if (name === void 0) {
      unmapped.add(code);
      return code;
    }
    replaced++;
    return name;
  });
  const out = {};
  for (const [table, rows] of Object.entries(tables)) {
    if (!rows) continue;
    const codeCols = REDACTED_CODE_COLUMNS[table] ?? [];
    const textCols = REDACTED_TEXT_COLUMNS[table] ?? [];
    const isPeople = REDACTED_NAME_TABLES.includes(table);
    if (codeCols.length === 0 && textCols.length === 0 && !isPeople) {
      out[table] = rows;
      continue;
    }
    out[table] = rows.map((row) => {
      let next = null;
      for (const col of codeCols) {
        const v = row[col];
        if (typeof v === "string") checkCode(v);
      }
      if (isPeople) {
        const id4 = String(row["id"] ?? "");
        checkCode(id4);
        next = { ...row, name: names.get(id4) ?? id4 };
        if (names.has(id4)) replaced++;
      }
      for (const col of textCols) {
        const v = row[col];
        if (typeof v === "string") {
          const s = swapText(v);
          if (s !== v) (next ??= { ...row })[col] = s;
        }
      }
      return next ?? row;
    });
  }
  return { tables: out, unmappedCodes: [...unmapped].sort(), replaced };
}

// src/product-text.ts
function normaliseProductText(text4) {
  return String(text4 || "").toLowerCase().replace(/[()]/g, " ").replace(/\b20\d\d\b/g, " ").replace(/krugerrands/g, "krugerrand").replace(/\bounces?\b/g, "oz").replace(/\bgrams?\b/g, "g").replace(/(\d)\s+(oz|g|kg)\b/g, "$1$2").replace(/\b(gold|silver)?\s*(bullion bar|gold bar|bar)\b/g, " bar ").replace(/\b(gold|investment grade|bullion|coin|coins)\b/g, " ").replace(/[^a-z0-9/.]+/g, " ").replace(/\s+/g, " ").trim().split(" ").map((w) => /^[a-z]{4,}$/.test(w) && /s$/.test(w) && !/(ss|us|is)$/.test(w) ? w.slice(0, -1) : w).join(" ");
}
var PRODUCT_NORM_EXAMPLES = [
  ["Full Sovereign", "full sovereign"],
  ["Sovereign (Full)", "sovereign full"],
  ["1oz Gold Krugerrand Coin 2023", "1oz krugerrand"],
  ["1/2 oz Philharmonics", "1/2oz philharmonic"],
  ["10 gram gold bars", "10g bar"],
  ["1oz (31.1g) Gold Bar - PAMP", "1oz 31.1g bar pamp"],
  ["Half Ounce (15.5g) Gold Bar", "half oz 15.5g bar"],
  ["Investment Grade Gold Bullion (grams)", "g"],
  ["Silver - 1oz Coins -", "silver 1oz"],
  ["1oz Trees of Life (Mixed Years)", "1oz tree of life mixed year"],
  ["St Gaudens", "st gauden"],
  ["Lunar Series", "lunar serie"],
  ["#REF!", "ref"],
  ["5469.18", "5469.18"],
  ["", ""],
  ["1KG Bar", "1kg bar"],
  ["2.5g Bar", "2.5g bar"]
];
function aliasOk(text4, key) {
  const t = String(text4 ?? "").trim();
  const k = String(key ?? "");
  if (/^#[A-Z/0-9]+[!?]?$/i.test(t)) return false;
  if (k.replace(/[^a-z]/gi, "").length < 3) return false;
  if (/[,&+;]|\band\b/i.test(t)) return false;
  if (/investment/i.test(k)) return false;
  if (k.includes("|")) return false;
  return true;
}

// src/product-rules.ts
function metalInText(text4) {
  const s = String(text4 ?? "").toLowerCase();
  const found = /* @__PURE__ */ new Set();
  if (/\bgold\b/.test(s)) found.add("GOLD");
  if (/\bsilver\b/.test(s)) found.add("SILVER");
  if (/\bplatinum\b/.test(s)) found.add("PLATINUM");
  if (/\bpalladium\b/.test(s)) found.add("PALLADIUM");
  return found.size === 1 ? [...found][0] : null;
}
var WEIGHT_RE = /(?<![\d./])(\d+\/\d+|\d+(?:\.\d+)?)(oz|g|kg)\b/g;
var FRACTIONS = /* @__PURE__ */ new Set(["1/10OZ", "1/4OZ", "1/2OZ"]);
var BAR_BRANDS = /\b(pamp|valcambi|metalor|umicore|argor|heraeus|nadir|combi|combibar|credit suisse|baird|hafner|johnson matthey|rand refinery)\b/;
var UNKNOWN_COINS = /\b(buffalo|panda|angel|lunar|gauden|double eagle|ducat|isle of man|libertad)\b/;
function weightsOf(key) {
  const out = [];
  if (/\bhalf oz\b/.test(key)) out.push("1/2OZ");
  if (/\bquarter oz\b/.test(key)) out.push("1/4OZ");
  if (/\btenth oz\b/.test(key)) out.push("1/10OZ");
  for (const m of key.matchAll(WEIGHT_RE)) out.push(`${m[1]}${m[2]}`.toUpperCase());
  return [...new Set(out)];
}
function designOf(key, metal) {
  const pgm = metal === "PLATINUM" || metal === "PALLADIUM";
  if (/\bkrugerrand\b/.test(key)) return "KRUGERRAND";
  if (/\bmaple/.test(key)) return pgm ? "MAPLE" : "MAPLELEAF";
  if (/\bbritannia\b/.test(key)) return "BRITANNIA";
  if (/\bkangaroo\b/.test(key)) return "KANGAROO";
  if (/\b(philharmonic|phil)\b/.test(key)) return "PHILHARMONIC";
  if (/\btree\b/.test(key) && /\blife\b/.test(key)) return "TREEOFLIFE";
  if (/\beagle\b/.test(key)) return "USEAGLE";
  if (/\bqueen/.test(key) && /\bbeast/.test(key)) return "QUEENSBEASTS";
  return null;
}
function sovereignSku(key) {
  if (/\b(quarter|quintuple|eighth|eight)\b/.test(key)) return null;
  if (/\bhalf\b/.test(key)) return "GOLD-HALF-SOVEREIGN-COIN";
  if (/\bdouble\b/.test(key)) return "GOLD-DOUBLE-SOVEREIGN-COIN";
  return "GOLD-FULL-SOVEREIGN-COIN";
}
function pricingSkuFor(text4, metal) {
  const raw = String(text4 ?? "").toLowerCase();
  if (/[,&+;]|\band\b/.test(raw)) return null;
  const key = normaliseProductText(raw);
  if (!key) return null;
  const metalFromText = metalInText(raw);
  const M = metalFromText ?? metal;
  const done = (candidates) => {
    const unique = [...new Set(candidates)];
    return unique.length > 0 ? { sku: unique[0], candidates: unique, metalFromText } : null;
  };
  if (/\bsovereign\b/.test(key)) {
    if (M !== "GOLD" || /\bsilver\b/.test(key)) return null;
    const sku = sovereignSku(key);
    return sku ? done([sku]) : null;
  }
  const weights = weightsOf(key);
  if (weights.length === 0) return null;
  const design = designOf(key, M);
  if (/\bdouble eagle\b/.test(key) || !design && UNKNOWN_COINS.test(key)) return null;
  const bonded = /\bbonded\b/.test(key);
  const coinWord = /\bcoins?\b/.test(raw);
  const isBar = /\bbar\b/.test(key) || BAR_BRANDS.test(key);
  const forWeight = (W) => {
    const out = [];
    if (design) {
      if (design === "USEAGLE" && FRACTIONS.has(W)) out.push(`${M}-${W}-US-COIN`);
      out.push(`${M}-${W}-${design}-COIN`);
      if (FRACTIONS.has(W) || W === "1G") out.push(`${M}-${W}-COIN`);
    } else if (isBar) {
      if (bonded) out.push(`${M}-${W}-BONDED-BAR`);
      out.push(`${M}-${W}-BAR`);
      if (M === "SILVER") out.push(`${W}-SILVER-BAR`);
    } else if (coinWord) {
      if (bonded) out.push(`${M}-${W}-BONDED-COIN`);
      if (M === "SILVER" && W === "1KG") out.push("SILVER-1KG-COINS-COIN");
      out.push(`${M}-${W}-COIN`);
      if (M === "SILVER") out.push(`${W}-SILVER-COIN`);
    } else if (M === "GOLD" && FRACTIONS.has(W)) {
      out.push(`GOLD-${W}-COIN`);
    }
    return out;
  };
  return done(weights.flatMap(forWeight));
}

// src/product-match-coins.ts
var GRAMS_PER_TROY_OZ = 31.1035;
function meltLabel(fineGrams) {
  return `${(fineGrams / GRAMS_PER_TROY_OZ).toFixed(4)}oz melt`;
}
var has = (t, ...w) => w.some((x) => t.has(x));
var num = (t, ...n) => n.some((x) => t.has(x));
var FOREIGN_COINS = [
  { name: "20 French Franc", fineGrams: 5.806, test: (t) => has(t, "napoleon") && !num(t, "10", "100") || has(t, "french") && has(t, "franc") && num(t, "20") },
  { name: "10 French Franc", fineGrams: 2.903, test: (t) => has(t, "napoleon") && num(t, "10") || has(t, "french") && has(t, "franc") && num(t, "10") },
  { name: "100 French Franc", fineGrams: 29.03, test: (t) => has(t, "napoleon") && num(t, "100") || has(t, "french") && has(t, "franc") && num(t, "100") },
  { name: "20 Swiss Franc (Vreneli)", fineGrams: 5.806, test: (t) => has(t, "vreneli") || has(t, "swiss") && has(t, "franc") && num(t, "20") },
  { name: "Austrian 4 Ducat", fineGrams: 13.77, test: (t) => has(t, "ducat") && num(t, "4") },
  { name: "Austrian 1 Ducat", fineGrams: 3.442, test: (t) => has(t, "ducat") && !num(t, "4") ? num(t, "1", "one") ? true : "bare" : false },
  { name: "Austrian 100 Corona", fineGrams: 30.488, test: (t) => has(t, "corona", "krone", "kronen") && num(t, "100") },
  { name: "Austrian 20 Corona", fineGrams: 6.098, test: (t) => has(t, "corona", "krone", "kronen") && num(t, "20") },
  { name: "Austrian 10 Corona", fineGrams: 3.049, test: (t) => has(t, "corona", "krone", "kronen") && num(t, "10") },
  { name: "Mexican 50 Pesos", fineGrams: 37.5, test: (t) => has(t, "centenario") || has(t, "peso") && num(t, "50") },
  { name: "Mexican 2.5 Pesos", fineGrams: 1.875, test: (t) => has(t, "dos") && has(t, "medio") || has(t, "peso") && num(t, "2.5") },
  { name: "South African 2 Rand", fineGrams: 7.322, test: (t) => has(t, "rand") && !has(t, "refinery") && num(t, "2") },
  { name: "South African 1 Rand", fineGrams: 3.661, test: (t) => has(t, "rand") && !has(t, "refinery") && num(t, "1") },
  {
    name: "US $20 Double Eagle",
    fineGrams: 30.093,
    test: (t) => has(t, "double") && has(t, "eagle") || has(t, "gauden") || has(t, "liberty") && num(t, "20", "$20") || has(t, "us") && num(t, "20", "$20") || num(t, "$20") || has(t, "dollar") && num(t, "20")
  },
  {
    name: "US $10 Eagle",
    fineGrams: 15.046,
    test: (t) => num(t, "$10") || has(t, "dollar") && num(t, "10") || num(t, "10") && has(t, "liberty", "eagle")
  },
  { name: "US $5 Half Eagle", fineGrams: 7.523, test: (t) => num(t, "$5") || has(t, "dollar") && num(t, "5") },
  { name: "US $2.5 Quarter Eagle", fineGrams: 3.762, test: (t) => num(t, "$2.5") || has(t, "dollar") && num(t, "2.5") || has(t, "indian") && has(t, "head") && num(t, "2.5") },
  { name: "German 20 Mark", fineGrams: 7.168, test: (t) => has(t, "mark") && (num(t, "20") || has(t, "german")) },
  { name: "Russian 10 Rouble", fineGrams: 7.742, test: (t) => has(t, "rouble", "ruble") && num(t, "10") },
  { name: "Russian 5 Rouble", fineGrams: 3.871, test: (t) => has(t, "rouble", "ruble") && num(t, "5") },
  { name: "Turkish 100 Kurush", fineGrams: 6.615, test: (t) => has(t, "kurush", "kurus", "piastre") && num(t, "100") },
  { name: "Saudi Guinea", fineGrams: 7.322, test: (t) => has(t, "saudi") && has(t, "guinea") }
];
function coinTokens(text4) {
  const stripped2 = text4.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/(\d)\s+(oz|ounces?|g|grams?|kg)\b/g, "$1$2");
  const out = /* @__PURE__ */ new Set();
  for (const raw of stripped2.replace(/[^a-z0-9./$]+/g, " ").split(" ")) {
    if (!raw) continue;
    let w = raw.replace(/^\.+|\.+$/g, "");
    if (/^[a-z]{4,}s$/.test(w) && !/(ss|us|is)$/.test(w)) w = w.slice(0, -1);
    if (w) out.add(w);
  }
  return out;
}
function readForeignCoin(text4) {
  const tokens = coinTokens(text4);
  let bare = null;
  for (const coin of FOREIGN_COINS) {
    const r = coin.test(tokens);
    if (r === true) return { coin, sure: true };
    if (r === "bare" && !bare) bare = coin;
  }
  return bare ? { coin: bare, sure: false } : null;
}

// src/refineries.ts
var REFINERIES = [
  { refinery: "VALCAMBI SUISSE", spellings: ["Valcambi"] },
  { refinery: "PAMP SUISSE", spellings: ["PAMP", "PAMP Suisse", "PAMP Fortuna", "PAMP Lady Fortuna", "PAMP Rosa", "PAMP Diwali", "PAMP Diawli"] },
  { refinery: "ARGOR-HERAEUS", spellings: ["Argor Heraeus", "Argor"] },
  { refinery: "HERAEUS", spellings: ["Heareus"] },
  { refinery: "UMICORE", spellings: [] },
  { refinery: "METALOR", spellings: [] },
  { refinery: "CREDIT SUISSE", spellings: [] },
  { refinery: "PERTH MINT", spellings: ["The Perth Mint", "Perth Mint Australia"] },
  { refinery: "ROYAL MINT", spellings: ["Royal Mint - Star Wars"] },
  { refinery: "BAIRD & CO", spellings: ["Baird", "Baird & Co.", "Baird and Co"] },
  { refinery: "C HAFNER", spellings: ["Hafner", "C. Hafner", "C.Hafner", "CHafner"] },
  { refinery: "JOHNSON MATTHEY", spellings: [] },
  { refinery: "MERRION GOLD", spellings: [] },
  { refinery: "NADIR", spellings: [] },
  { refinery: "OPM METALS", spellings: ["OPM"] },
  { refinery: "ASSAY OFFICE", spellings: [] },
  { refinery: "MUNZE OSTERREICH", spellings: ["M\xFCnze \xD6sterreich", "Austrian Mint"] },
  { refinery: "ELEMENTAL", spellings: [] },
  { refinery: "ROYAL CANADIAN MINT", spellings: [] },
  { refinery: "SEMPSA", spellings: [] },
  { refinery: "RAND REFINERY", spellings: [] },
  { refinery: "DEGUSSA", spellings: [] },
  { refinery: "ASAHI", spellings: ["Asahi Refining"] },
  { refinery: "ENGELHARD", spellings: [] },
  { refinery: "KANTONAL BANK", spellings: ["Kantonalbank", "Zurcher Kantonalbank"] },
  { refinery: "MELBOURNE MINT", spellings: ["The Melbourne Mint"] }
];
var NO_REFINERY = ["Best Value (Mixed Refiners)", "Mixed", "Mixed/Other", "Unknown"];
function refineryWords(s) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
}
var byWords = /* @__PURE__ */ new Map();
for (const r of REFINERIES) {
  byWords.set(refineryWords(r.refinery), r.refinery);
  for (const s of r.spellings) byWords.set(refineryWords(s), r.refinery);
}
var noRefinery = new Set(NO_REFINERY.map(refineryWords));
function listedRefinery(text4) {
  const w = refineryWords(text4);
  if (noRefinery.has(w)) return null;
  return byWords.get(w);
}
var spellingList = [...byWords.entries()].sort((a, b) => b[0].length - a[0].length);
function refineryMatch(text4) {
  const w = ` ${refineryWords(String(text4 ?? ""))} `;
  for (const [words2, canonical] of spellingList) if (w.includes(` ${words2} `)) return { refinery: canonical, words: words2 };
  return null;
}
function refineryInText(text4) {
  return refineryMatch(text4)?.refinery ?? null;
}

// src/product-match.ts
var METALS = ["GOLD", "SILVER", "PLATINUM", "PALLADIUM"];
var GRAMS_PER_OZ = 31.1034768;
var GRAMS_PER_TOLA = 11.6638;
var ZODIAC = ["rat", "ox", "tiger", "rabbit", "dragon", "snake", "horse", "goat", "sheep", "monkey", "rooster", "dog", "pig", "mouse"];
var FRACTIONS_GOLD = ["1/10oz", "1/4oz", "1/2oz", "1oz"];
var SILVER_COIN_WEIGHTS = ["1oz", "2oz", "5oz", "10oz", "1kg"];
var GOLD_SMALL = [...FRACTIONS_GOLD, "1/20oz"];
var COIN_DESIGNS = [
  { id: "sovereign:full", label: "Full Sovereign", words: ["sovereign"], metals: { GOLD: [] }, mints: ["ROYAL MINT"], fineGrams: 7.322 },
  { id: "sovereign:half", label: "Half Sovereign", words: [], metals: { GOLD: [] }, mints: ["ROYAL MINT"], fineGrams: 3.661 },
  { id: "sovereign:quarter", label: "Quarter Sovereign", words: [], metals: { GOLD: [] }, mints: ["ROYAL MINT"], fineGrams: 1.83 },
  { id: "sovereign:double", label: "Double Sovereign", words: [], metals: { GOLD: [] }, mints: ["ROYAL MINT"], fineGrams: 14.644 },
  { id: "sovereign:quintuple", label: "Quintuple Sovereign", words: [], metals: { GOLD: [] }, mints: ["ROYAL MINT"], fineGrams: 36.61 },
  {
    id: "britannia",
    label: "Britannia",
    words: ["britannia", "brit", "britania"],
    metals: { GOLD: FRACTIONS_GOLD, SILVER: SILVER_COIN_WEIGHTS, PLATINUM: ["1oz"], PALLADIUM: ["1oz"] },
    mints: ["ROYAL MINT"]
  },
  {
    id: "krugerrand",
    label: "Krugerrand",
    words: ["krugerrand", "kruger", "krug"],
    metals: { GOLD: FRACTIONS_GOLD, SILVER: SILVER_COIN_WEIGHTS, PLATINUM: ["1oz"] },
    mints: ["RAND REFINERY"]
  },
  {
    id: "treeoflife",
    label: "Tree of Life",
    words: ["cowboy"],
    allWords: ["tree", "life"],
    metals: { GOLD: [...FRACTIONS_GOLD, "1g"], SILVER: ["1oz"] },
    mints: ["MERRION GOLD"]
  },
  {
    id: "philharmonic",
    label: "Philharmonic",
    words: ["philharmonic", "philharmoniker", "phil"],
    metals: { GOLD: FRACTIONS_GOLD, SILVER: SILVER_COIN_WEIGHTS, PLATINUM: ["1oz"] },
    mints: ["MUNZE OSTERREICH"]
  },
  {
    id: "kangaroo",
    label: "Kangaroo",
    words: ["kangaroo", "nugget"],
    metals: { GOLD: [...FRACTIONS_GOLD, "2oz"], SILVER: SILVER_COIN_WEIGHTS, PLATINUM: ["1oz"] },
    mints: ["PERTH MINT"]
  },
  {
    id: "maple",
    label: "Maple Leaf",
    words: ["maple", "maplegram"],
    metals: { GOLD: [...FRACTIONS_GOLD, "1g"], SILVER: SILVER_COIN_WEIGHTS, PLATINUM: ["1oz"], PALLADIUM: ["1oz"] },
    mints: ["ROYAL CANADIAN MINT"]
  },
  {
    id: "eagle",
    label: "Eagle",
    words: ["eagle"],
    metals: { GOLD: FRACTIONS_GOLD, SILVER: SILVER_COIN_WEIGHTS, PLATINUM: ["1oz"] },
    mints: []
  },
  {
    id: "queensbeasts",
    label: "Queen's Beasts",
    words: [],
    allWords: ["queen", "beast"],
    metals: { GOLD: ["1/4oz", "1oz", "2oz", "10oz"], SILVER: ["2oz", "10oz"] },
    mints: ["ROYAL MINT"],
    noSourceDefault: true
  },
  // Bullion designs sold in several metals: the metal must come from the text, the tab or the price, never a default.
  {
    id: "panda",
    label: "Panda",
    words: ["panda"],
    metals: { GOLD: ["30g", "15g", "3g", ...GOLD_SMALL], SILVER: ["30g", "1oz"] },
    mints: ["CHINA MINT"],
    noSourceDefault: true,
    needsProduct: true
  },
  {
    id: "kookaburra",
    label: "Kookaburra",
    words: ["kookaburra"],
    metals: { GOLD: FRACTIONS_GOLD, SILVER: SILVER_COIN_WEIGHTS },
    mints: ["PERTH MINT"],
    noSourceDefault: true,
    needsProduct: true
  },
  {
    id: "koala",
    label: "Koala",
    words: ["koala"],
    metals: { GOLD: FRACTIONS_GOLD, SILVER: SILVER_COIN_WEIGHTS },
    mints: ["PERTH MINT"],
    noSourceDefault: true,
    needsProduct: true
  },
  {
    id: "lunar",
    label: "Lunar",
    words: ["lunar"],
    match: (t) => t.has("year") && ZODIAC.some((z58) => t.has(z58)),
    consume: ["the", "serie", "series", ...ZODIAC],
    metals: { GOLD: GOLD_SMALL, SILVER: SILVER_COIN_WEIGHTS },
    mints: ["PERTH MINT"],
    noSourceDefault: true,
    needsProduct: true
  },
  {
    id: "buffalo",
    label: "Buffalo",
    words: ["buffalo"],
    metals: { GOLD: ["1oz"], SILVER: ["1oz"] },
    mints: [],
    noSourceDefault: true,
    needsProduct: true
  },
  {
    id: "angel",
    label: "Angel",
    words: ["angel"],
    consume: ["isle", "man"],
    metals: { GOLD: GOLD_SMALL, SILVER: ["1oz"], PLATINUM: ["1oz"] },
    mints: [],
    noSourceDefault: true,
    needsProduct: true
  }
];
var OBSCURE_COIN_WORDS = /* @__PURE__ */ new Set([
  "libertad",
  "noble",
  "ducat",
  "gauden",
  "dragon",
  "myth",
  "legend",
  "sheep",
  "tiger",
  "rooster",
  "ox",
  "rat",
  "monkey",
  "pig",
  "horse",
  "goat",
  "snake",
  "rabbit",
  "wedge",
  "isle",
  "man",
  "proof",
  "victoria",
  "elizabeth",
  "edward",
  "george"
]);
var COUNTRY_WORDS = /* @__PURE__ */ new Set(["south", "african", "canadian", "american", "austrian", "australian", "irish", "us", "usa", "british", "uk"]);
var FILLER_WORDS = /* @__PURE__ */ new Set([
  "mixed",
  "year",
  "unc",
  "brilliant",
  "uncirculated",
  "assorted",
  "various",
  "purity",
  "carat",
  "ct",
  "k",
  "fine",
  "fineness",
  "new",
  "best",
  "value",
  "refiner",
  "refinery",
  "minted",
  "s",
  "g",
  "oz",
  "of",
  "the",
  "a",
  "x",
  "leaf",
  "standard",
  "size",
  "sized",
  "mint",
  "other",
  "africa",
  "austria",
  "switzerland",
  "australia",
  "canada",
  "vienna"
]);
var PURITY_NUMBERS = /^(999(\.9)?|9999|995|916(\.7)?|9167|91\.67|99\.99|99\.9|585|750|375|925)$/;
var NATURAL_LABELS = /* @__PURE__ */ new Set([
  "1/10oz",
  "1/4oz",
  "1/2oz",
  "1oz",
  "2oz",
  "5oz",
  "10oz",
  "100oz",
  "1000oz",
  "1/20oz",
  "1g",
  "2g",
  "2.5g",
  "3g",
  "5g",
  "10g",
  "15g",
  "20g",
  "30g",
  "50g",
  "100g",
  "250g",
  "500g",
  "1kg",
  "5kg",
  "15kg"
]);
var MELT_RE = /\b(melt|scrap|non[\s-]*lbma)\b/;
var MAYBE_NOT_A_PRODUCT_RE = /\b(account|balance|outstanding|notes?|comments?|contact|processing|invoice|inv)\b/;
var NOT_A_PRODUCT_RE = /\b(storage|fees?|shipment|shipmint|shipping|delivery|insurance|deposit|postage|courier)\b/;
function ozLabel(v) {
  const near = (a) => Math.abs(v - a) < 1e-9;
  if (near(0.1)) return "1/10oz";
  if (near(0.25)) return "1/4oz";
  if (near(0.5)) return "1/2oz";
  if (near(0.05)) return "1/20oz";
  return `${+v.toFixed(3)}oz`;
}
function gramLabel(g) {
  if (g >= 1e3 && Math.abs(g / 1e3 - Math.round(g / 1e3)) < 1e-9) return `${Math.round(g / 1e3)}kg`;
  return `${+g.toFixed(3)}g`;
}
var OZ_SNAPS = [
  [GRAMS_PER_OZ / 10, "1/10oz"],
  [GRAMS_PER_OZ / 4, "1/4oz"],
  [GRAMS_PER_OZ / 2, "1/2oz"],
  [GRAMS_PER_OZ, "1oz"],
  [GRAMS_PER_OZ * 2, "2oz"],
  [GRAMS_PER_OZ * 5, "5oz"],
  [GRAMS_PER_OZ * 10, "10oz"]
];
function readWeights(norm2) {
  const weights = [];
  let rest = norm2;
  rest = rest.replace(/(?<![\d./])(\d*\.?\d+)\s*tolas?\b/g, (_m, num4) => {
    const v = Number(num4);
    if (!Number.isFinite(v) || v <= 0) return " ";
    weights.push({ label: `${+v.toFixed(3)}tola`, grams: v * GRAMS_PER_TOLA, unit: "g" });
    return " ";
  });
  rest = rest.replace(/(?<![\d./])(\d+\/\d+|\d*\.?\d+)(oz|g|kg)\b/g, (_m, num4, unit) => {
    let v;
    if (num4.includes("/")) {
      const [a, b] = num4.split("/").map(Number);
      v = b ? a / b : NaN;
    } else v = Number(num4);
    if (!Number.isFinite(v) || v <= 0) return " ";
    if (unit === "oz") weights.push({ label: ozLabel(v), grams: v * GRAMS_PER_OZ, unit: "oz" });
    else {
      const g = unit === "kg" ? v * 1e3 : v;
      const snap = unit === "g" ? OZ_SNAPS.find(([sg]) => Math.abs(g - sg) / sg < 0.015) : void 0;
      weights.push(snap ? { label: snap[1], grams: g, unit: "g" } : { label: gramLabel(g), grams: g, unit: "g" });
    }
    return " ";
  });
  rest = rest.replace(/\b(half|quarter|tenth)\s+oz\b/g, (_m, w) => {
    const v = w === "half" ? 0.5 : w === "quarter" ? 0.25 : 0.1;
    weights.push({ label: ozLabel(v), grams: v * GRAMS_PER_OZ, unit: "oz" });
    return " ";
  });
  let bareOz = false;
  if (weights.length === 0) {
    const frac = /(?<![\d./])(1\/10|1\/4|1\/2)(?![\d./])/.exec(rest);
    if (frac) {
      const [a, b] = frac[1].split("/").map(Number);
      weights.push({ label: ozLabel(a / b), grams: a / b * GRAMS_PER_OZ, unit: "oz" });
      rest = rest.replace(frac[1], " ");
    }
  }
  if (weights.length === 0 && /(^|\s)oz(\s|$)/.test(rest)) {
    bareOz = true;
    weights.push({ label: "1oz", grams: GRAMS_PER_OZ, unit: "oz" });
    rest = rest.replace(/(^|\s)oz(?=\s|$)/g, " ");
  }
  return { weights, rest, bareOz };
}
var empty = (problem, over = {}) => ({
  empty: false,
  problem,
  notProduct: false,
  maybeNotProduct: false,
  weight: null,
  grams: null,
  metals: /* @__PURE__ */ new Set(),
  bar: false,
  coin: false,
  bonded: false,
  design: null,
  obscureWord: null,
  refinery: null,
  leftover: [],
  text: "",
  quantity: false,
  melt: false,
  certainNot: null,
  ...over
});
var stripAccents = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
function canonRefinery(text4) {
  const key = refineryWords(String(text4 ?? ""));
  if (!key || ["UNKNOWN", "N A", "NA", "NONE"].includes(key)) return null;
  const l = listedRefinery(key);
  return l === void 0 ? key : l;
}
function sovereignVariant(tokens) {
  if (tokens.has("quintuple")) return "sovereign:quintuple";
  if (tokens.has("quarter")) return "sovereign:quarter";
  if (tokens.has("double")) return "sovereign:double";
  if (tokens.has("half")) return "sovereign:half";
  return "sovereign:full";
}
function parseProductName(text4, refineryHint) {
  let raw = stripAccents(String(text4 ?? "")).toLowerCase().trim();
  let hint = refineryHint ?? null;
  const bar = raw.indexOf("|");
  if (bar >= 0) {
    hint = hint ?? raw.slice(bar + 1);
    raw = raw.slice(0, bar).trim();
  }
  if (!raw) return { ...empty("no product name"), empty: true };
  if (/^#[a-z/0-9]+[!?]?$/i.test(raw)) return empty("sheet error");
  if (/^[\d\s.,£$€%-]*$/.test(raw)) return empty("a bare number");
  if (NOT_A_PRODUCT_RE.test(raw)) return empty(null, { notProduct: true });
  if (MAYBE_NOT_A_PRODUCT_RE.test(raw)) return empty(null, { maybeNotProduct: true });
  const found = refineryMatch(raw);
  const given = canonRefinery(hint);
  const refinery = given ?? found?.refinery ?? null;
  for (let hit = found, guard = 0; hit && guard < 5; hit = refineryMatch(raw), guard++) {
    const re = new RegExp(`(?<![a-z0-9])${hit.words.toLowerCase().split(" ").join("[^a-z0-9]+")}(?![a-z0-9])`, "g");
    raw = raw.replace(re, " ");
  }
  raw = raw.replace(/best value \(?mixed refiners?\)?/g, " ");
  raw = raw.replace(/\b10z\b/g, "1oz").replace(/\bone\s*(oz|ounce)\b/g, "1oz");
  if (/\bpool sale\b/.test(raw)) return empty(null, { certainNot: "a pool sale, not a product" });
  if (/[,&+;]|\b(and|plus|or)\b/.test(raw)) return empty("several products in one name");
  let quantity = false;
  const unquantified = raw.replace(/\b(?:(?:monster|master)\s+)?(?:box|tube|case|roll|bag)?\s*(?:of\s+)?\d+\s*x\s*(?=[a-z\d])/g, " ").replace(/\s+x\s*\d+\b/g, " ");
  if (unquantified !== raw) {
    quantity = true;
    raw = unquantified.trim();
  }
  let carat = false;
  let caratCoin = false;
  raw = raw.replace(/\b(\d{1,2})\s*(?:carat|karat|ct|k)\b/g, (_m, n) => {
    carat = true;
    if (n === "22") caratCoin = true;
    return " ";
  });
  raw = raw.replace(/([a-z])\/([a-z])/g, "$1 $2").replace(/(\d)-(?=(?:oz|ounces?|g|grams?|grammes?|gms?|kg|kilos?|kilograms?)\b)/g, "$1").replace(/(\d)\s*(grams?|grammes?|gms?)\b/g, "$1g").replace(/(\d)\s*(ounces?)\b/g, "$1oz").replace(/(\d)\s*(kilos?|kilograms?)\b/g, "$1kg");
  if (/\b(copper|brass|bronze|nickel)\b/.test(raw)) return empty(null, { certainNot: "a base metal, not gold, silver, platinum or palladium" });
  const cleanText = raw;
  const norm2 = normaliseProductText(raw);
  const { weights, rest, bareOz } = readWeights(norm2);
  let weight = null;
  let grams = null;
  if (weights.length > 0) {
    const first = weights[0];
    for (const w of weights.slice(1)) {
      const ratio = w.grams / first.grams;
      const sameUnit = w.unit === first.unit;
      if (sameUnit && w.label !== first.label || Math.abs(ratio - 1) > 0.12) return empty("the name gives different weights");
    }
    const pick = weights.find((w) => NATURAL_LABELS.has(w.label)) ?? first;
    weight = pick.label;
    grams = pick.grams;
  }
  const tokens = rest.split(" ").filter(Boolean);
  const set = new Set(tokens);
  const metals = /* @__PURE__ */ new Set();
  if (/\bgold\b/.test(raw)) metals.add("GOLD");
  if (/\bsilver\b/.test(raw)) metals.add("SILVER");
  if (/\bplatinum\b/.test(raw)) metals.add("PLATINUM");
  if (/\bpalladium\b/.test(raw)) metals.add("PALLADIUM");
  if (carat) metals.add("GOLD");
  if (metals.size === 0 && weights.some((w) => w.label.endsWith("tola"))) metals.add("GOLD");
  const barWord = set.has("bar") || set.has("combi") || set.has("combibar");
  const coinWord = /\bcoins?\b/.test(raw) || caratCoin;
  const bonded = set.has("bonded");
  const consumed = /* @__PURE__ */ new Set(["bar", "bonded", "silver", "platinum", "palladium"]);
  const hits = [];
  const sov = COIN_DESIGNS.find((d) => d.id === "sovereign:full");
  let obscureWord = null;
  if (set.has("sovereign") || set.has("sov")) {
    const variant = sovereignVariant(set);
    hits.push(COIN_DESIGNS.find((d) => d.id === variant) ?? sov);
    for (const w of ["sovereign", "sov", "full", "half", "quarter", "double", "quintuple"]) consumed.add(w);
  }
  for (const d of COIN_DESIGNS) {
    if (d.id.startsWith("sovereign")) continue;
    const named = d.allWords ? d.allWords.every((w) => set.has(w)) : false;
    const any = d.words.some((w) => set.has(w)) || (d.match?.(set) ?? false);
    if (!named && !any) continue;
    if (d.id === "eagle" && set.has("double")) {
      obscureWord = "double eagle";
      consumed.add("eagle");
      consumed.add("double");
      continue;
    }
    hits.push(d);
    for (const w of [...d.words, ...d.allWords ?? [], ...d.consume ?? [], "of", "irish", ...d.match ? ["year"] : []]) consumed.add(w);
    if (d.id === "maple") consumed.add("leaf");
  }
  if (hits.length > 1) return empty("several products in one name");
  const design = hits[0] ?? null;
  const leftover = [];
  if (hits[0]?.id.startsWith("sovereign") && /\bmixed\b(?!\s*years?)/.test(raw)) leftover.push("mixed");
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (consumed.has(t)) continue;
    if (COUNTRY_WORDS.has(t) || FILLER_WORDS.has(t)) continue;
    if (PURITY_NUMBERS.test(t)) continue;
    if (/^(22|24|18|9)$/.test(t) && /\b(carat|ct|k)\b/.test(rest)) continue;
    if (/^\d+(\.\d+)?$/.test(t) && /\b(purity|carat|fine|fineness)\b/.test(rest)) continue;
    leftover.push(t);
  }
  if (!obscureWord) {
    const o = leftover.find((t) => OBSCURE_COIN_WORDS.has(t));
    if (o) obscureWord = o;
  }
  if (bareOz && leftover.length > 0) {
    weight = null;
    grams = null;
  }
  const purityWords = carat || /\b(purity|fineness)\b/.test(raw);
  const odd = weight !== null && !NATURAL_LABELS.has(weight) && !weight.endsWith("tola");
  const melt = !design && (MELT_RE.test(raw) || purityWords && odd && !barWord);
  return {
    empty: false,
    problem: null,
    notProduct: false,
    maybeNotProduct: false,
    weight,
    grams,
    metals,
    bar: barWord || weights.some((w) => w.label.endsWith("tola")),
    coin: coinWord,
    bonded,
    design,
    obscureWord,
    refinery,
    leftover,
    text: cleanText,
    quantity,
    melt,
    certainNot: null
  };
}
var SKU_DESIGN = {
  BRITANNIA: "britannia",
  KRUGERRAND: "krugerrand",
  MAPLE: "maple",
  MAPLELEAF: "maple",
  PHILHARMONIC: "philharmonic",
  KANGAROO: "kangaroo",
  TREEOFLIFE: "treeoflife",
  USEAGLE: "eagle",
  US: "eagle",
  QUEENSBEASTS: "queensbeasts"
};
function isMetal(m) {
  return !!m && METALS.includes(m);
}
function parseSku(p) {
  const metal = isMetal(p.metal) ? p.metal : null;
  if (!metal) return null;
  const parts = p.sku.toUpperCase().split("-");
  let weight = null;
  let design = null;
  let form = p.category === "BAR" || p.category === "COIN" ? p.category : null;
  let bonded = false;
  let melt = false;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const w = /^(\d+(?:\.\d+)?|\d+\/\d+)(OZ|G|KG|TOLA)$/.exec(part);
    if (w) {
      weight = `${w[1]}${w[2].toLowerCase()}`;
      continue;
    }
    if (part === "BAR") form = "BAR";
    else if (part === "COIN") form = "COIN";
    else if (part === "BONDED") bonded = true;
    else if (part === "MELT") melt = true;
    else if (part === "FULL" || part === "HALF" || part === "DOUBLE" || part === "QUARTER" || part === "QUINTUPLE") {
      if (parts[i + 1] === "SOVEREIGN") design = `sovereign:${part.toLowerCase()}`;
    } else if (SKU_DESIGN[part]) design = SKU_DESIGN[part];
  }
  return { p, metal, weight, form, design, bonded, melt };
}
var indexCache = /* @__PURE__ */ new WeakMap();
function parseSpecific(s, byId) {
  const pricing = s.pricingProductId != null ? byId.get(s.pricingProductId) : void 0;
  const refineryField = canonRefinery(s.refinery);
  const parsed = parseProductName(s.genericNorm || s.name, refineryField);
  const refinery = refineryField ?? parsed.refinery;
  let metal = pricing?.metal ?? (isMetal(s.metal) ? s.metal : null);
  if (!metal && parsed.metals.size === 1) metal = [...parsed.metals][0];
  const form = pricing?.form ?? (parsed.bar ? "BAR" : parsed.design || parsed.coin ? "COIN" : refinery ? "BAR" : null);
  const design = parsed.design?.id ?? null;
  const qualifiers = [...parsed.leftover, ...form === "BAR" && design ? [design] : []].sort();
  return {
    s,
    metal,
    weight: parsed.weight,
    form,
    design: form === "BAR" ? null : design,
    refinery: parsed.design && refinery && parsed.design.mints.includes(refinery) && form !== "BAR" ? null : refinery,
    qualifiers,
    pricingId: s.pricingProductId ?? null,
    nameNorm: informative(normaliseProductText(s.name)) ? normaliseProductText(s.name) : null,
    genericNormClean: s.genericNorm && informative(normaliseProductText(s.genericNorm)) ? normaliseProductText(s.genericNorm) : null
  };
}
var NON_INFORMATIVE = /* @__PURE__ */ new Set(["bar", "mixed", "best", "value", "refiner", "year", "gold", "silver", "platinum", "palladium", "oz", "g", "coin", "of", "the", "a"]);
function informative(norm2) {
  return norm2.split(" ").some((t) => t && !NON_INFORMATIVE.has(t) && !/^(\d+(\.\d+)?|\d+\/\d+)(oz|g|kg|tola)?$/.test(t));
}
function indexOf2(cat) {
  const hit = indexCache.get(cat);
  if (hit) return hit;
  const rows = cat.pricing.map(parseSku).filter((r) => r !== null);
  const byId = new Map(rows.map((r) => [r.p.id, r]));
  const specifics = (cat.specific ?? []).map((s) => parseSpecific(s, byId));
  const idx = { rows, byId, specifics };
  indexCache.set(cat, idx);
  return idx;
}
function findRow(idx, metal, weight, form, design, bonded = false) {
  return idx.rows.find((r) => r.metal === metal && r.weight === weight && r.form === form && r.design === design && r.bonded === bonded);
}
var toSources = (s) => (Array.isArray(s) ? s : String(s ?? "").split(/[\s,|]+/)).map((x) => x.toLowerCase()).filter(Boolean);
var isZohoSource = (sources) => sources.some((s) => /zoho|invoice_line|purchase_order/.test(s));
function fitMetals(perOz, spot2) {
  return METALS.filter((m) => {
    const s = spot2[m];
    if (!s || s <= 0) return false;
    return perOz >= s * 0.85 && perOz <= s * (m === "SILVER" ? 1.6 : 1.25);
  });
}
function hasPgmVariant(idx, design, weight) {
  return idx.rows.some(
    (r) => (r.metal === "PLATINUM" || r.metal === "PALLADIUM") && (design ? r.design === design.id : true) && (weight === null || r.weight === weight)
  );
}
function readMetal(p, input, grams, designMetals, pgmVariant) {
  if (p.metals.size > 1) return { metal: null, confidence: "UNCLEAR", how: "", problem: "the name gives two metals" };
  if (p.metals.size === 1) return { metal: [...p.metals][0], confidence: "CERTAIN", how: "text", from: "text" };
  const sources = toSources(input.sources);
  const hint = isMetal(input.metal) ? input.metal : null;
  const zoho = isZohoSource(sources) && !p.design?.noSourceDefault ? "GOLD" : null;
  const base = hint ?? zoho;
  const baseHow = hint ? "tab" : "zoho convention";
  const baseFrom = hint ? "tab" : "source";
  const baseConf = (hint === "SILVER" || !hint && zoho) && pgmVariant ? "LIKELY" : "CERTAIN";
  const ev = input.metalEvidence;
  if (ev && isMetal(ev.metal)) {
    if (hint && hint === ev.metal) return { metal: hint, confidence: baseConf, how: "tab, price agrees", from: "tab" };
    if (hint) return { metal: ev.metal, confidence: "LIKELY", how: `rows priced as ${ev.metal.toLowerCase()}, not ${hint.toLowerCase()} (tab)`, from: "price" };
    if (ev.from === "tab") return { metal: ev.metal, confidence: ev.metal === "SILVER" && pgmVariant ? "LIKELY" : "CERTAIN", how: "tab", from: "tab" };
    const agrees = zoho === ev.metal;
    return {
      metal: ev.metal,
      confidence: ev.rows >= 2 || agrees ? "CERTAIN" : "LIKELY",
      how: `price per oz of ${ev.rows} row${ev.rows === 1 ? "" : "s"} fits ${ev.metal.toLowerCase()}`,
      from: "price"
    };
  }
  let fits = [];
  const price = input.unitPrice;
  if (price && price > 0 && input.spot && grams && grams > 0) fits = fitMetals(price / (grams / GRAMS_PER_OZ), input.spot);
  if (fits.length === 1) {
    if (base === fits[0]) return { metal: base, confidence: "CERTAIN", how: `${baseHow}, price agrees`, from: baseFrom };
    return {
      metal: fits[0],
      from: "price",
      confidence: "LIKELY",
      how: base ? `price per oz fits ${fits[0].toLowerCase()}, not ${base.toLowerCase()} (${baseHow})` : "price per oz"
    };
  }
  if (fits.length > 1) {
    if (base && fits.includes(base)) return { metal: base, confidence: "LIKELY", how: `${baseHow}, price fits ${fits.length} metals`, from: baseFrom };
    return { metal: null, confidence: "UNCLEAR", how: "", problem: "the price fits more than one metal" };
  }
  if (base) return { metal: base, confidence: baseConf, how: baseHow, from: baseFrom };
  if (designMetals.length === 1) return { metal: designMetals[0], confidence: "CERTAIN", how: "only metal sold", from: "default" };
  return { metal: null, confidence: "UNCLEAR", how: "", problem: "no metal in the name or from the source" };
}
var RANK = { CERTAIN: 2, LIKELY: 1, UNCLEAR: 0 };
var lower = (a, b) => RANK[a] <= RANK[b] ? a : b;
var metalWord = (m) => m.toLowerCase();
var none2 = (reason, over = {}) => ({ outcome: "NONE", confidence: "UNCLEAR", reason, ...over });
function matchProductName(input, cat) {
  const seen = {};
  const r = matchInner(input, cat, seen);
  let m = seen.from && r.metal ? { ...r, metalFrom: seen.from } : r;
  if (m.productId !== void 0 && (m.outcome === "PRICING" || m.outcome === "SPECIFIC") && parseProductName(input.text, input.refinery ?? null).quantity) {
    const idx = indexOf2(cat);
    const name = m.outcome === "SPECIFIC" && m.salesProductId !== void 0 ? idx.specifics.find((x) => x.s.id === m.salesProductId)?.s.name : idx.byId.get(m.productId)?.p.name;
    m = { ...m, confidence: "LIKELY", question: `Match to ${name ?? "the single item"}? (quantity is on the row)` };
  }
  if (m.confidence === "LIKELY" && !m.question && m.outcome !== "NOT_A_PRODUCT" && m.productId !== void 0) {
    const idx = indexOf2(cat);
    const name = m.outcome === "SPECIFIC" && m.salesProductId !== void 0 ? idx.specifics.find((s) => s.s.id === m.salesProductId)?.s.name : idx.byId.get(m.productId)?.p.name;
    if (name) return { ...m, question: `Match to ${name}?` };
  }
  return m;
}
var NOT_A_PRODUCT_WORDS_RE = new RegExp(NOT_A_PRODUCT_RE.source, "gi");
function matchInner(input, cat, seen) {
  const idx = indexOf2(cat);
  let p = parseProductName(input.text, input.refinery ?? null);
  if (p.empty) return none2("no product name");
  if (p.notProduct) {
    const rest = parseProductName(String(input.text ?? "").replace(NOT_A_PRODUCT_WORDS_RE, " "), input.refinery ?? null);
    if (rest.weight !== null || rest.design !== null) {
      return { outcome: "NOT_A_PRODUCT", confidence: "LIKELY", reason: "has a fee or shipment word, but also a weight or design", question: "Mark as not a product?" };
    }
    return { outcome: "NOT_A_PRODUCT", confidence: "CERTAIN", reason: "a fee, shipment or deposit, not a product" };
  }
  if (p.maybeNotProduct) {
    return { outcome: "NOT_A_PRODUCT", confidence: "LIKELY", reason: "looks like a note, balance or account line", question: "Mark as not a product?" };
  }
  if (p.certainNot) return { outcome: "NOT_A_PRODUCT", confidence: "CERTAIN", reason: p.certainNot };
  const exact = exactSpecific(input, p, idx);
  if (exact) return exact;
  if (p.problem) return none2(p.problem);
  const foreign = readForeignCoin(p.text);
  if (foreign && [...p.metals].every((m2) => m2 === "GOLD") && !p.melt) {
    const hint = isMetal(input.metal) ? input.metal : null;
    if (hint && hint !== "GOLD") return none2(`${foreign.coin.name} is a gold coin`, { metal: hint });
    const spec = idx.specifics.find((s) => s.s.name.toLowerCase() === foreign.coin.name.toLowerCase());
    if (!spec || spec.pricingId == null) return none2(`no ${foreign.coin.name} product`, { catalogueGap: true, metal: "GOLD" });
    seen.from = p.metals.has("GOLD") ? "text" : "default";
    return {
      outcome: "SPECIFIC",
      productId: spec.pricingId,
      salesProductId: spec.s.id,
      confidence: foreign.sure ? "CERTAIN" : "LIKELY",
      reason: `${foreign.coin.name}, gold coin sold by melt value`,
      ...foreign.sure ? {} : { question: `Match to ${foreign.coin.name}?` },
      metal: "GOLD"
    };
  }
  if (p.melt) return matchMelt(input, p, idx, seen);
  const design = p.design;
  const isSovereign = !!design && design.id.startsWith("sovereign");
  const designMetals = design ? Object.keys(design.metals) : [];
  const grams = p.grams ?? (design?.fineGrams ?? null);
  const m = readMetal(p, input, grams, designMetals, hasPgmVariant(idx, design, p.weight));
  if (!m.metal) return none2(m.problem ?? "no metal", { weight: p.weight ?? void 0 });
  const metal = m.metal;
  seen.from = m.from;
  if (metal === "SILVER" && p.weight && /^\d+(\.\d+)?oz$/.test(p.weight) && !p.design) {
    const oz = parseFloat(p.weight);
    if (oz >= 900 && oz <= 1100 && p.weight !== "1000oz") p = { ...p, weight: "1000oz", bar: true };
  }
  const tola = !!p.weight && p.weight.endsWith("tola");
  if (tola) {
    if (metal !== "GOLD") return none2(`no ${metalWord(metal)} ${p.weight.replace("tola", " tola")} bar row`, { metal, weight: p.weight });
    const row = findRow(idx, "GOLD", p.weight, "BAR", null);
    if (!row) return none2(`no ${p.weight.replace("tola", " tola")} bar row`, { catalogueGap: true, metal, weight: p.weight });
  } else if (p.weight && !NATURAL_LABELS.has(p.weight)) return none2(`unusual weight ${p.weight}`, { metal, weight: p.weight });
  let conf = m.confidence;
  const parts = [];
  const metalPart = `${metalWord(metal)} (${m.how})`;
  const unsure = (c) => {
    conf = lower(conf, c);
  };
  const refinery = design && p.refinery && design.mints.includes(p.refinery) && !p.bar ? null : p.refinery;
  const sources = toSources(input.sources);
  let form = null;
  let formNote = "";
  if (p.bar && p.coin && !design) return none2("the name says both bar and coin");
  if (p.bar) form = "BAR";
  else if (p.coin || design || p.obscureWord) form = "COIN";
  else if (p.weight && !refinery && p.leftover.length > 0) {
    form = "COIN";
    formNote = "named piece with no bar word";
    unsure("LIKELY");
  }
  if (!form && p.weight) {
    const fractional = ["1/10oz", "1/4oz", "1/2oz"].includes(p.weight);
    if (refinery && !p.leftover.length) {
      form = "BAR";
      formNote = "refinery names a bar";
      if (!BAR_REFINERIES.has(refinery)) unsure("LIKELY");
    } else if (sources.includes("stock_coins") && !sources.includes("stock_bars")) {
      form = "COIN";
      formNote = "stock coin";
      unsure("LIKELY");
    } else if (sources.includes("stock_bars") && !sources.includes("stock_coins")) {
      form = "BAR";
      formNote = "stock bar";
      unsure("LIKELY");
    } else if (metal === "SILVER" && /oz$/.test(p.weight) && !p.leftover.length) {
      form = "COIN";
      formNote = "silver by the ounce with no bar word";
      unsure("LIKELY");
    } else if (fractional && metal === "GOLD") {
      form = "COIN";
      formNote = "fractional gold is a coin";
      unsure("LIKELY");
    } else if (/g$/.test(p.weight) && !["1g", "2g"].includes(p.weight)) {
      form = "BAR";
      formNote = "weight in grams";
      unsure("LIKELY");
    } else if (/kg$/.test(p.weight)) {
      form = "BAR";
      formNote = "weight in kg";
      unsure("LIKELY");
    }
  }
  if (isSovereign && design) {
    if (metal !== "GOLD") return none2("not in catalogue", { metal });
    const row = findRow(idx, "GOLD", null, "COIN", design.id);
    if (!row) return none2(`no ${design.label} pricing row`, { catalogueGap: true, metal });
    const quals = p.leftover.filter((t) => !OBSCURE_COIN_WORDS.has(t) || t === "proof");
    return finish(idx, row, { ...p, design }, metal, "COIN", null, quals.length ? lower(conf, "LIKELY") : conf, [design.label, metalPart], quals.length ? `Match to ${row.p.name}?` : void 0, quals, null, conf);
  }
  if (form === "BAR") {
    if (!p.weight) return none2("a bar with no weight", { metal });
    const row = (p.bonded ? findRow(idx, metal, p.weight, "BAR", null, true) : void 0) ?? findRow(idx, metal, p.weight, "BAR", null);
    if (!row) return none2(`no ${p.weight} ${metalWord(metal)} bar pricing row`, { catalogueGap: true, metal, weight: p.weight });
    if (p.bonded && !row.bonded) unsure("LIKELY");
    const quals = [...p.leftover, ...design ? [design.id] : []].sort();
    const explained = conf;
    if (p.leftover.length > 0) unsure("LIKELY");
    if (formNote) parts.push(formNote);
    return finish(idx, row, p, metal, "BAR", refinery, conf, [p.weight, "bar", ...design ? [design.label] : [], ...refinery ? [refinery] : [], metalPart, ...parts], p.leftover.length ? `Match to ${row.p.name}?` : void 0, quals, null, explained);
  }
  if (form === "COIN") {
    const obscure = !design && (p.obscureWord || p.leftover.length > 0);
    const weight = p.weight;
    const bonded = p.bonded;
    if (!weight) {
      if (design) {
        const w = design.metals[metal];
        if (!w) return none2(`${design.label} is not sold in ${metalWord(metal)}`, { metal });
        const row = findRow(idx, metal, "1oz", "COIN", design.id) ?? findRow(idx, metal, "1oz", "COIN", null);
        if (!row) return none2(`no 1oz ${metalWord(metal)} ${design.label} row`, { catalogueGap: true, metal });
        const q = row.design ? row.p.name : `1oz ${design.label}`;
        return {
          outcome: "PRICING",
          productId: row.p.id,
          confidence: "LIKELY",
          reason: `${design.label} + ${metalPart}, no weight`,
          question: `Match to ${q}?`,
          metal,
          catalogueGap: row.design ? void 0 : true
        };
      }
      return none2("a coin with no weight", { metal });
    }
    const base = { outcome: "PRICING", confidence: conf, reason: "", metal, weight };
    const reasonBase = [weight, "coin", ...design ? [design.label] : p.obscureWord ? [p.obscureWord] : [], metalPart];
    if (formNote) reasonBase.push(formNote);
    const dedicated = design ? findRow(idx, metal, weight, "COIN", design.id, bonded) : void 0;
    const generic = (bonded ? findRow(idx, metal, weight, "COIN", null, true) : void 0) ?? findRow(idx, metal, weight, "COIN", null);
    if (design) {
      const sold = design.metals[metal]?.includes(weight) ?? false;
      const row = dedicated ?? findRow(idx, metal, weight, "COIN", design.id) ?? generic;
      if (!row) {
        return none2(`needs generic ${weight} ${metalWord(metal)} coin row`, { catalogueGap: true, metal, weight });
      }
      let c = conf;
      if (!sold) c = lower(c, "LIKELY");
      const quals = p.leftover;
      const explained = c;
      if (p.leftover.length > 0) c = lower(c, "LIKELY");
      const res = finish(idx, row, p, metal, "COIN", refinery, c, reasonBase.concat(row.design ? [] : ["generic row"]), c === "LIKELY" ? `Match to ${row.p.name}?` : void 0, quals, design.id, explained);
      if (design.needsProduct && res.outcome !== "SPECIFIC") {
        return { ...res, confidence: lower(res.confidence, "LIKELY"), catalogueGap: true, question: res.question ?? `Match to ${row.p.name}?` };
      }
      return res;
    }
    if (!generic) {
      const gap = `needs generic ${weight} ${metalWord(metal)} coin row`;
      return none2(gap, { catalogueGap: true, metal, weight });
    }
    if (obscure) {
      return {
        ...base,
        productId: generic.p.id,
        confidence: lower(conf, "LIKELY"),
        reason: `${reasonBase.join(" + ")}; not in the catalogue, generic coin row`,
        question: `Match to ${generic.p.name}?`,
        catalogueGap: true
      };
    }
    return finish(idx, generic, p, metal, "COIN", refinery, conf, reasonBase, void 0, [], null);
  }
  if (p.weight) return none2(`${p.weight} ${metalWord(metal)}: bar or coin?`, { metal, weight: p.weight });
  return none2("no weight, form or design", { metal });
}
function exactSpecific(input, p, idx) {
  if (idx.specifics.length === 0 || p.quantity || p.design) return null;
  const rawText = stripAccents(String(input.text ?? ""));
  const bar = rawText.indexOf("|");
  const base = normaliseProductText(bar >= 0 ? rawText.slice(0, bar) : rawText);
  if (!base) return null;
  const given = canonRefinery(input.refinery ?? (bar >= 0 ? rawText.slice(bar + 1) : null));
  const cands = idx.specifics.filter(
    (s) => s.pricingId != null && (s.nameNorm === base && (!s.refinery || !given || s.refinery === given) || s.genericNormClean === base && (s.refinery ?? null) === (given ?? null))
  );
  if (cands.length !== 1) return null;
  const c = cands[0];
  const row = idx.byId.get(c.pricingId);
  const sm = row?.metal ?? c.metal;
  const hint = isMetal(input.metal) ? input.metal : null;
  if (sm && p.metals.size > 0 && !p.metals.has(sm)) return null;
  if (sm && hint && hint !== sm) return null;
  if (sm && input.metalEvidence && input.metalEvidence.metal !== sm) return null;
  return {
    outcome: "SPECIFIC",
    productId: c.pricingId,
    salesProductId: c.s.id,
    confidence: "CERTAIN",
    reason: `the name is ${c.s.name}`,
    ...sm ? { metal: sm } : {}
  };
}
function matchMelt(input, p, idx, seen) {
  const m = readMetal(p, input, p.grams, [], false);
  if (!m.metal) return none2(`melt or scrap: ${m.problem ?? "no metal"}`);
  seen.from = m.from;
  const row = idx.rows.find((r) => r.melt && r.metal === m.metal);
  if (!row) return none2(`no ${metalWord(m.metal)} melt row`, { catalogueGap: true, metal: m.metal });
  const weak = m.from === "source" || m.from === "default";
  return {
    outcome: "PRICING",
    productId: row.p.id,
    confidence: weak ? lower(m.confidence, "LIKELY") : m.confidence,
    reason: `melt or scrap + ${metalWord(m.metal)} (${m.how})`,
    metal: m.metal
  };
}
var BAR_REFINERIES = /* @__PURE__ */ new Set([
  "PAMP SUISSE",
  "VALCAMBI SUISSE",
  "ARGOR-HERAEUS",
  "HERAEUS",
  "UMICORE",
  "METALOR",
  "CREDIT SUISSE",
  "BAIRD & CO",
  "C HAFNER",
  "JOHNSON MATTHEY",
  "NADIR",
  "DEGUSSA",
  "OPM METALS",
  "ELEMENTAL",
  "SEMPSA",
  "ASSAY OFFICE"
]);
function finish(idx, row, p, metal, form, refinery, conf, reasonParts, question, qualifiers, designId, confIfSpecific) {
  const weightKey = designId?.startsWith("sovereign") || p.design?.id.startsWith("sovereign") ? null : p.weight;
  const designKey = form === "BAR" ? null : p.design?.id ?? designId;
  const quals = [...qualifiers].sort();
  const reasonText = reasonParts.join(" + ");
  const searchable = refinery !== null || quals.length > 0 || designKey !== null;
  if (searchable) {
    const cands = idx.specifics.filter(
      (s) => s.metal === metal && s.form === form && s.weight === weightKey && s.design === designKey && s.refinery === refinery && s.qualifiers.length === quals.length && s.qualifiers.every((q, i) => q === quals[i])
    );
    if (cands.length === 1 && cands[0].pricingId != null) {
      const c = cands[0];
      return {
        outcome: "SPECIFIC",
        productId: c.pricingId,
        salesProductId: c.s.id,
        confidence: confIfSpecific ?? conf,
        reason: `${reasonText} -> ${c.s.name}`,
        ...(confIfSpecific ?? conf) === "LIKELY" ? { question: `Match to ${c.s.name}?` } : {},
        metal,
        weight: p.weight ?? void 0
      };
    }
    if (cands.length > 1) {
      return {
        outcome: "PRICING",
        productId: row.p.id,
        confidence: conf,
        reason: `${reasonText}; ${cands.length} specific products fit, pricing only`,
        ...question ? { question } : {},
        metal,
        weight: p.weight ?? void 0
      };
    }
  }
  return {
    outcome: "PRICING",
    productId: row.p.id,
    confidence: conf,
    reason: reasonText,
    ...question ? { question } : {},
    metal,
    weight: p.weight ?? void 0
  };
}

// src/metal-evidence.ts
var GRAMS_PER_OZ2 = 31.1034768;
var METALS2 = ["GOLD", "SILVER", "PLATINUM", "PALLADIUM"];
var FIT_LOW = 0.8;
var FIT_HIGH = 1.3;
var FIT_HIGH_SILVER = 1.6;
function metalsFitting(perOz, spot2) {
  return METALS2.filter((m) => {
    const s = spot2[m];
    if (!s || s <= 0) return false;
    return perOz >= s * FIT_LOW && perOz <= s * (m === "SILVER" ? FIT_HIGH_SILVER : FIT_HIGH);
  });
}
function priceMetalEvidence(rows, grams, spotOn) {
  if (!grams || grams <= 0) return null;
  const ounces = grams / GRAMS_PER_OZ2;
  const votes = /* @__PURE__ */ new Map();
  let priced = 0;
  for (const r of rows) {
    if (!r.date || !r.unitPrice || r.unitPrice <= 0) continue;
    const spot2 = spotOn(r.date);
    if (!spot2) continue;
    priced++;
    const fits = metalsFitting(r.unitPrice / ounces, spot2);
    if (fits.length === 1) votes.set(fits[0], (votes.get(fits[0]) ?? 0) + 1);
  }
  if (votes.size !== 1) return null;
  const [metal, n] = [...votes.entries()][0];
  if (n * 2 < priced) return null;
  return { metal, rows: n };
}
function spotLookup(rows) {
  const byMetal = /* @__PURE__ */ new Map();
  for (const r of rows) {
    const list2 = byMetal.get(r.metal) ?? [];
    list2.push({ date: r.date, price: r.price });
    byMetal.set(r.metal, list2);
  }
  for (const list2 of byMetal.values()) list2.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  const WEEK_MS = 7 * 864e5;
  const cache = /* @__PURE__ */ new Map();
  return (date) => {
    if (cache.has(date)) return cache.get(date);
    const out = {};
    const t = Date.parse(date);
    for (const [metal, list2] of byMetal) {
      let lo = 0;
      let hi = list2.length - 1;
      let at2 = -1;
      while (lo <= hi) {
        const mid = lo + hi >> 1;
        if (list2[mid].date <= date) {
          at2 = mid;
          lo = mid + 1;
        } else hi = mid - 1;
      }
      if (at2 >= 0 && t - Date.parse(list2[at2].date) <= WEEK_MS) out[metal] = list2[at2].price;
    }
    const res = Object.keys(out).length ? out : void 0;
    cache.set(date, res);
    return res;
  };
}

// src/product-resolver.ts
var UNKNOWN_REFINERY = /* @__PURE__ */ new Set(["", "UNKNOWN", "N A", "NA", "NONE"]);
function normaliseRefinery(text4, aliases = []) {
  const key = refineryWords(String(text4 ?? ""));
  if (UNKNOWN_REFINERY.has(key)) return null;
  for (const a of aliases) if (refineryWords(a.alias) === key) return listedRefinery(a.refinery) ?? refineryWords(a.refinery);
  const listed = listedRefinery(key);
  return listed === void 0 ? key : listed;
}
var lookup = (m, k) => !m ? void 0 : m instanceof Map ? m.get(k) : Object.prototype.hasOwnProperty.call(m, k) ? m[k] : void 0;
function metalAwareAlias(key, text4, metal, ambiguous) {
  if (!ambiguous || metal !== "GOLD" && metal !== "SILVER" || metalInText(text4)) return key;
  return `${key} ${metal.toLowerCase()}`;
}
function aliasKey(productNorm, refinery) {
  return refinery ? `${productNorm}|${refinery}` : productNorm;
}
function matchGeneric(norm2, refinery, key, salesProducts, done) {
  if (!norm2) return { status: "REVIEW", reason: "NO_MATCH", key, candidateIds: [] };
  const sameName = salesProducts.filter((p) => p.genericNorm === norm2);
  if (sameName.length === 0) return { status: "REVIEW", reason: "NO_MATCH", key, candidateIds: [] };
  if (refinery) {
    const exact = sameName.filter((p) => normaliseRefinery(p.refinery) === refinery);
    if (exact.length === 1) return done("GENERIC_REFINERY", exact[0].id);
    if (exact.length > 1) return { status: "REVIEW", reason: "AMBIGUOUS", key, candidateIds: exact.map((p) => p.id) };
    return { status: "REVIEW", reason: "NO_MATCH", key, candidateIds: sameName.map((p) => p.id) };
  }
  const noRefinery2 = sameName.filter((p) => normaliseRefinery(p.refinery) === null);
  if (noRefinery2.length === 1) return done("GENERIC_REFINERY", noRefinery2[0].id);
  return { status: "REVIEW", reason: sameName.length ? "NEEDS_REFINERY" : "NO_MATCH", key, candidateIds: sameName.map((p) => p.id) };
}
function resolveProduct(input, data) {
  const byId = new Map(data.salesProducts.map((p) => [p.id, p]));
  const done = (method, id4) => {
    const p = byId.get(id4);
    return p ? { status: "RESOLVED", method, salesProductId: p.id, pricingProductId: p.pricingProductId } : null;
  };
  const norm2 = (input.productNorm?.trim() || normaliseProductText(input.productText)).trim();
  const refinery = normaliseRefinery(input.refinery, data.refineryAliases);
  const key = aliasKey(norm2, refinery);
  const bcItemNo = input.bcItemNo?.trim();
  if (bcItemNo) {
    const hit = lookup(data.bcItems, bcItemNo);
    const r = hit !== void 0 ? done("BC_ITEM", hit) : null;
    if (r) return r;
  }
  for (const k of refinery ? [key, norm2] : [norm2]) {
    const hit = lookup(data.aliases, k);
    const r = hit !== void 0 ? done("ALIAS", hit) : null;
    if (r) return r;
  }
  return matchGeneric(norm2, refinery, key, data.salesProducts, done);
}
var MELT_RE2 = /\b(scrap|melt)\b/;
var engineCatalogues = /* @__PURE__ */ new WeakMap();
function engineCatalogue(data) {
  const hit = engineCatalogues.get(data);
  if (hit) return hit;
  const built = {
    pricing: data.catalogue.map((c) => ({ id: c.id, sku: c.sku, name: c.sku, metal: c.metalType })),
    specific: (data.salesProducts ?? []).filter((p) => typeof p.id === "number" || typeof p.id === "string").map((p) => ({ id: p.id, name: p.name, metal: p.metal ?? null, refinery: p.refinery, genericNorm: p.genericNorm, pricingProductId: p.pricingProductId }))
  };
  engineCatalogues.set(data, built);
  return built;
}
var WEIGHT_TOKEN = /^(\d+\/\d+|\d+(?:\.\d+)?)(oz|g|kg)$/;
function bestDecision(keyTokens, refinery, decisions, refineryAliases, rowMetal) {
  let best = null;
  let bestTokens = 0;
  let bestFits = false;
  for (const d of decisions) {
    if (d.productId === null && d.salesProductId === null && !d.noProduct) continue;
    if (d.decidedBy === "RULE" && !d.noProduct && d.metalHint !== rowMetal) continue;
    const bar = d.key.indexOf("|");
    const name = (bar < 0 ? d.key : d.key.slice(0, bar)).trim();
    const decisionRefinery = bar < 0 ? null : normaliseRefinery(d.key.slice(bar + 1).trim(), refineryAliases);
    if (bar >= 0 && decisionRefinery !== refinery) continue;
    if (!aliasOk(name, name)) continue;
    const tokens = [...new Set(name.split(" ").filter(Boolean))];
    if (tokens.length < 2 && !tokens.some((t) => WEIGHT_TOKEN.test(t))) continue;
    if (!tokens.every((t) => keyTokens.has(t))) continue;
    const fits = !d.metalHint || d.metalHint === rowMetal;
    if (!best || fits && !bestFits || fits === bestFits && (tokens.length > bestTokens || tokens.length === bestTokens && d.key.length > best.key.length)) {
      best = d;
      bestTokens = tokens.length;
      bestFits = fits;
    }
  }
  return best;
}
function resolveRowProduct(input, data) {
  const text4 = input.productText ?? "";
  const key = normaliseProductText(text4);
  const refinery = normaliseRefinery(input.refinery, data.refineryAliases);
  const byId = new Map((data.salesProducts ?? []).map((p) => [p.id, p]));
  const base = {
    key,
    refinery,
    metalFromText: metalInText(text4),
    melt: MELT_RE2.test(key)
  };
  const viaSales = (method, id4) => {
    const p = byId.get(id4);
    return p ? { ...base, refinery: p.refinery ?? refinery, pricingProductId: p.pricingProductId, salesProductId: p.id, method } : null;
  };
  const bcItemNo = input.bcItemNo?.trim();
  if (bcItemNo) {
    const hit = lookup(data.bcItems, bcItemNo);
    const r = hit !== void 0 ? viaSales("BC_ITEM", hit) : null;
    if (r) return r;
  }
  if (key && aliasOk(text4, key)) {
    const keyTokens = new Set(key.split(" "));
    const textMetal = metalInText(text4);
    const rowMetalWord = textMetal ?? input.metal;
    if (rowMetalWord === "GOLD" || rowMetalWord === "SILVER") keyTokens.add(rowMetalWord.toLowerCase());
    const d = bestDecision(keyTokens, refinery, data.decisions ?? [], data.refineryAliases, textMetal ?? input.metal);
    if (d?.noProduct) return { ...base, pricingProductId: null, salesProductId: null, method: "NOT_PRODUCT" };
    if (d) {
      const r = d.salesProductId !== null ? viaSales("ALIAS", d.salesProductId) : null;
      if (r) return { ...r, pricingProductId: r.pricingProductId ?? d.productId };
      if (d.productId !== null) return { ...base, pricingProductId: d.productId, salesProductId: null, method: "ALIAS" };
    }
  }
  const matched = matchProductName(
    { text: text4, refinery: input.refinery ?? null, metal: input.metal },
    engineCatalogue(data)
  );
  if (matched.confidence === "CERTAIN" && (matched.outcome === "PRICING" || matched.outcome === "SPECIFIC") && matched.productId !== void 0) {
    if (matched.outcome === "SPECIFIC" && matched.salesProductId !== void 0) {
      const r = viaSales("GENERIC_REFINERY", matched.salesProductId);
      if (r) return { ...r, pricingProductId: matched.productId };
    }
    return { ...base, pricingProductId: matched.productId, salesProductId: null, method: "RULE" };
  }
  const rowMetal = metalInText(text4) ?? input.metal;
  const catalogueMetal = new Map(data.catalogue.map((c) => [c.id, c.metalType]));
  const sameMetal = (p) => {
    const m = p.pricingProductId !== null ? catalogueMetal.get(p.pricingProductId) : p.metal;
    if (!m) return false;
    return m === rowMetal || m === "PGM" && (rowMetal === "PLATINUM" || rowMetal === "PALLADIUM");
  };
  const salesProducts = (data.salesProducts ?? []).filter(sameMetal);
  if (key && salesProducts.length > 0) {
    const g = matchGeneric(key, refinery, aliasKey(key, refinery), salesProducts, (method, id4) => {
      const p = byId.get(id4);
      return p ? { status: "RESOLVED", method, salesProductId: p.id, pricingProductId: p.pricingProductId } : null;
    });
    if (g.status === "RESOLVED") {
      const r = viaSales("GENERIC_REFINERY", g.salesProductId);
      if (r) return r;
    }
  }
  const guess = pricingSkuFor(text4, input.metal);
  if (guess) {
    for (const sku of guess.candidates) {
      const p = data.catalogue.find((c) => c.sku === sku);
      if (p) return { ...base, pricingProductId: p.id, salesProductId: null, method: "RULE" };
    }
  }
  return { ...base, pricingProductId: null, salesProductId: null, method: "NONE" };
}

// src/detect-file-type.ts
var KIND_OF_TAB = {
  bc_journal: "bc_stock",
  bc_tracking: "bc_stock",
  bc_items: "bc_stock",
  bc_orders: "bc_awaiting_collection",
  zoho_products_sold: "zoho_export",
  zoho_invoices: "zoho_export",
  zoho_payments: "zoho_export",
  zoho_po: "zoho_export",
  zoho_contacts: "zoho_export",
  zoho_vendors: "zoho_export",
  customer_safe: "stock_sheet",
  stock_bars: "stock_sheet",
  stock_coins: "stock_sheet",
  trade_purchases: "tradesheet",
  trade_sales: "tradesheet"
};
var norm = (headers) => {
  const h = {};
  for (const x of headers) h[String(x).toLowerCase().replace(/:$/, "").trim()] = true;
  return h;
};
function detectTabType(tab, headers) {
  if (/^es\b|^es[\s_-]|spain|barcelona|madrid/i.test(tab)) return "";
  const h = norm(headers);
  if (h["item no."] && h["qty. (calculated)"]) return "bc_journal";
  if (h["item no."] && h["serial no."] && h["remaining quantity"]) return "bc_tracking";
  if (h["item_name"] && h["quantity_sold"]) return "zoho_products_sold";
  if (/^items$/i.test(tab) && headers.length <= 4) return "bc_items";
  if (h["invoice number"] && h["item desc"] && h["invoice status"]) return "zoho_invoices";
  if (h["payment mode"] && h["invoice number"] && !h["item desc"]) return "zoho_payments";
  if (h["purchase order number"]) return "zoho_po";
  if (h["customer number"] && h["display name"]) return "zoho_contacts";
  if (h["vendor number"] && h["display name"]) return "zoho_vendors";
  if (h["external document no."] && h["amount prepaid"]) return "bc_orders";
  if (h["serials"] && h["status"] && h["client"] && h["reference"] || /cst safe|customer safe|customer orders/i.test(tab) && h["client"]) return "customer_safe";
  if (/^ie/i.test(tab) && h["price paid"] && h["received"] && h["client"]) return "trade_purchases";
  if (/^ie/i.test(tab) && h["cpty"] && h["client"] && h["reference"]) return "trade_sales";
  if (h["serial"] && h["refinery"] && h["weight"]) return "stock_bars";
  if (h["item"] && (h["quantity"] || h["oct final"] || h["sept"]) && !h["serial"] && !h["client"] || /coin stock/i.test(tab) && headers.length >= 3) return "stock_coins";
  return "";
}
function detectFileType(tabs) {
  const names = new Set(tabs.map((t) => t.name.trim().toLowerCase()));
  const byName = (n) => tabs.find((t) => t.name.trim().toLowerCase() === n);
  const detected = tabs.map((t) => ({ name: t.name, type: detectTabType(t.name, t.headers) }));
  if (names.has("meta") && names.has("trades") && names.has("links")) return { kind: "import_workbook", tabs: detected };
  const map = byName("map");
  if (map) {
    const h = norm(map.headers);
    if (h["code"] && h["original"] && tabs.every((t) => ["map", "runs"].includes(t.name.trim().toLowerCase()))) {
      return { kind: "redaction_map", tabs: detected };
    }
  }
  const kinds = new Set(detected.filter((d) => d.type).map((d) => KIND_OF_TAB[d.type]));
  if (kinds.size === 0) return { kind: "unknown", tabs: detected };
  if (kinds.size > 1) return { kind: "mixed", tabs: detected };
  return { kind: [...kinds][0], tabs: detected };
}

// src/import-workbook.fixture.ts
var FAKE_CUSTOMERS = ["Fake Alder Trading", "Fake Birch Holdings", "Fake Cedar Jewellers"];
function fakeRedactionMap() {
  return FAKE_CUSTOMERS.map((original, i) => ({
    code: `C00000${i + 1}`,
    key: original.toLowerCase(),
    original,
    type: "customer"
  }));
}
var CODE_COLUMNS = /* @__PURE__ */ new Set(["client_code", "customer_code", "seller_code", "vendor_code"]);
function cell(kind, col, row) {
  if (kind === "s") {
    if (CODE_COLUMNS.has(col)) return `C00000${row % FAKE_CUSTOMERS.length + 1}`;
    if (col === "notes" || col === "comments_raw" || col === "details") return `note ${row} for C000001`;
    return `${col}-${row}`;
  }
  if (kind === "n") return row % 2 === 0 ? row + 0.25 : row;
  if (kind === "i") return row;
  if (kind === "b") return row % 2 === 0 ? true : "FALSE";
  if (kind === "d") return new Date(Date.UTC(2026, 9, 1 + row));
  if (kind === "m") return new Date(Date.UTC(2026, 9, 1));
  return kind.oneOf[row % kind.oneOf.length];
}
function fakeWorkbookSheets(rowsPerTable = 3) {
  const sheets = {
    meta: [["key", "value"], ["schema_version", IMPORT_SCHEMA_VERSION], ["redacted", "TRUE"]]
  };
  for (const name of IMPORT_TABLE_NAMES) {
    const spec = IMPORT_TABLE_SPECS[name];
    const cols = Object.keys(spec);
    const rows = [cols];
    for (let r = 1; r <= rowsPerTable; r++) rows.push(cols.map((c) => cell(spec[c], c, r)));
    sheets[name] = rows;
  }
  return sheets;
}
function withoutOptionalColumns(sheets) {
  const out = { ...sheets };
  for (const [table, drop] of Object.entries(OPTIONAL_COLUMNS)) {
    const rows = sheets[table];
    const keep = rows[0].map((h) => !drop?.includes(String(h)));
    out[table] = rows.map((r) => r.filter((_, i) => keep[i]));
  }
  return out;
}

// src/import-workbook-api.schema.ts
import { z as z31 } from "zod";
var WORKBOOK_LOAD_ORDER = [
  "customers",
  "vendors",
  "supplier_invoices",
  "purchase_lots",
  "trades",
  "invoices",
  "invoice_lines",
  "line_serials",
  "payments",
  "purchase_orders",
  "bc_sales_orders",
  "customer_safe_items",
  "bc_tracking_entries",
  "bc_items",
  "zoho_products",
  "stock_bars",
  "stock_coins",
  "bc_journal_lines",
  "product_aliases",
  "links"
];
var WORKBOOK_CHUNK_MAX_ROWS = 5e3;
var WorkbookChunkRequestSchema = z31.object({
  /** Omit on the first chunk of a batch; send the id the server returned after that. */
  batchId: z31.number().int().positive().optional(),
  fileName: z31.string().min(1).max(200),
  schemaVersion: z31.literal(IMPORT_SCHEMA_VERSION),
  table: z31.enum(WORKBOOK_LOAD_ORDER),
  /** Rows exactly as the reader produces them (customers and vendors also carry `name`). Validated per table on the server. */
  rows: z31.array(z31.record(z31.string().max(200), z31.unknown())).max(WORKBOOK_CHUNK_MAX_ROWS),
  /** True on the last chunk of this table: rows of the table not seen in this batch are then flagged missing. */
  lastOfTable: z31.boolean().default(false),
  /** True on the very last request: the batch is marked complete. */
  complete: z31.boolean().default(false)
});
var WorkbookChunkResultSchema = z31.object({
  batchId: z31.number().int(),
  table: z31.enum(WORKBOOK_LOAD_ORDER),
  added: z31.number().int(),
  changed: z31.number().int(),
  unchanged: z31.number().int(),
  /** Trades and purchase lots the tradesheet importer has not loaded yet: nothing is created for them. */
  unmatched: z31.number().int(),
  /** Quotes recorded (trades whose counterparty says QUOTE_ONLY). */
  quotes: z31.number().int(),
  /** Quotes that a real trade with the same reference turned into INVOICED. */
  quotesInvoiced: z31.number().int(),
  /** Rows whose customer, invoice or supplier invoice is not loaded yet, per column. */
  unresolved: z31.record(z31.string(), z31.number().int()),
  markedMissing: z31.number().int()
});
var BcAwaitingRequestSchema = z31.object({
  fileName: z31.string().min(1).max(200),
  schemaVersion: z31.literal(IMPORT_SCHEMA_VERSION),
  rows: z31.array(z31.record(z31.string().max(200), z31.unknown())).min(1).max(WORKBOOK_CHUNK_MAX_ROWS)
});
var BcAwaitingResultSchema = z31.object({
  batchId: z31.number().int(),
  added: z31.number().int(),
  changed: z31.number().int(),
  unchanged: z31.number().int(),
  /** Orders in the previous report that are not in this one. */
  gone: z31.number().int(),
  /** Trades that got a POSTED step because their BC order is gone. */
  posted: z31.number().int(),
  /** Gone orders whose trade already had a POSTED step. */
  alreadyPosted: z31.number().int(),
  /** Gone orders that name no trade we have. */
  noTrade: z31.number().int()
});
var ImportBatchSummarySchema = z31.object({
  id: z31.number().int(),
  fileName: z31.string(),
  importedBy: z31.string(),
  importedAt: z31.string(),
  status: z31.string(),
  schemaVersion: z31.string().nullable(),
  /** Per table: added, changed, unchanged, unmatched. */
  tableCounts: z31.record(z31.string(), z31.record(z31.string(), z31.number())).nullable()
});
var ImportBatchListSchema = z31.array(ImportBatchSummarySchema);

// src/import-hub.ts
function planUpload(tables, fileName, chunkSize = WORKBOOK_CHUNK_MAX_ROWS) {
  const out = [];
  for (const table of WORKBOOK_LOAD_ORDER) {
    const rows = tables[table] ?? [];
    for (let i = 0; i < rows.length; i += chunkSize) {
      out.push({
        fileName,
        schemaVersion: IMPORT_SCHEMA_VERSION,
        table,
        rows: rows.slice(i, i + chunkSize),
        lastOfTable: i + chunkSize >= rows.length,
        complete: false
      });
    }
  }
  if (out.length) out[out.length - 1].complete = true;
  return out;
}
function normaliseName(s) {
  return String(s ?? "").toLowerCase().replace(/[’']/g, "").replace(/\([^)]*\)/g, " ").replace(/\band\b/g, "&").replace(/[^a-z0-9& ]+/g, " ").replace(/\b(ltd|limited|unlimited company|unlimited|company|dac|plc|inc|llc|eur|gbp|usd)\b/g, " ").replace(/\s+/g, " ").trim();
}
function buildNameLookup(mapRows) {
  const lookup2 = /* @__PURE__ */ new Map();
  for (const m of mapRows) {
    const code = m.code?.trim();
    if (!code) continue;
    if (m.original) lookup2.set(normaliseName(m.original), code);
    if (m.key) lookup2.set(m.key, code);
  }
  return lookup2;
}
var nr = (s) => String(s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
function coreRef(s) {
  const k = nr(s);
  const m = k.match(/^(?:DU|CO|BL|BC|ZU|IE)?((?:GP|SP|G|S|B|P)\d{5,})$/);
  return m ? m[1] : k;
}
function branchOf(location, ref) {
  const b = String(location ?? "").trim().toUpperCase();
  if (/^(DU|CO|BL|BC|ZU)$/.test(b)) return b;
  const p = nr(ref).slice(0, 2);
  return /^(DU|CO|BL|BC|ZU)$/.test(p) ? p : null;
}
var HEADER_LOOKAHEAD = 5;
function mapBcReport(sheet, fileName, names, snapshotDate = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)) {
  const norm2 = (h) => String(h ?? "").toLowerCase().replace(/:$/, "").trim();
  let headerAt = -1;
  for (let r = 0; r < Math.min(HEADER_LOOKAHEAD, sheet.length); r++) {
    const cells = sheet[r].map(norm2);
    if (cells.includes("external document no.") && cells.includes("amount prepaid")) {
      headerAt = r;
      break;
    }
  }
  if (headerAt === -1) return { rows: [], unmappedCustomers: 0, skipped: 0, headerFound: false };
  const header = sheet[headerAt].map(norm2);
  const col = (...names2) => header.findIndex((h) => names2.includes(h));
  const idx = {
    no: col("no.", "no"),
    custNo: col("sell-to customer no."),
    custName: col("sell-to customer name"),
    ext: col("external document no."),
    loc: col("location code"),
    docDate: col("document date"),
    amount: col("amount"),
    incl: col("amount including vat"),
    prepaid: col("amount prepaid"),
    remaining: col("remaining amount"),
    paid: col("paid")
  };
  const spec = IMPORT_TABLE_SPECS.bc_sales_orders;
  const get = (cells, i) => i >= 0 ? cells[i] : null;
  const val = (col2, raw) => coerceCell(spec[col2], raw).value;
  let unmapped = 0;
  let skipped = 0;
  const rows = [];
  for (const cells of sheet.slice(headerAt + 1)) {
    const no = String(get(cells, idx.no) ?? "").trim();
    if (!no) {
      if (cells.some((c) => c !== null && c !== void 0 && String(c).trim() !== "")) skipped++;
      continue;
    }
    const customerName = String(get(cells, idx.custName) ?? "").trim();
    const code = customerName ? names.get(normaliseName(customerName)) ?? null : null;
    if (customerName && !code) unmapped++;
    const ext = get(cells, idx.ext);
    const paidRaw = String(get(cells, idx.paid) ?? "").trim().toUpperCase();
    rows.push({
      id: no,
      system: "BC",
      branch_code: branchOf(get(cells, idx.loc), ext),
      snapshot: fileName,
      snapshot_date: snapshotDate,
      bc_customer_no: val("bc_customer_no", get(cells, idx.custNo)),
      client_code: code,
      ext_doc_no: val("ext_doc_no", ext),
      ext_doc_core: ext ? coreRef(ext) : null,
      location: val("location", get(cells, idx.loc)),
      doc_date: val("doc_date", get(cells, idx.docDate)),
      amount: val("amount", get(cells, idx.amount)),
      amount_incl_vat: val("amount_incl_vat", get(cells, idx.incl)),
      prepaid: val("prepaid", get(cells, idx.prepaid)),
      remaining: val("remaining", get(cells, idx.remaining)),
      paid: paidRaw === "1" || paidRaw === "TRUE" ? true : null
    });
  }
  return { rows, unmappedCustomers: unmapped, skipped, headerFound: true };
}

// src/review.schema.ts
import { z as z32 } from "zod";
var ReviewLinkTypeSchema = z32.enum(LINK_TYPES);
var ReviewSummarySchema = z32.object({
  /** Pending links per link type. */
  links: z32.record(z32.string(), z32.number().int()),
  /** Sales whose CPTY names a purchase line that is not loaded. */
  unresolvedLots: z32.number().int(),
  /** Trades that repeat an earlier reference. */
  duplicates: z32.number().int(),
  /** Product texts not yet tied to a specific sales product. */
  aliases: z32.number().int(),
  /** Purchase lines that more was sold from than was bought. */
  overAllocated: z32.number().int()
});
var EndSchema = z32.object({
  table: z32.string(),
  /** One line a person can recognise, e.g. "DU-G20260941 - 2 x 1oz Krugerrand". */
  label: z32.string(),
  detail: z32.string().nullable()
});
var ReviewLinkRowSchema = z32.object({
  id: z32.number().int(),
  linkType: z32.string(),
  confidence: z32.enum(["EXACT", "PROBABLE"]),
  method: z32.string(),
  note: z32.string().nullable(),
  from: EndSchema,
  to: EndSchema,
  /** Why the rules did not settle this one themselves; null when they have no view on this link type. */
  why: z32.string().nullable()
});
var ReviewLinksResponseSchema = z32.object({
  total: z32.number().int(),
  rows: z32.array(ReviewLinkRowSchema)
});
var ReviewLinksQuerySchema = z32.object({
  type: ReviewLinkTypeSchema.optional(),
  limit: z32.coerce.number().int().min(1).max(200).default(50),
  offset: z32.coerce.number().int().min(0).default(0)
});
var LinkDecisionSchema = z32.enum(["CONFIRMED", "REJECTED"]);
var LinkDecisionRequestSchema = z32.object({
  ids: z32.array(z32.number().int().positive()).min(1).max(200),
  decision: LinkDecisionSchema
});
var LinkDecisionResultSchema = z32.object({ updated: z32.number().int() });
var UnresolvedLotRowSchema = z32.object({
  tradeId: z32.number().int(),
  reference: z32.string(),
  date: z32.string().nullable(),
  qty: z32.number().nullable(),
  productText: z32.string(),
  lotKey: z32.string(),
  branchCode: z32.string().nullable()
});
var UnresolvedLotsResponseSchema = z32.object({ total: z32.number().int(), rows: z32.array(UnresolvedLotRowSchema) });
var DuplicateRowSchema = z32.object({
  tradeId: z32.number().int(),
  reference: z32.string(),
  occurrence: z32.number().int(),
  date: z32.string().nullable(),
  qty: z32.number().nullable(),
  productText: z32.string(),
  branchCode: z32.string().nullable()
});
var DuplicatesResponseSchema = z32.object({ total: z32.number().int(), rows: z32.array(DuplicateRowSchema) });
var AliasTargetSchema = z32.object({
  kind: z32.enum(["PRICING", "SPECIFIC", "NOT_A_PRODUCT"]),
  id: z32.number().int().nullable(),
  name: z32.string()
});
var ALIAS_USAGE_SOURCES = ["SALES", "PURCHASES", "ZOHO", "ZOHO_PO", "CUSTOMER_SAFE"];
var AliasUsageSourceSchema = z32.enum(ALIAS_USAGE_SOURCES);
var AliasUsageMetalSchema = z32.enum(["GOLD", "SILVER", "PGM"]);
var AliasSeenInSchema = z32.object({
  source: AliasUsageSourceSchema,
  metal: AliasUsageMetalSchema.nullable(),
  count: z32.number().int()
});
var AliasRowSchema = z32.object({
  id: z32.number().int(),
  alias: z32.string(),
  uses: z32.number().int(),
  refinery: z32.string().nullable(),
  sources: z32.string().nullable(),
  confidence: z32.enum(["CERTAIN", "LIKELY", "UNCLEAR"]).nullable(),
  reason: z32.string().nullable(),
  /** For a LIKELY suggestion: what to ask, e.g. "South African Krugerrand: match to 1oz Krugerrand?". */
  question: z32.string().nullable(),
  /** The name needs a catalogue row that is not there yet. */
  catalogueGap: z32.boolean(),
  /** RULE or PERSON once settled; null while it waits. */
  decidedBy: z32.enum(["RULE", "PERSON"]).nullable(),
  /** The suggestion for a name that waits. */
  suggestion: AliasTargetSchema.nullable(),
  /** What a settled name was settled to. */
  settledTo: AliasTargetSchema.nullable(),
  /** Where the name is used, per source and tab metal. */
  seenIn: z32.array(AliasSeenInSchema),
  /**
   * Set when the sales and purchases carrying the name span more than one metal and some still have no product:
   * one entry per metal seen, with the rows still unresolved. Null otherwise.
   */
  perMetal: z32.array(z32.object({ metal: AliasUsageMetalSchema, unresolved: z32.number().int() })).nullable()
});
var AliasCountsSchema = z32.object({
  settledByRule: z32.number().int(),
  /** Names every sale and purchase row of which already has its product from its own sheet. */
  settledPerRow: z32.number().int(),
  toConfirm: z32.number().int(),
  toDecide: z32.number().int()
});
var ALIAS_VIEWS = ["open", "confirm", "decide", "settled", "per-row"];
var AliasesQuerySchema = z32.object({
  /** open = to confirm and to decide; confirm = LIKELY suggestions; decide = UNCLEAR; settled = settled by rule; per-row = every row has its product from its sheet. */
  view: z32.enum(ALIAS_VIEWS).default("open"),
  limit: z32.coerce.number().int().min(1).max(1e3).default(50),
  offset: z32.coerce.number().int().min(0).default(0)
});
var AliasesResponseSchema = z32.object({
  total: z32.number().int(),
  counts: AliasCountsSchema,
  rows: z32.array(AliasRowSchema)
});
var AliasUsageExampleSchema = z32.object({
  source: AliasUsageSourceSchema,
  metal: AliasUsageMetalSchema.nullable(),
  /** The sheet tab, e.g. "IE - Gold"; null for a source without one. */
  sheet: z32.string().nullable(),
  date: z32.string().nullable(),
  qty: z32.number().nullable(),
  /** Price per item. */
  unitPrice: z32.number().nullable(),
  /** The product the row resolved to, if any. */
  resolvedTo: z32.string().nullable()
});
var AliasUsageResponseSchema = z32.object({ rows: z32.array(AliasUsageExampleSchema) });
var PerMetalChoiceSchema = z32.object({
  metal: AliasUsageMetalSchema,
  productId: z32.number().int().positive().optional(),
  salesProductId: z32.number().int().positive().optional()
}).refine((c) => [c.productId, c.salesProductId].filter((v) => v !== void 0).length === 1, {
  message: "Give exactly one of productId or salesProductId."
});
var ApplyPerMetalRequestSchema = z32.object({ choices: z32.array(PerMetalChoiceSchema).min(1).max(3) }).refine((v) => new Set(v.choices.map((c) => c.metal)).size === v.choices.length, { message: "One choice per metal." });
var ApplyPerMetalResultSchema = z32.object({ trades: z32.number().int(), lots: z32.number().int() });
var SettleNamesRequestSchema = z32.object({ dryRun: z32.boolean().default(false) });
var SettleNamesResultSchema = z32.object({
  dryRun: z32.boolean(),
  /** Names the rules now settle (applied, unless dryRun). */
  certain: z32.number().int(),
  /** Names with a suggestion to confirm. */
  likely: z32.number().int(),
  /** Names a person has to decide. */
  unclear: z32.number().int(),
  /** Names whose stored state the scan left as it was. */
  unchanged: z32.number().int()
});
var RELINK_TABLES = ["trades", "purchase_lots", "zoho_invoice_lines", "zoho_products", "quotes"];
var RelinkRequestSchema = z32.object({ dryRun: z32.boolean(), correct: z32.boolean().default(false) });
var RelinkTableResultSchema = z32.object({
  rowsChecked: z32.number().int(),
  /** Rows with no product that a settled name gives one (written when applied). */
  fill: z32.number().int(),
  /** Rows whose product disagrees with a person's decision (written only when `correct` is on). */
  correct: z32.number().int(),
  /** Rows that resolve to a pricing product only, in a table with no column for one. Not written. */
  pricingOnlyNoColumn: z32.number().int(),
  /** Rows with no product that no name or rule resolves. */
  unresolved: z32.number().int(),
  /** Rows whose name is settled as "not a product". Never touched. */
  notProduct: z32.number().int(),
  /** Rows changed. Always 0 on a dry run. */
  written: z32.number().int()
});
var RelinkResultSchema = z32.object({
  dryRun: z32.boolean(),
  correct: z32.boolean(),
  tables: z32.object({
    trades: RelinkTableResultSchema,
    purchase_lots: RelinkTableResultSchema,
    zoho_invoice_lines: RelinkTableResultSchema,
    zoho_products: RelinkTableResultSchema,
    quotes: RelinkTableResultSchema
  })
});
var NameSuggestionDecisionRequestSchema = z32.object({
  ids: z32.array(z32.number().int().positive()).min(1).max(5e3)
});
var NameSuggestionDecisionResultSchema = z32.object({
  /** Names changed by this call. */
  done: z32.number().int(),
  /** Names skipped: gone, already decided by a person, or with no suggestion to act on. */
  skipped: z32.number().int()
});
var NameSuggestionTargetSchema = z32.object({
  productId: z32.number().int().positive().optional(),
  salesProductId: z32.number().int().positive().optional(),
  noProduct: z32.literal(true).optional()
}).refine((t) => [t.productId, t.salesProductId, t.noProduct].filter((v) => v !== void 0).length === 1, {
  message: "Give exactly one of productId, salesProductId, noProduct."
});
var NameSuggestionAcceptRequestSchema = z32.object({
  items: z32.array(z32.object({ id: z32.number().int().positive(), expected: NameSuggestionTargetSchema })).min(1).max(5e3)
});
var NameSuggestionAcceptResultSchema = z32.object({
  accepted: z32.number().int(),
  /** Gone, already decided, or the suggestion changed since the person saw it. */
  skipped: z32.number().int()
});
var SalesProductSchema = z32.object({
  id: z32.number().int(),
  name: z32.string(),
  metal: z32.enum(["GOLD", "SILVER", "PGM"]),
  genericNorm: z32.string(),
  refinery: z32.string().nullable(),
  pricingProductId: z32.number().int().nullable(),
  pricingProductName: z32.string().nullable()
});
var SalesProductListSchema = z32.array(SalesProductSchema);
var CreateSalesProductRequestSchema = z32.object({
  name: z32.string().trim().min(1).max(120),
  metal: z32.enum(["GOLD", "SILVER", "PGM"]),
  genericNorm: z32.string().trim().min(1).max(120),
  refinery: z32.string().trim().max(80).nullish(),
  pricingProductId: z32.number().int().positive().nullish()
});
var BcSalesProductActionSchema = z32.enum(["CREATE", "LINKED", "SKIP"]);
var BcSalesProductRowSchema = z32.object({
  itemNo: z32.string(),
  description: z32.string(),
  action: BcSalesProductActionSchema,
  reason: z32.string().optional(),
  name: z32.string(),
  /** Null only when nothing says what metal the item is (such a row is skipped). */
  metal: z32.enum(["GOLD", "SILVER", "PGM"]).nullable(),
  refinery: z32.string().nullable(),
  genericNorm: z32.string(),
  pricingProductId: z32.number().int().nullable(),
  pricingProductName: z32.string().nullable(),
  suggestedSku: z32.string().optional()
});
var BcSalesProductsPreviewSchema = z32.object({
  rows: z32.array(BcSalesProductRowSchema),
  totals: z32.object({ create: z32.number().int(), linked: z32.number().int(), skip: z32.number().int(), total: z32.number().int() })
});
var BcSalesProductsApplyRequestSchema = z32.object({
  itemNos: z32.array(z32.string().trim().min(1).max(40)).max(5e3).optional()
});
var BcSalesProductsApplyResultSchema = z32.object({
  /** New specific products. */
  created: z32.number().int(),
  /** Items linked to a specific product that already had the same name. */
  linked: z32.number().int(),
  /** Selected items that are not ready (see the preview's reasons). */
  skipped: z32.number().int()
});
var MapAliasRequestSchema = z32.object({
  salesProductId: z32.number().int().positive().optional(),
  productId: z32.number().int().positive().optional(),
  noProduct: z32.literal(true).optional()
}).refine(
  (v) => [v.salesProductId, v.productId, v.noProduct].filter((x) => x !== void 0).length === 1,
  { message: "Choose exactly one of salesProductId, productId or noProduct." }
);
var ReviewPageQuerySchema = ReviewLinksQuerySchema.omit({ type: true });
var PricingProductOptionSchema = z32.object({ id: z32.number().int(), name: z32.string(), metalType: z32.string() });
var PricingProductOptionListSchema = z32.array(PricingProductOptionSchema);
var SettleResultSchema = z32.object({
  /** Pending links the rules confirmed because they make sense. */
  confirmed: z32.number().int(),
  /** Pending links left for a person: the product or quantity does not fit. */
  asked: z32.number().int(),
  /** Pending links left because their purchase line has more sold than bought. */
  overAllocated: z32.number().int(),
  /** Quotes the sheet still lists, now invoiced because a Zoho invoice line matches. */
  quotesInvoiced: z32.number().int()
});
var OverAllocatedLotSchema = z32.object({
  lotId: z32.number().int(),
  reference: z32.string(),
  productText: z32.string(),
  received: z32.string().nullable(),
  bought: z32.number().int(),
  sold: z32.number().int(),
  /** The sales that name this purchase line, newest first, at most 20. */
  sales: z32.array(z32.object({ tradeId: z32.number().int(), reference: z32.string(), date: z32.string().nullable(), qty: z32.number().int().nullable() }))
});
var OverAllocatedResponseSchema = z32.object({ total: z32.number().int(), rows: z32.array(OverAllocatedLotSchema) });

// src/customer-records.schema.ts
import { z as z33 } from "zod";
var RECORD_PAGE_MAX = 100;
var RecordSearchRequestSchema = z33.object({
  q: z33.string().trim().max(80).optional(),
  status: z33.string().trim().max(30).optional(),
  limit: z33.number().int().min(1).max(RECORD_PAGE_MAX).default(50),
  offset: z33.number().int().min(0).default(0)
});
var CustomerListRowSchema = z33.object({
  id: z33.number().int(),
  name: z33.string(),
  status: z33.string().nullable(),
  currency: z33.string().nullable(),
  /** Sales linked to this customer that are not collected yet. */
  openOrders: z33.number().int(),
  lastOrder: z33.string().nullable(),
  /** Sum of their Zoho invoices that are not draft or void. */
  lifetime: z33.number(),
  /** Date of their first invoice or sale. */
  since: z33.string().nullable()
});
var CustomerListResponseSchema = z33.object({ total: z33.number().int(), rows: z33.array(CustomerListRowSchema) });
var CustomerOrderRowSchema = z33.object({
  tradeId: z33.number().int(),
  reference: z33.string(),
  date: z33.string().nullable(),
  qty: z33.number().nullable(),
  productText: z33.string(),
  state: z33.string(),
  collected: z33.boolean(),
  branchCode: z33.string().nullable()
});
var InvoiceCollectedSchema = z33.enum(["YES", "NO", "PARTIAL"]).nullable();
var CustomerInvoiceRowSchema = z33.object({
  id: z33.number().int(),
  number: z33.string(),
  date: z33.string().nullable(),
  total: z33.number().nullable(),
  status: z33.string().nullable(),
  collected: InvoiceCollectedSchema
});
var PaymentRowSchema = z33.object({
  id: z33.number().int(),
  date: z33.string().nullable(),
  amount: z33.number().nullable(),
  mode: z33.string().nullable(),
  invoiceNumber: z33.string().nullable()
});
var QuoteRowSchema = z33.object({
  id: z33.number().int(),
  reference: z33.string(),
  date: z33.string().nullable(),
  qty: z33.number().nullable(),
  productText: z33.string(),
  status: z33.string()
});
var CustomerProfileSchema = z33.object({
  id: z33.number().int(),
  name: z33.string(),
  status: z33.string().nullable(),
  currency: z33.string().nullable(),
  zohoNumber: z33.string().nullable(),
  since: z33.string().nullable(),
  lastOrder: z33.string().nullable(),
  openOrders: z33.number().int(),
  lifetime: z33.number(),
  /** Newest first, at most 100 each. */
  orders: z33.array(CustomerOrderRowSchema),
  invoices: z33.array(CustomerInvoiceRowSchema),
  payments: z33.array(PaymentRowSchema),
  quotes: z33.array(QuoteRowSchema)
});
var InvoiceListRowSchema = z33.object({
  id: z33.number().int(),
  number: z33.string(),
  date: z33.string().nullable(),
  customerId: z33.number().int().nullable(),
  customerName: z33.string().nullable(),
  total: z33.number().nullable(),
  status: z33.string().nullable(),
  lineCount: z33.number().int().nullable(),
  collected: InvoiceCollectedSchema
});
var InvoiceListResponseSchema = z33.object({ total: z33.number().int(), rows: z33.array(InvoiceListRowSchema) });
var InvoiceLineRowSchema = z33.object({
  id: z33.number().int(),
  product: z33.string(),
  refinery: z33.string().nullable(),
  qty: z33.number().nullable(),
  unitPrice: z33.number().nullable(),
  lineTotal: z33.number().nullable(),
  serials: z33.array(z33.string()),
  collectedFlag: z33.enum(["YES", "NO", "CHECK"]).nullable(),
  collectedDate: z33.string().nullable(),
  deliveredBrinks: z33.boolean().nullable(),
  soldBack: z33.boolean().nullable()
});
var InvoiceLinkRowSchema = z33.object({
  linkType: z33.string(),
  confidence: z33.enum(["EXACT", "PROBABLE"]),
  status: z33.enum(["PENDING", "CONFIRMED", "REJECTED"]),
  /** The sale the invoice line was matched to. */
  trade: z33.string()
});
var InvoiceDetailSchema = z33.object({
  id: z33.number().int(),
  number: z33.string(),
  date: z33.string().nullable(),
  status: z33.string().nullable(),
  total: z33.number().nullable(),
  customerId: z33.number().int().nullable(),
  customerName: z33.string().nullable(),
  lines: z33.array(InvoiceLineRowSchema),
  payments: z33.array(PaymentRowSchema),
  links: z33.array(InvoiceLinkRowSchema)
});

// src/inventory.schema.ts
import { z as z34 } from "zod";
var StockMetalSchema = z34.enum(["GOLD", "SILVER", "PGM"]);
var InventoryStocktakeRefSchema = z34.object({
  id: z34.number().int(),
  name: z34.string(),
  countDate: z34.string(),
  status: z34.string(),
  /** Loaded from the import workbook rather than counted here. */
  imported: z34.boolean()
});
var InventoryPositionSchema = z34.object({
  /** The stocktake the figures come from; null when none exists yet. */
  stocktake: InventoryStocktakeRefSchema.nullable(),
  /** The newest stocktakes, for choosing another. */
  available: z34.array(InventoryStocktakeRefSchema),
  bars: z34.object({
    total: z34.number().int(),
    byMetal: z34.record(z34.string(), z34.number().int()),
    /** Bars whose serial an open customer order names. */
    heldForCustomers: z34.number().int(),
    /** Bars the stocktake lists as gone. */
    gone: z34.number().int()
  }),
  coins: z34.object({
    lines: z34.number().int(),
    /** Counted pieces, where a count exists. */
    pieces: z34.number().int(),
    byMetal: z34.record(z34.string(), z34.number().int()),
    uncounted: z34.number().int()
  })
});
var InventoryBarsQuerySchema = z34.object({
  stocktakeId: z34.coerce.number().int().positive().optional(),
  metal: StockMetalSchema.optional(),
  branch: z34.string().trim().max(10).optional(),
  where: z34.enum(["held", "free"]).optional(),
  /** A serial, or part of one. Never a name. */
  q: z34.string().trim().max(40).optional(),
  limit: z34.coerce.number().int().min(1).max(200).default(50),
  offset: z34.coerce.number().int().min(0).default(0)
});
var InventoryBarRowSchema = z34.object({
  id: z34.number().int(),
  serial: z34.string().nullable(),
  refinery: z34.string().nullable(),
  weightLabel: z34.string(),
  metal: StockMetalSchema,
  locationCode: z34.string(),
  status: z34.string(),
  details: z34.string().nullable(),
  /** The open customer order that names this serial, if any. */
  heldFor: z34.object({ orderId: z34.number().int(), reference: z34.string().nullable(), client: z34.string(), status: z34.string() }).nullable()
});
var InventoryBarsResponseSchema = z34.object({ total: z34.number().int(), rows: z34.array(InventoryBarRowSchema) });
var InventoryCoinsQuerySchema = z34.object({
  stocktakeId: z34.coerce.number().int().positive().optional(),
  metal: StockMetalSchema.optional(),
  branch: z34.string().trim().max(10).optional()
});
var InventoryCoinRowSchema = z34.object({
  id: z34.number().int(),
  item: z34.string(),
  metal: StockMetalSchema,
  locationCode: z34.string(),
  previousQty: z34.number().int().nullable(),
  countedQty: z34.number().int().nullable(),
  details: z34.string().nullable()
});
var InventoryCoinsResponseSchema = z34.object({ rows: z34.array(InventoryCoinRowSchema) });

// src/live-stock.ts
var OZ_GRAMS = 31.1034768;
var WEIGHT_RE2 = /(^|[^0-9./])(\d+(?:\.\d+)?(?:\s*\/\s*\d+)?)\s*(oz|ozt|z|g|gr|gram|grams|kg|kilo)(?![a-z])/i;
function fractionValue(n) {
  const [a = 0, b] = n.split("/").map((s) => Number(s.trim()));
  return b ? a / b : a;
}
function parseWeight(text4) {
  const m = WEIGHT_RE2.exec(text4);
  if (!m) return null;
  const numberText = (m[2] ?? "").replace(/\s+/g, "");
  const unitRaw = (m[3] ?? "").toLowerCase();
  let unit;
  let numText = numberText;
  if (unitRaw === "z" && /^\d*0$/.test(numberText) && numberText.length > 1) {
    numText = numberText.slice(0, -1);
    unit = "oz";
  } else if (unitRaw === "z") {
    unit = "oz";
  } else if (unitRaw.startsWith("oz")) unit = "oz";
  else if (unitRaw === "kg" || unitRaw === "kilo") unit = "kg";
  else unit = "g";
  const value = fractionValue(numText);
  if (!Number.isFinite(value) || value <= 0) return null;
  const grams = unit === "oz" ? value * OZ_GRAMS : unit === "kg" ? value * 1e3 : value;
  const index = m.index + (m[1] ?? "").length;
  return {
    label: `${numText}${unit}`,
    grams: Math.round(grams * 1e4) / 1e4,
    index,
    length: m[0].length - (m[1] ?? "").length
  };
}
var COIN_FAMILIES = [
  { family: "Tree of Life", words: ["tree of life"] },
  { family: "Krugerrand", words: ["krugerrand", "kruger"] },
  { family: "Maple", words: ["maple", "maple leaf"] },
  { family: "Britannia", words: ["britannia"] },
  { family: "Philharmonic", words: ["philharmonic", "philharmoniker"] },
  { family: "Eagle", words: ["eagle", "american eagle"] },
  { family: "Buffalo", words: ["buffalo"] },
  { family: "Kangaroo", words: ["kangaroo"] },
  { family: "Kookaburra", words: ["kookaburra"] },
  { family: "Koala", words: ["koala"] },
  { family: "Lunar", words: ["lunar"] },
  { family: "Sovereign", words: ["sovereign"] },
  { family: "Libertad", words: ["libertad"] },
  { family: "Panda", words: ["panda"] },
  { family: "Nugget", words: ["nugget"] },
  { family: "Napoleon", words: ["napoleon"] },
  { family: "Vreneli", words: ["vreneli"] },
  { family: "Lady Fortuna", words: ["lady fortuna"] }
];
var words = (s) => ` ${s.toLowerCase().replace(/[^a-z0-9/]+/g, " ").trim()} `;
function parseCoinName(text4) {
  const raw = text4.trim().replace(/\s+/g, " ");
  const w = words(raw);
  let family = null;
  let familyWords = "";
  let best = 0;
  for (const f of COIN_FAMILIES) {
    for (const word of f.words) {
      if (w.includes(` ${word} `) && word.length > best) {
        family = f.family;
        familyWords = word;
        best = word.length;
      }
    }
  }
  const weight = parseWeight(raw);
  if (!family) {
    return { family: "Other", variant: raw, grams: weight?.grams ?? null };
  }
  let rest = raw;
  if (weight) rest = (rest.slice(0, weight.index) + " " + rest.slice(weight.index + weight.length)).trim();
  const famRe = new RegExp(`\\b${familyWords.replace(/ /g, "\\s+")}\\b`, "i");
  rest = rest.replace(famRe, " ").replace(/\s*[-–]\s*/g, " - ").replace(/\s+/g, " ").replace(/^[-\s]+|[-\s]+$/g, "");
  const variant = [weight?.label, rest].filter(Boolean).join(" ").trim() || raw;
  return { family, variant, grams: weight?.grams ?? null };
}
function parseBarWeight(text4) {
  const w = parseWeight(text4);
  if (!w) return { variant: text4.trim(), grams: null };
  return { variant: w.label, grams: w.grams };
}
function liveSerialKey(serial) {
  return serial.toUpperCase().replace(/[^A-Z0-9]/g, "");
}
function liveRefinery(text4) {
  const t = (text4 ?? "").trim();
  if (!t) return { value: "", listed: true };
  const hit = listedRefinery(t);
  if (hit === null) return { value: "", listed: true };
  if (hit) return { value: hit, listed: true };
  return { value: refineryWords(t), listed: false };
}
var LIVE_BRANCH_CODES = ["DU", "BL", "CO", "BC"];
var LIVE_BRANCH_NAMES = {
  DU: "Dublin",
  BL: "Blanchardstown",
  CO: "Cork",
  BC: "Barcelona"
};
function sortBranchCodes(branches) {
  const rank2 = (c) => {
    const i = LIVE_BRANCH_CODES.indexOf(c);
    return i < 0 ? 99 : i;
  };
  return [...branches].sort((a, b) => rank2(a.code) - rank2(b.code) || a.code.localeCompare(b.code));
}
function variantGrams(variant) {
  return parseWeight(variant)?.grams ?? Number.POSITIVE_INFINITY;
}
var keyOf2 = (l) => [l.branchCode, l.metal, l.kind, l.family.toLowerCase(), l.variant.toLowerCase(), l.refinery].join("|");
function planBaseline(input) {
  const lines = /* @__PURE__ */ new Map();
  const bars = [];
  const barRows = [];
  const fixes = [];
  const issues = [];
  const unlisted = /* @__PURE__ */ new Set();
  let skippedSold = 0;
  const add = (l) => {
    const k = keyOf2(l);
    const cur = lines.get(k);
    if (cur) {
      cur.qty += l.qty;
      if (!cur.details && l.details) cur.details = l.details;
    } else lines.set(k, { ...l });
  };
  for (const b of input.bars) {
    if (b.sold) {
      skippedSold += 1;
      continue;
    }
    const branchCode = b.branch.trim().toUpperCase();
    if (!branchCode) {
      issues.push({ row: b.row, message: "No branch, so the bar was not loaded." });
      continue;
    }
    const weight = parseBarWeight(b.weight);
    if (weight.grams === null) {
      issues.push({ row: b.row, message: `Weight "${b.weight}" not understood.` });
      continue;
    }
    if (weight.variant.toLowerCase() !== b.weight.trim().toLowerCase().replace(/\s*bars?$/, "").replace(/\s+/g, "")) {
      fixes.push({ row: b.row, field: "weight", from: b.weight, to: weight.variant });
    }
    const ref = liveRefinery(b.refinery);
    if (b.refinery && ref.value !== b.refinery.trim()) {
      fixes.push({ row: b.row, field: "refinery", from: b.refinery, to: ref.value || "(none)" });
    }
    if (!ref.listed) unlisted.add(ref.value);
    const serial = b.serial?.trim() || null;
    add({
      branchCode,
      metal: b.metal,
      kind: "BAR",
      family: "Bar",
      variant: weight.variant,
      refinery: ref.value,
      qty: 1,
      details: null
    });
    if (serial && serial.toUpperCase() !== "NOSERIAL") {
      barRows.push(b.row);
      bars.push({
        branchCode,
        metal: b.metal,
        family: "Bar",
        variant: weight.variant,
        refinery: ref.value,
        serial,
        serialKey: liveSerialKey(serial),
        grams: b.grams ?? weight.grams,
        details: b.details
      });
    }
  }
  for (const c of input.coins) {
    const parsed = parseCoinName(c.item);
    for (const [code, count2] of Object.entries(c.counts)) {
      if (count2 === null || count2 === void 0) continue;
      if (!Number.isInteger(count2) || count2 < 0) {
        issues.push({ row: c.row, message: `${c.item} (${code}): "${count2}" is not a whole count.` });
        continue;
      }
      if (count2 === 0) continue;
      add({
        branchCode: code.trim().toUpperCase(),
        metal: c.metal,
        kind: "COIN",
        family: parsed.family,
        variant: parsed.variant,
        refinery: "",
        qty: count2,
        details: c.details[code]?.trim() || null
      });
    }
  }
  const seen = /* @__PURE__ */ new Map();
  bars.forEach((b, i) => seen.set(b.serialKey, [...seen.get(b.serialKey) ?? [], i]));
  const clashes = [];
  const drop = /* @__PURE__ */ new Set();
  for (const [serialKey2, idx] of seen) {
    if (idx.length > 1) {
      clashes.push({ serialKey: serialKey2, rows: idx.map((i) => barRows[i] ?? 0) });
      idx.forEach((i) => drop.add(i));
    }
  }
  return {
    lines: [...lines.values()],
    bars: bars.filter((_, i) => !drop.has(i)),
    fixes,
    issues,
    clashes: clashes.map((c) => ({ serialKey: c.serialKey, rows: c.rows })),
    skippedSold,
    unlistedRefineries: [...unlisted].sort()
  };
}

// src/live-stock.schema.ts
import { z as z35 } from "zod";
var LiveMetalSchema = z35.enum(["GOLD", "SILVER", "PGM"]);
var LiveKindSchema = z35.enum(["COIN", "BAR"]);
var LiveBarStatusSchema = z35.enum(["IN_STOCK", "SOLD", "REMOVED"]);
var LiveMovementSourceSchema = z35.enum([
  "MANUAL",
  "IMPORT",
  "SHEET_SALE",
  "SHEET_PURCHASE",
  "TRANSFER",
  "UNDO"
]);
var BranchCode = z35.string().trim().min(1).max(8).transform((s) => s.toUpperCase());
var Reason = z35.string().trim().min(1, "A short reason is required").max(120);
var Note = z35.string().trim().max(500).optional();
var LiveStockBarSchema = z35.object({
  id: z35.number().int(),
  serial: z35.string(),
  grams: z35.number().nullable(),
  details: z35.string().nullable(),
  status: LiveBarStatusSchema
});
var LiveStockLineSchema = z35.object({
  id: z35.number().int(),
  branchCode: z35.string(),
  metal: LiveMetalSchema,
  kind: LiveKindSchema,
  family: z35.string(),
  variant: z35.string(),
  refinery: z35.string(),
  qty: z35.number().int(),
  lowThreshold: z35.number().int().nullable(),
  unassigned: z35.number().int(),
  details: z35.string().nullable(),
  /** In-stock serialled bars on this line (bars only). */
  bars: z35.array(LiveStockBarSchema),
  updatedAt: z35.string()
});
var LiveStockBranchSchema = z35.object({
  code: z35.string(),
  name: z35.string(),
  branchId: z35.number().int().nullable(),
  cutoverDate: z35.string().nullable(),
  /** Whether the signed-in person may change this branch's counts. */
  canEdit: z35.boolean()
});
var LiveStockBoardSchema = z35.object({
  branch: LiveStockBranchSchema,
  metal: LiveMetalSchema,
  lines: z35.array(LiveStockLineSchema),
  /** Pieces held for customers, shown beside the counts and never taken off them. Optional so an older API still parses. */
  held: z35.object({
    lines: z35.array(z35.object({ kind: LiveKindSchema, family: z35.string(), variant: z35.string(), quantity: z35.number().int() })),
    unmatched: z35.number().int()
  }).optional()
});
var LiveStockBranchesResponseSchema = z35.object({
  branches: z35.array(LiveStockBranchSchema),
  /** The code of the signed-in person's own branch, when it is linked. */
  mine: z35.string().nullable()
});
var LiveStockMovementSchema = z35.object({
  id: z35.number().int(),
  lineId: z35.number().int(),
  delta: z35.number().int(),
  qtyAfter: z35.number().int(),
  source: LiveMovementSourceSchema,
  reference: z35.string().nullable(),
  reason: z35.string().nullable(),
  note: z35.string().nullable(),
  actor: z35.string(),
  at: z35.string(),
  reversesId: z35.number().int().nullable(),
  /** True when a later UNDO already reversed this movement. */
  undone: z35.boolean()
});
var AdjustLiveStockRequestSchema = z35.object({
  delta: z35.number().int().optional(),
  qty: z35.number().int().min(0).optional(),
  reason: Reason,
  note: Note
}).refine((v) => v.delta === void 0 !== (v.qty === void 0), {
  message: "Send either delta or qty, not both."
}).refine((v) => v.delta !== 0, { message: "A change of zero is not a change." });
var CreateLiveStockLineRequestSchema = z35.object({
  branchCode: BranchCode,
  metal: LiveMetalSchema,
  kind: LiveKindSchema,
  family: z35.string().trim().min(1).max(60),
  variant: z35.string().trim().min(1).max(80),
  refinery: z35.string().trim().max(60).default(""),
  qty: z35.number().int().min(0).default(0),
  reason: Reason,
  note: Note
});
var AddLiveStockBarRequestSchema = z35.object({
  serial: z35.string().trim().min(2).max(60),
  grams: z35.number().positive().optional(),
  details: z35.string().trim().max(200).optional(),
  reason: Reason
});
var SetLiveStockBarStatusRequestSchema = z35.object({
  status: LiveBarStatusSchema,
  reason: Reason,
  note: Note
});
var TransferLiveStockRequestSchema = z35.object({
  toBranchCode: BranchCode,
  qty: z35.number().int().min(1),
  /** Serials of the bars that move; they must number `qty` or fewer (the rest travel unserialled). */
  barIds: z35.array(z35.number().int()).default([]),
  reason: Reason,
  note: Note
});
var LowThresholdRequestSchema = z35.object({
  lowThreshold: z35.number().int().min(0).nullable()
});
var LinkLiveStockBranchRequestSchema = z35.object({
  branchId: z35.number().int().nullable()
});
var BaselineBarRowSchema = z35.object({
  metal: LiveMetalSchema,
  row: z35.number().int(),
  branch: z35.string().max(64),
  weight: z35.string().max(64),
  refinery: z35.string().max(200).nullable(),
  serial: z35.string().max(200).nullable(),
  grams: z35.number().nullable(),
  details: z35.string().max(1e3).nullable(),
  sold: z35.boolean()
});
var BaselineCoinRowSchema = z35.object({
  metal: LiveMetalSchema,
  row: z35.number().int(),
  item: z35.string().max(200),
  counts: z35.record(z35.string().max(64), z35.number().nullable()),
  details: z35.record(z35.string().max(64), z35.string().max(1e3).nullable())
});
var LiveBaselineRequestSchema = z35.object({
  bars: z35.array(BaselineBarRowSchema).max(5e3),
  coins: z35.array(BaselineCoinRowSchema).max(2e3),
  /** The day the sheet was last updated. Sheet sales dated on or before it never apply. */
  cutoverDate: z35.iso.date(),
  /** Only these branches are loaded; others in the file are ignored. */
  branchCodes: z35.array(BranchCode).min(1).default(["DU", "CO", "BL", "BC"])
});
var LiveBaselinePreviewSchema = z35.object({
  lines: z35.number().int(),
  linesToCreate: z35.number().int(),
  linesToChange: z35.number().int(),
  units: z35.number().int(),
  bars: z35.number().int(),
  barsToCreate: z35.number().int(),
  skippedSold: z35.number().int(),
  fixes: z35.array(z35.object({ row: z35.number(), field: z35.string(), from: z35.string(), to: z35.string() })),
  issues: z35.array(z35.object({ row: z35.number(), message: z35.string() })),
  clashes: z35.array(z35.object({ serialKey: z35.string(), rows: z35.array(z35.number()) })),
  unlistedRefineries: z35.array(z35.string()),
  byBranch: z35.record(z35.string(), z35.number().int())
});
var LiveBaselineResultSchema = LiveBaselinePreviewSchema.extend({
  applied: z35.literal(true)
});
var LiveStockBoardQuerySchema = z35.object({
  branch: BranchCode,
  metal: LiveMetalSchema.default("GOLD")
});
var SheetKindSchema = z35.enum(["SALE", "PURCHASE"]);
var SheetLineOptionSchema = z35.object({
  lineId: z35.number().int(),
  label: z35.string(),
  qty: z35.number().int()
});
var SheetApplyItemSchema = z35.object({
  /** kind|referenceKey|occurrence, stable across uploads. */
  key: z35.string(),
  applicationId: z35.number().int().nullable(),
  kind: SheetKindSchema,
  reference: z35.string(),
  branchCode: z35.string(),
  metal: LiveMetalSchema,
  productText: z35.string(),
  date: z35.string().nullable(),
  /** Signed change to stock: negative for a sale. */
  delta: z35.number().int(),
  /** The line it lands on, when it is clear. */
  line: SheetLineOptionSchema.nullable(),
  outcome: z35.enum(["APPLY", "CREATE", "ASK_COUNTED", "PICK_LINE", "UNMATCHED", "WITHDRAWN", "NEGATIVE"]),
  message: z35.string(),
  /** Lines a person may choose from, for the outcomes that need a choice. */
  options: z35.array(SheetLineOptionSchema)
});
var SheetApplyPreviewSchema = z35.object({
  /** Cut-over date per branch; null means that branch has no baseline yet and none of its rows apply. */
  cutovers: z35.record(z35.string(), z35.string().nullable()),
  willApply: z35.array(SheetApplyItemSchema),
  needsDecision: z35.array(SheetApplyItemSchema),
  /** Rows already waiting from an earlier run. */
  pending: z35.array(SheetApplyItemSchema),
  skipped: z35.record(z35.string(), z35.number().int())
});
var SheetApplyResultSchema = z35.object({
  applied: z35.number().int(),
  units: z35.number().int(),
  waiting: z35.number().int(),
  failed: z35.array(z35.object({ reference: z35.string(), message: z35.string() })),
  skipped: z35.record(z35.string(), z35.number().int())
});
var ResolveSheetApplicationRequestSchema = z35.object({
  choice: z35.enum(["COUNTED", "APPLY", "LINE", "REVERSE", "KEEP", "DISMISS"]),
  lineId: z35.number().int().optional()
});

// src/product-stock.ts
import { z as z36 } from "zod";
var US_FAMILY = "Eagle";
function productStockKey(product) {
  const metal = product.metalType;
  if (metal !== "GOLD" && metal !== "SILVER") return null;
  const name = product.name;
  if (/bonded/i.test(name)) return null;
  if (/bar\b/i.test(name)) {
    if (/combi/i.test(name)) return null;
    const bar = parseBarWeight(name);
    if (bar.grams === null) return null;
    return { metal, kind: "BAR", variant: bar.variant, pampOnly: /pamp/i.test(name) };
  }
  const coin = parseCoinName(name);
  const weight = parseWeight(name)?.label ?? null;
  if (coin.family === "Sovereign") return { metal, kind: "COIN", family: "Sovereign", variant: coin.variant };
  if (coin.family !== "Other") return weight ? { metal, kind: "COIN", family: coin.family, variant: weight } : null;
  if (weight && /\bcoins?\b/i.test(name)) return { metal, kind: "COIN", family: null, variant: weight };
  return null;
}
function lineMatchesKey(line, key) {
  if (line.metal !== key.metal || line.kind !== key.kind) return false;
  if (line.variant.toLowerCase() !== key.variant.toLowerCase()) return false;
  if (key.kind === "BAR") return !key.pampOnly || /pamp/i.test(line.refinery);
  if (key.family === null) return line.family !== US_FAMILY && line.family !== "Other";
  return line.family.toLowerCase() === key.family.toLowerCase();
}
var StockLevelStateSchema = z36.enum(["IN", "LOW", "OUT"]);
var ProductStockLevelSchema = z36.object({
  productId: z36.number(),
  total: z36.number(),
  state: StockLevelStateSchema,
  /** Count per stock location that has the product (or a threshold for it), largest first. */
  branches: z36.array(z36.object({ code: z36.string(), name: z36.string(), qty: z36.number() }))
});
var ProductStockLevelsResponseSchema = z36.array(ProductStockLevelSchema);
function productStockLevels(products, lines) {
  const out = [];
  for (const product of products) {
    const key = productStockKey(product);
    if (!key) continue;
    const matched = lines.filter((l) => lineMatchesKey(l, key));
    const perBranch2 = /* @__PURE__ */ new Map();
    let threshold = 0;
    let hasThreshold = false;
    for (const l of matched) {
      const b = perBranch2.get(l.branchCode) ?? { code: l.branchCode, name: l.branchName, qty: 0 };
      b.qty += l.qty;
      perBranch2.set(l.branchCode, b);
      if (l.lowThreshold !== null) {
        threshold += l.lowThreshold;
        hasThreshold = true;
      }
    }
    const total = [...perBranch2.values()].reduce((s, b) => s + b.qty, 0);
    const state = total <= 0 ? "OUT" : hasThreshold && total <= threshold ? "LOW" : "IN";
    out.push({
      productId: product.id,
      total,
      state,
      branches: [...perBranch2.values()].filter((b) => b.qty !== 0).sort((a, b) => b.qty - a.qty || a.code.localeCompare(b.code))
    });
  }
  return out;
}

// src/sheet-apply.ts
function readProduct(text4) {
  const isBar = /\bbars?\b/i.test(text4);
  if (isBar) {
    const w = parseBarWeight(text4);
    return w.grams === null ? null : { kind: "BAR", variant: w.variant };
  }
  const coin = parseCoinName(text4);
  if (coin.family === "Other") return null;
  return { kind: "COIN", family: coin.family, variant: coin.variant, weight: parseWeight(text4)?.label ?? null };
}
function matchLines2(product, lines) {
  if (product.kind === "BAR") return lines.filter((l) => l.kind === "BAR" && l.variant === product.variant);
  const sameFamily = lines.filter((l) => l.kind === "COIN" && l.family.toLowerCase() === product.family.toLowerCase());
  const exact = sameFamily.filter((l) => l.variant.toLowerCase() === product.variant.toLowerCase());
  if (exact.length) return exact;
  if (!product.weight) return [];
  return sameFamily.filter((l) => l.variant.toLowerCase().startsWith(product.weight.toLowerCase()));
}
function planRow(row, prior, ctx) {
  if (!row.eligible) {
    if (prior && prior.status === "APPLIED" && prior.appliedQty !== 0) {
      return { type: "WITHDRAWN", appliedQty: prior.appliedQty, lineId: prior.lineId };
    }
    return { type: "SKIP", reason: "INELIGIBLE" };
  }
  if (!row.branchCode || ctx.cutoverDate === null) return { type: "SKIP", reason: "NO_BRANCH" };
  if (prior?.status === "DISMISSED") return { type: "SKIP", reason: "DISMISSED" };
  if (!row.date) return { type: "SKIP", reason: "NO_DATE" };
  if (ctx.latestDate && row.date > ctx.latestDate) return { type: "SKIP", reason: "FUTURE_DATE" };
  if (row.date <= ctx.cutoverDate) return { type: "SKIP", reason: "CUTOVER" };
  if (!row.qty || row.qty <= 0) return { type: "SKIP", reason: "NO_QTY" };
  const sign = row.kind === "SALE" ? -1 : 1;
  const target = sign * row.qty;
  if (prior) {
    if (prior.status === "NEEDS_DECISION") return { type: "SKIP", reason: "PENDING" };
    const diff = target - prior.appliedQty;
    if (diff === 0) return { type: "SKIP", reason: "UNCHANGED" };
    if (prior.lineId === null) return { type: "SKIP", reason: "PENDING" };
    return { type: "APPLY", delta: diff, lineId: prior.lineId };
  }
  const product = readProduct(row.productText);
  if (!product) return { type: "UNMATCHED", delta: target, message: `Cannot tell what \u201C${row.productText}\u201D is.` };
  let found = matchLines2(product, ctx.candidates);
  if (row.kind === "SALE") {
    const stocked = found.filter((l) => l.qty > 0);
    if (stocked.length === 0) {
      return {
        type: "UNMATCHED",
        delta: target,
        message: found.length ? "The matching line has no stock on record." : "No stock line matches this product at this branch."
      };
    }
    found = stocked;
  }
  if (found.length === 0) {
    const create = product.kind === "BAR" ? { kind: "BAR", family: "Bar", variant: product.variant, refinery: "" } : { kind: "COIN", family: product.family, variant: product.variant, refinery: "" };
    return { type: "CREATE_AND_APPLY", delta: target, create };
  }
  if (found.length > 1) return { type: "PICK_LINE", delta: target, lineIds: found.map((l) => l.lineId) };
  const only = found[0];
  if (only.lastManualOn !== null && only.lastManualOn >= row.date) {
    return { type: "ASK_COUNTED", delta: target, lineId: only.lineId };
  }
  return { type: "APPLY", delta: target, lineId: only.lineId };
}

// src/held-stock.ts
var HELD_ORDER_STATUSES = CUSTOMER_ORDER_STATUSES.filter(isPhysicallyHere);
var heldKey = (l) => l.kind === "BAR" ? `BAR|${l.variant}` : `COIN|${l.family}|${l.variant}`;
function heldStock(lines, orders) {
  const candidates = lines.map((l, i) => ({
    lineId: i,
    kind: l.kind,
    family: l.family,
    variant: l.variant,
    refinery: "",
    qty: 0,
    lastManualOn: null
  }));
  const held = /* @__PURE__ */ new Map();
  let unmatched = 0;
  for (const order of orders) {
    const product = order.metal && !/combi/i.test(order.product) ? readProduct(order.product) : null;
    const found = product ? matchLines2(product, candidates) : [];
    const keys = new Set(found.map(heldKey));
    const first = found[0];
    if (!first || keys.size !== 1) {
      unmatched += order.quantity;
      continue;
    }
    const key = heldKey(first);
    const cur = held.get(key);
    if (cur) cur.quantity += order.quantity;
    else held.set(key, { kind: first.kind, family: first.kind === "BAR" ? "" : first.family, variant: first.variant, quantity: order.quantity });
  }
  return { lines: [...held.values()], unmatched };
}

// src/order-stock.ts
var plain = (variant) => variant.toLowerCase().replace(/\b(gold|silver|coins?)\b/g, " ").replace(/\s+/g, " ").trim();
var namedRefinery = (text4) => refineryInText(text4) ?? (/\b(fortuna|rosa)\b/i.test(text4) ? refineryInText("PAMP") : null);
var sameVariant = (product, family, variant) => product.kind === "BAR" ? variant.toLowerCase() === product.variant.toLowerCase() : family.toLowerCase() === product.family.toLowerCase() && plain(variant) !== "" && plain(variant) === plain(product.variant);
function heldAs(product, refinery, metal, item) {
  if (item.metal && item.metal !== metal) return "other";
  if (/combi|bonded/i.test(item.product)) return "other";
  const held = readProduct(item.product);
  if (!held) return "unknown";
  if (held.kind === "BAR") {
    if (product.kind !== "BAR" || !sameVariant(product, "", held.variant)) return "other";
    if (!item.metal) return "unknown";
    if (!refinery) return "same";
    const theirs = namedRefinery(item.product);
    return theirs === null ? "unknown" : theirs === refinery ? "same" : "other";
  }
  if (product.kind !== "COIN" || held.family !== product.family) return "other";
  if (held.weight && product.weight && held.weight !== product.weight) return "other";
  if (/proof/i.test(held.variant) !== /proof/i.test(product.variant)) return "other";
  return item.metal && sameVariant(product, held.family, held.variant) ? "same" : "unknown";
}
function orderStock({ order, branches, lines, held }) {
  const { metal, product: text4, branchCode } = order;
  if (metal !== "GOLD" && metal !== "SILVER" || /bonded|combi/i.test(text4)) return null;
  const branch = branches.find((b) => b.code === branchCode);
  const product = readProduct(text4);
  if (!branch || !product) return null;
  const refinery = product.kind === "BAR" ? namedRefinery(text4) : null;
  const at2 = (code) => {
    let found = lines.filter((l) => l.branchCode === code && l.metal === metal && l.kind === product.kind && sameVariant(product, l.family, l.variant));
    if (refinery) {
      if (found.some((l) => !l.refinery && l.qty > 0)) return null;
      found = found.filter((l) => refineryInText(l.refinery) === refinery);
    }
    return found.length ? found.reduce((s, l) => s + l.qty, 0) : null;
  };
  const counted = at2(branch.code);
  if (counted === null) return null;
  let same2 = 0;
  let unknown = 0;
  for (const item of held) {
    if (item.locationCode !== branch.code) continue;
    const as = heldAs(product, refinery, metal, item);
    if (as === "same") same2 += item.quantity;
    else if (as === "unknown") unknown += item.quantity;
  }
  return {
    branch: branch.name,
    counted,
    held: same2,
    heldUnmatched: unknown,
    elsewhere: branches.filter((b) => b.code !== branch.code).map((b) => ({ branch: b.name || LIVE_BRANCH_NAMES[b.code] || b.code, counted: at2(b.code) ?? 0 })).filter((b) => b.counted > 0).sort((a, b) => b.counted - a.counted || a.branch.localeCompare(b.branch))
  };
}
function orderStockAdvice(s, qty) {
  const counted = `${s.counted > 0 ? s.counted : "none"} counted in ${s.branch}`;
  const matched = s.held > 0 ? `, ${s.held} held for customers` : "";
  const held = s.heldUnmatched > 0 ? `${matched}, ${s.heldUnmatched} ${s.held > 0 ? "more held" : "held for customers"} not matched to a product` : matched;
  if (qty === null) return `Stock: ${counted}${held}. Allocate it, or order the whole order`;
  if (s.counted >= qty) return `In stock: ${counted}${held}. Allocate it`;
  const elsewhere = s.elsewhere.length ? ` (${s.elsewhere.map((e) => `${e.counted} in ${e.branch}`).join(", ")})` : "";
  return `Not enough stock: ${counted}${held}, ${qty} needed. Order the whole order${elsewhere}`;
}

// src/product-names.ts
var METAL_TOKEN = [
  [/gold/, "GOLD"],
  [/silver/, "SILVER"],
  [/platinum/, "PLATINUM"],
  [/palladium/, "PALLADIUM"]
];
function deriveMetalHint(text4, sources, refinery) {
  const read = parseProductName(text4, refinery ?? null).metals;
  if (read.size === 1) return [...read][0];
  if (read.size > 1) return null;
  const list2 = (Array.isArray(sources) ? sources : String(sources ?? "").split(/[\s,|]+/)).map((s) => s.toLowerCase());
  const found = /* @__PURE__ */ new Set();
  for (const s of list2) for (const [re, m] of METAL_TOKEN) if (re.test(s)) found.add(m);
  return found.size === 1 ? [...found][0] : null;
}
function bcItemNoFromSku(sku) {
  const m = /^\s*(\d{4})(?:\.0+)?(?:\s*-\s*[A-Za-z][\w\s-]*)?\s*$/.exec(String(sku ?? ""));
  return m ? m[1] : null;
}

// src/bc-history.ts
import { z as z37 } from "zod";
var BC_HISTORY_KINDS = ["shipments", "shipment_lines", "receipts", "ledger"];
var isoDate = z37.string().max(10).regex(/^\d{4}-\d{2}-\d{2}$/);
var text3 = (max) => z37.string().max(max).nullable();
var customerCode = z37.string().max(7).regex(/^C\d{6}$/).nullable();
var BcShipmentRowSchema = z37.strictObject({
  no: z37.string().min(1).max(40),
  customerNo: text3(40),
  /** Redaction code of the sell-to customer, looked up from the name in the browser. */
  customerCode,
  documentDate: isoDate.nullable(),
  postingDate: isoDate.nullable(),
  externalDocNo: text3(100),
  locationCode: text3(40)
});
var BcShipmentLineRowSchema = z37.strictObject({
  documentNo: z37.string().min(1).max(40),
  /** Position of the line within its shipment, from 1. The export has no line number of its own. */
  lineNo: z37.number().int().positive(),
  customerNo: text3(40),
  itemNo: text3(40),
  description: text3(200),
  locationCode: text3(40),
  quantity: z37.number().nullable()
});
var BcReceiptRowSchema = z37.strictObject({
  no: z37.string().min(1).max(40),
  vendorNo: text3(40),
  /** Redaction code of a private seller (customer table), when the vendor name is in the map. */
  sellerCode: customerCode,
  documentDate: isoDate.nullable(),
  locationCode: text3(40)
});
var BcLedgerRowSchema = z37.strictObject({
  entryNo: z37.number().int().positive(),
  postingDate: isoDate.nullable(),
  entryType: z37.string().min(1).max(40),
  documentType: text3(40),
  documentNo: z37.string().max(40),
  itemNo: z37.string().min(1).max(40),
  locationCode: text3(40),
  quantity: z37.number(),
  remainingQuantity: z37.number().nullable(),
  salesAmount: z37.number().nullable(),
  costAmount: z37.number().nullable(),
  open: z37.boolean().nullable(),
  /** Serial No. column, when the list shows it. Placeholders ("NOBARNO3", "BRINKS TBC") are dropped. */
  serialNo: text3(60).default(null),
  /** Customer or Vendor (Source Type) and its BC number (Source No.). */
  sourceType: text3(20).default(null),
  sourceNo: text3(40).default(null)
});
var MAX_ROWS = 5e4;
var BcHistoryRequestSchema = z37.object({
  fileNames: z37.array(z37.string().min(1).max(200)).max(10),
  shipments: z37.array(BcShipmentRowSchema).max(MAX_ROWS).default([]),
  shipmentLines: z37.array(BcShipmentLineRowSchema).max(MAX_ROWS).default([]),
  receipts: z37.array(BcReceiptRowSchema).max(MAX_ROWS).default([]),
  ledger: z37.array(BcLedgerRowSchema).max(MAX_ROWS).default([])
});
var tableCounts = z37.object({ added: z37.number().int(), changed: z37.number().int(), unchanged: z37.number().int() });
var BcHistoryResultSchema = z37.object({
  /** 0 on a preview. */
  batchId: z37.number().int(),
  shipments: tableCounts,
  shipmentLines: tableCounts,
  receipts: tableCounts,
  ledger: tableCounts,
  /** Customers that got their BC customer or vendor number from this import. */
  customersLinked: z37.number().int(),
  /** A customer already holds a different BC number; nothing was overwritten. */
  customerConflicts: z37.number().int(),
  /** Customer codes in the file that the app does not know. */
  unknownCustomerCodes: z37.number().int(),
  /** Shipments whose External Document No. is a tradesheet reference found in the app. */
  shipmentsToTrades: z37.number().int(),
  /** Shipments whose External Document No. is a Zoho invoice found in the app. */
  shipmentsToZohoInvoices: z37.number().int(),
  /** Matched sales the tradesheet does not show as collected although BC shipped them. */
  shippedNotCollected: z37.number().int(),
  itemsAdded: z37.number().int(),
  itemsUpdated: z37.number().int(),
  eventsAdded: z37.number().int(),
  /** Stored events this import corrected (a date, a customer learnt since). */
  eventsUpdated: z37.number().int(),
  eventsUnchanged: z37.number().int(),
  /** Serial tracking entries whose ledger entry is not imported yet; they get events on a later import. */
  trackingWithoutLedger: z37.number().int(),
  /** Shipment lines with no reference linked to a sale by customer, product, quantity and amount. */
  shipmentLinesLinked: z37.number().int(),
  /** Shipment lines with sales suggested in the Review tab for a person to confirm. */
  shipmentLinesSuggested: z37.number().int(),
  /** Shipment lines no sale fits. */
  shipmentLinesUnmatched: z37.number().int()
});
var ITEM_EVENT_KINDS = [
  "RECEIVED",
  "OPENING_BALANCE",
  "ADJUSTED_IN",
  "ADJUSTED_OUT",
  "TRANSFERRED",
  "COLLECTED",
  "RETURNED_BY_CUSTOMER",
  "RETURNED_TO_VENDOR"
];
var ITEM_STATUSES = ["IN_STOCK", "COLLECTED", "GONE", "UNKNOWN"];
function bcEventKind(entryType, documentType, documentNo, quantity) {
  const type = entryType.trim().toLowerCase();
  const doc = (documentType ?? "").trim().toLowerCase();
  if (type === "purchase") return doc.includes("credit memo") || quantity < 0 ? "RETURNED_TO_VENDOR" : "RECEIVED";
  if (type === "sale") return doc.includes("credit memo") || quantity > 0 ? "RETURNED_BY_CUSTOMER" : "COLLECTED";
  if (type === "transfer") return "TRANSFERRED";
  if (type === "positive adjmt." || type === "positive adjmt") {
    return /^open/i.test((documentNo ?? "").trim()) ? "OPENING_BALANCE" : "ADJUSTED_IN";
  }
  if (type === "negative adjmt." || type === "negative adjmt") return "ADJUSTED_OUT";
  return null;
}
function itemStatusAfter(kind) {
  switch (kind) {
    case "COLLECTED":
      return "COLLECTED";
    case "ADJUSTED_OUT":
    case "RETURNED_TO_VENDOR":
      return "GONE";
    default:
      return "IN_STOCK";
  }
}
function serialKey(raw) {
  return String(raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}
function isRealSerial(raw) {
  const key = serialKey(raw);
  if (key.length < 3 || !/\d/.test(key)) return false;
  return !/^NOBARNO\d*$|TBC$|^NOSERIAL|^NA$|^NONE$/.test(key);
}
function parsePastedTable(textIn) {
  return textIn.replace(/\r\n?/g, "\n").split("\n").filter((line) => line.trim() !== "").map((line) => line.split("	"));
}
var headerNorm = (h) => String(h ?? "").toLowerCase().replace(/:$/, "").trim();
function detectBcHistoryKind(header) {
  const h = new Set(header.map(headerNorm));
  if (h.has("entry no.") && h.has("entry type") && h.has("item no.")) return "ledger";
  if (h.has("buy-from vendor no.")) return "receipts";
  if (h.has("document no.") && h.has("sell-to customer no.") && h.has("quantity")) return "shipment_lines";
  if (h.has("no.") && h.has("sell-to customer no.") && !h.has("amount prepaid")) return "shipments";
  return null;
}
var pad = (n) => String(n).padStart(2, "0");
var SLASH_DATE = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/;
function detectDateOrder(cells) {
  let dmy = 0;
  let mdy = 0;
  for (const c of cells) {
    const m = String(c ?? "").trim().match(SLASH_DATE);
    if (!m) continue;
    if (Number(m[1]) > 12) dmy++;
    else if (Number(m[2]) > 12) mdy++;
  }
  if (dmy === mdy) return null;
  return dmy > mdy ? "DMY" : "MDY";
}
function bcDate(raw, order = "DMY") {
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? null : raw.toISOString().slice(0, 10);
  if (typeof raw === "number" && raw > 2e4 && raw < 8e4) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(raw) * 864e5);
    return d.toISOString().slice(0, 10);
  }
  const s = String(raw ?? "").trim();
  if (!s) return null;
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const m = s.match(SLASH_DATE);
  if (!m) return null;
  const a = Number(m[1]);
  const b = Number(m[2]);
  let [day, month] = order === "DMY" ? [a, b] : [b, a];
  if (month > 12 && day <= 12) [day, month] = [month, day];
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${m[3]}-${pad(month)}-${pad(day)}`;
}
function num2(raw) {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  const s = String(raw ?? "").trim().replace(/,/g, "");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
function str(raw, max) {
  const s = String(raw ?? "").trim();
  return s ? s.slice(0, max) : null;
}
function bool(raw) {
  if (typeof raw === "boolean") return raw;
  const s = String(raw ?? "").trim().toLowerCase();
  if (["1", "true", "yes"].includes(s)) return true;
  if (["0", "false", "no"].includes(s)) return false;
  return null;
}
function mapBcHistory(sheet, names) {
  const out = { kind: null, shipments: [], shipmentLines: [], receipts: [], ledger: [], unmappedNames: 0, skipped: 0, dateOrder: "DMY" };
  const headerAt = sheet.findIndex((r, i) => i < 10 && detectBcHistoryKind(r) !== null);
  if (headerAt === -1) return out;
  const header = sheet[headerAt].map(headerNorm);
  const kind = detectBcHistoryKind(sheet[headerAt]);
  out.kind = kind;
  const at2 = (...names2) => header.findIndex((h) => names2.includes(h));
  const cell2 = (cells, i) => i >= 0 ? cells[i] : null;
  const code = (name) => {
    const n = normaliseName(String(name ?? ""));
    if (!n) return null;
    const c = names.get(n) ?? null;
    if (!c) out.unmappedNames++;
    return c && /^C\d{6}$/.test(c) ? c : null;
  };
  const body = sheet.slice(headerAt + 1).filter((r) => r.some((c) => String(c ?? "").trim() !== ""));
  const dateCols = header.map((h, i) => h.endsWith("date") ? i : -1).filter((i) => i >= 0);
  const order = detectDateOrder(body.flatMap((r) => dateCols.map((i) => r[i]))) ?? "DMY";
  out.dateOrder = order;
  const date = (raw) => bcDate(raw, order);
  if (kind === "shipments") {
    const i = { no: at2("no."), custNo: at2("sell-to customer no."), name: at2("sell-to customer name"), doc: at2("document date"), post: at2("posting date"), ext: at2("external document no."), loc: at2("location code") };
    for (const r of body) {
      const no = str(cell2(r, i.no), 40);
      if (!no) {
        out.skipped++;
        continue;
      }
      out.shipments.push({
        no,
        customerNo: str(cell2(r, i.custNo), 40),
        customerCode: code(cell2(r, i.name)),
        documentDate: date(cell2(r, i.doc)),
        postingDate: date(cell2(r, i.post)),
        externalDocNo: str(cell2(r, i.ext), 100),
        locationCode: str(cell2(r, i.loc), 40)
      });
    }
  } else if (kind === "shipment_lines") {
    const i = { doc: at2("document no."), custNo: at2("sell-to customer no."), item: at2("no."), desc: at2("description"), loc: at2("location code"), qty: at2("quantity") };
    const lineNos = /* @__PURE__ */ new Map();
    for (const r of body) {
      const documentNo = str(cell2(r, i.doc), 40);
      if (!documentNo) {
        out.skipped++;
        continue;
      }
      const lineNo = (lineNos.get(documentNo) ?? 0) + 1;
      lineNos.set(documentNo, lineNo);
      out.shipmentLines.push({
        documentNo,
        lineNo,
        customerNo: str(cell2(r, i.custNo), 40),
        itemNo: str(cell2(r, i.item), 40),
        description: str(cell2(r, i.desc), 200),
        locationCode: str(cell2(r, i.loc), 40),
        quantity: num2(cell2(r, i.qty))
      });
    }
  } else if (kind === "receipts") {
    const i = { no: at2("no."), vendorNo: at2("buy-from vendor no."), name: at2("buy-from vendor name"), doc: at2("document date"), loc: at2("location code") };
    for (const r of body) {
      const no = str(cell2(r, i.no), 40);
      if (!no) {
        out.skipped++;
        continue;
      }
      const vendorNo = str(cell2(r, i.vendorNo), 40);
      out.receipts.push({
        no,
        vendorNo,
        sellerCode: vendorNo && /^PRV/i.test(vendorNo) ? code(cell2(r, i.name)) : null,
        documentDate: date(cell2(r, i.doc)),
        locationCode: str(cell2(r, i.loc), 40)
      });
    }
  } else {
    const i = {
      entry: at2("entry no."),
      post: at2("posting date"),
      type: at2("entry type"),
      docType: at2("document type"),
      docNo: at2("document no."),
      item: at2("item no."),
      loc: at2("location code"),
      qty: at2("quantity"),
      rem: at2("remaining quantity"),
      sales: at2("sales amount (actual)"),
      cost: at2("cost amount (actual)"),
      open: at2("open"),
      serial: at2("serial no."),
      srcType: at2("source type"),
      srcNo: at2("source no.")
    };
    for (const r of body) {
      const entryNo = num2(cell2(r, i.entry));
      const entryType = str(cell2(r, i.type), 40);
      const itemNo = str(cell2(r, i.item), 40);
      if (!entryNo || !Number.isInteger(entryNo) || entryNo <= 0 || !entryType || !itemNo) {
        out.skipped++;
        continue;
      }
      out.ledger.push({
        entryNo,
        postingDate: date(cell2(r, i.post)),
        entryType,
        documentType: str(cell2(r, i.docType), 40),
        documentNo: str(cell2(r, i.docNo), 40) ?? "",
        itemNo,
        locationCode: str(cell2(r, i.loc), 40),
        quantity: num2(cell2(r, i.qty)) ?? 0,
        remainingQuantity: num2(cell2(r, i.rem)),
        salesAmount: num2(cell2(r, i.sales)),
        costAmount: num2(cell2(r, i.cost)),
        open: bool(cell2(r, i.open)),
        serialNo: isRealSerial(cell2(r, i.serial)) ? str(cell2(r, i.serial), 60) : null,
        sourceType: str(cell2(r, i.srcType), 20),
        sourceNo: str(cell2(r, i.srcNo), 40)
      });
    }
  }
  return out;
}
var ItemTraceEventSchema = z37.object({
  kind: z37.enum(ITEM_EVENT_KINDS),
  date: isoDate.nullable(),
  source: z37.string(),
  sourceRef: z37.string().nullable(),
  locationCode: z37.string().nullable(),
  /** BC customer or vendor no. on the document. */
  partyNo: z37.string().nullable(),
  /** Redaction code of the customer, when known. */
  customerCode: z37.string().nullable(),
  /** Tradesheet reference of the matched sale, when known. */
  tradeReference: z37.string().nullable(),
  quantity: z37.number(),
  amount: z37.number().nullable()
});
var ItemTraceSchema = z37.object({
  serial: z37.string(),
  bcItemNo: z37.string().nullable(),
  product: z37.string().nullable(),
  status: z37.enum(ITEM_STATUSES),
  locationCode: z37.string().nullable(),
  events: z37.array(ItemTraceEventSchema)
});
var ItemTraceQuerySchema = z37.object({ serial: z37.string().trim().min(3).max(60) });
var ShippedNotCollectedRowSchema = z37.object({
  tradeId: z37.number().int(),
  reference: z37.string(),
  /** Redaction code of the customer, when the sale is linked to one. */
  customerCode: z37.string().nullable(),
  product: z37.string(),
  qty: z37.number().nullable(),
  saleDate: isoDate.nullable(),
  shipmentNo: z37.string(),
  /** The day BC posted the shipment, which is when the customer collected. */
  shippedOn: isoDate.nullable(),
  /** A "tick Collected" sheet task is already open for this sale. */
  taskOpen: z37.boolean()
});
var ShippedNotCollectedListSchema = z37.array(ShippedNotCollectedRowSchema);
var ShippedNotCollectedTasksResultSchema = z37.object({
  /** Sheet tasks created now. */
  created: z37.number().int(),
  /** Sales that already had an open task. */
  alreadyOpen: z37.number().int()
});
var COLLECTED_TASK = { sheet: "Tradesheet", what: "Tick Collected (C or the date)", value: "C", check: "TRADE_COLLECTED" };

// src/permissions.ts
import { z as z38 } from "zod";
var PERMISSION_KEYS = [
  "analytics.market",
  "analytics.trade",
  "analytics.stock",
  "assistant.usage",
  // The assistant itself (decision D-24). Asking about procedures and drafting customer replies are separate on purpose:
  // drafting sends a customer's message to the model. Both also need the branch capability (assistantAccess()).
  "assistant.use",
  "assistant.draft",
  "admin.audit",
  // Whole pages. A role without the key neither sees the page in the menu nor gets its API calls answered.
  "page.dashboard",
  "page.inventory",
  "page.analytics",
  "page.knowledge",
  "page.stocktake",
  "page.customer-orders",
  // Website order requests, with the customer's contact details (F-32).
  "page.order-requests",
  "page.orders",
  "page.import",
  "page.customers",
  "page.invoices",
  "page.tradesheets",
  "page.rules",
  // The sales rules behind the Rules hub (F-53): saving a draft, and publishing or rolling back a version.
  "rules.edit",
  "rules.publish",
  "page.assistant",
  // Customer documents (F-57). Seeing the tab, making a document, and correcting an issued invoice are three separate
  // grants. The documents routes return only what a document needs, so these never open the customer or invoice lists.
  "page.documents",
  "documents.generate",
  "documents.correct-invoice",
  // The Notebook window (F-59). Each person sees only their own notes, whatever their role.
  "page.notebook",
  // Parts of a page, not whole pages. Off hides the feature in the UI and the server refuses its data.
  "feature.stock-levels"
];
var PermissionKeySchema = z38.enum(PERMISSION_KEYS);
var PERMISSION_LABELS = {
  "analytics.market": { group: "Analytics", label: "Market data" },
  "analytics.trade": { group: "Analytics", label: "Orders & finance" },
  "analytics.stock": { group: "Analytics", label: "Stock" },
  "assistant.usage": { group: "Assistant", label: "Assistant usage & cost" },
  "assistant.use": { group: "Assistant", label: "Ask the assistant (procedures)" },
  "assistant.draft": { group: "Assistant", label: "Draft customer replies (Email, WhatsApp)" },
  "admin.audit": { group: "Admin", label: "Audit log (read)" },
  "page.dashboard": { group: "Pages", label: "Pricing workbook" },
  "page.inventory": { group: "Pages", label: "Inventory" },
  "page.analytics": { group: "Pages", label: "Analytics" },
  "page.knowledge": { group: "Pages", label: "SOP library" },
  "page.stocktake": { group: "Pages", label: "Stocktake" },
  "page.customer-orders": { group: "Pages", label: "Customer orders" },
  "page.order-requests": { group: "Pages", label: "Order requests" },
  "page.orders": { group: "Pages", label: "Orders" },
  "page.import": { group: "Pages", label: "Import" },
  "page.customers": { group: "Pages", label: "Customers" },
  "page.invoices": { group: "Pages", label: "Invoices" },
  "page.tradesheets": { group: "Pages", label: "Trade sheets" },
  "page.rules": { group: "Pages", label: "Rules" },
  "rules.edit": { group: "Rules", label: "Edit sales rules (save a draft)" },
  "rules.publish": { group: "Rules", label: "Publish and roll back sales rules" },
  "page.assistant": { group: "Pages", label: "Assistant" },
  "page.documents": { group: "Pages", label: "Documents" },
  "documents.generate": { group: "Documents", label: "Generate customer documents (PDF)" },
  "documents.correct-invoice": { group: "Documents", label: "Correct an issued invoice (PDF copy)" },
  "page.notebook": { group: "Pages", label: "Notebook" },
  "feature.stock-levels": { group: "Features", label: "Stock levels in the pricing workbook" }
};
var ADMIN_ONLY_PAGES = ["Admin console", "Project (roadmap)"];
var EVERYONE_PAGES = ["page.dashboard", "page.knowledge"];
var ASSISTANT_ASK = ["assistant.use"];
var ASSISTANT_DRAFT = ["assistant.use", "assistant.draft"];
var RULES_WRITE = ["rules.edit", "rules.publish"];
var DEFAULT_ROLE_PERMISSIONS = {
  ADMIN: PERMISSION_KEYS,
  // Everything built but not yet released (inventory, analytics market/trade/stock, assistant usage, orders, import,
  // customers, invoices, trade sheets, rules, stock levels) starts admin-only: an admin turns it on for a role in
  // Roles & permissions.
  MANAGER: [...EVERYONE_PAGES, ...ASSISTANT_DRAFT, ...RULES_WRITE, "page.stocktake", "page.customer-orders", "page.order-requests"],
  SALES: [...EVERYONE_PAGES, ...ASSISTANT_DRAFT, "page.order-requests"],
  ACCOUNTING: [...EVERYONE_PAGES, ...ASSISTANT_ASK],
  AUDITOR: ["admin.audit", ...EVERYONE_PAGES, ...ASSISTANT_ASK]
};
var KNOWN = new Set(PERMISSION_KEYS);
function effectivePermissions(subject, presets, overrides, now) {
  if (subject.admin) return [...PERMISSION_KEYS].sort();
  const held = new Set(presets.filter((p) => p.role === subject.role).map((p) => p.key));
  for (const o of overrides) {
    if (o.expiresAt && o.expiresAt.getTime() <= now.getTime()) continue;
    if (o.granted) held.add(o.key);
    else held.delete(o.key);
  }
  return [...held].filter((k) => KNOWN.has(k)).sort();
}
var PermissionListResponseSchema = z38.array(z38.string()).transform((keys) => keys.filter((k) => KNOWN.has(k)));

// src/brand.ts
var BRAND = {
  colors: {
    ink: "#18181B",
    muted: "#71717A",
    line: "#E4E4E7",
    /** Header band, taken from the issued invoice. */
    band: "#323332",
    panel: "#F5F6F7",
    /** The logo's tan, for rules and fills. Always carries dark ink, never white text. */
    gold: "#B89664",
    /** Gold as text or thin lines on white. */
    goldText: "#8F6A2E",
    gain: "#16A34A",
    loss: "#DC2626"
  },
  /** Points. A4 with a 36 pt (12.7 mm) margin. */
  page: { width: 595.28, height: 841.89, margin: 36 },
  sizes: { title: 20, section: 8, body: 9, table: 8.5, footer: 7.5 }
};
var COMPANY = {
  legalName: "Merrion Gold Limited",
  tradingName: "Merrion Gold",
  address: ["Basement Level -2", "Connaught House", "1 Burlington Road", "Dublin D04 C5Y6"],
  phone: "+353 1 254 7901",
  email: null,
  website: "www.merriongold.ie",
  companyNumber: null,
  vatNumber: null
};
function companyAddressLines() {
  return [...COMPANY.address];
}
var BRAND_MARK = {
  box: 64,
  path: "M32.000,1.000L60.640,20.137M43.863,3.360L63.000,32.000M53.920,10.080L60.640,43.863M60.640,20.137L53.920,53.920M63.000,32.000L43.863,60.640M60.640,43.863L32.000,63.000M53.920,53.920L20.137,60.640M43.863,60.640L10.080,53.920M32.000,63.000L3.360,43.863M20.137,60.640L1.000,32.000M10.080,53.920L3.360,20.137M3.360,43.863L10.080,10.080M1.000,32.000L20.137,3.360M3.360,20.137L32.000,1.000M10.080,10.080L43.863,3.360M20.137,3.360L53.920,10.080M38.048,1.596L62.404,25.952M49.223,6.224L62.404,38.048M57.776,14.777L57.776,49.223M62.404,25.952L49.223,57.776M62.404,38.048L38.048,62.404M57.776,49.223L25.952,62.404M49.223,57.776L14.777,57.776M38.048,62.404L6.224,49.223M25.952,62.404L1.596,38.048M14.777,57.776L1.596,25.952M6.224,49.223L6.224,14.777M1.596,38.048L14.777,6.224M1.596,25.952L25.952,1.596M6.224,14.777L38.048,1.596M14.777,6.224L49.223,6.224M25.952,1.596L57.776,14.777M33.602,7.552L52.371,45.611M39.875,8.800L48.154,50.420M45.611,11.629L42.836,53.973M50.420,15.846L36.780,56.029M53.973,21.164L30.398,56.448M56.029,27.220L24.125,55.200M56.448,33.602L18.389,52.371M55.200,39.875L13.580,48.154M52.371,45.611L10.027,42.836M48.154,50.420L7.971,36.780M42.836,53.973L7.552,30.398M36.780,56.029L8.800,24.125M30.398,56.448L11.629,18.389M24.125,55.200L15.846,13.580M18.389,52.371L21.164,10.027M13.580,48.154L27.220,7.971M10.027,42.836L33.602,7.552M7.971,36.780L39.875,8.800M7.552,30.398L45.611,11.629M8.800,24.125L50.420,15.846M11.629,18.389L53.973,21.164M15.846,13.580L56.029,27.220M21.164,10.027L56.448,33.602M27.220,7.971L55.200,39.875",
  strokeWidth: 1.25,
  ring: { cx: 32, cy: 32, r: 11.5, strokeWidth: 3 },
  color: "#BB9765"
};

// src/document-kind.ts
import { z as z39 } from "zod";
var DocumentKindSchema = z39.enum(["INVOICE", "SALES_ORDER", "QUOTE", "PURCHASE_ORDER", "PURCHASE_INVOICE"]);
var PREFIXES = {
  INV: "INVOICE",
  PPI: "INVOICE",
  PSIN: "INVOICE",
  SOR: "SALES_ORDER",
  SQT: "QUOTE",
  POR: "PURCHASE_ORDER",
  PPIN: "PURCHASE_INVOICE"
};
function documentKindOf(documentNo) {
  const prefix = /^([A-Za-z]+)-/.exec(documentNo.trim())?.[1];
  return prefix && PREFIXES[prefix.toUpperCase()] || null;
}
var DOCUMENT_KIND_LABEL = {
  INVOICE: "an invoice",
  SALES_ORDER: "a sales order",
  QUOTE: "a quote",
  PURCHASE_ORDER: "a purchase order",
  PURCHASE_INVOICE: "a purchase invoice"
};

// src/documents.ts
import { z as z40 } from "zod";
var PRODUCT_FAMILIES = ["GOLD_COIN", "GOLD_BAR", "SILVER_COIN", "SILVER_BAR"];
var DateOnly = z40.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date as YYYY-MM-DD");
var productFields = {
  name: z40.string().trim().min(1).max(200),
  family: z40.enum(PRODUCT_FAMILIES),
  quantity: z40.number().int().min(1).max(1e5),
  /** The unit the product is sold in: troy ounces or grams. */
  unit: z40.enum(["oz", "g"]),
  /** Weight of one piece in `unit`. */
  unitWeight: z40.number().positive().max(1e6).nullable(),
  /** Fineness in parts per thousand, for example 999.9. */
  purityPermille: z40.number().positive().max(1e3).nullable(),
  /** The mint or refiner named in the statement. */
  mint: z40.string().trim().max(120)
};
var CertificateProductDraftSchema = z40.object(productFields);
var certificateFields = {
  kind: z40.literal("CERTIFICATE"),
  /** The Goldilocks customer. Null for an imported document whose customer is not here: then customerName is typed. */
  customerId: z40.number().int().positive().nullable(),
  /** Only for a customer that is not in Goldilocks. A linked customer's name is read at render time, never stored here. */
  customerName: z40.string().trim().max(120).optional(),
  invoiceRefs: z40.array(z40.string().trim().min(1).max(60)).min(1).max(20),
  verificationDate: DateOnly,
  /** Typed name of the person signing for the company. */
  representative: z40.string().trim().max(80)
};
var CertificateDraftSchema = z40.object({
  ...certificateFields,
  products: z40.array(CertificateProductDraftSchema).min(1).max(50)
});
var CertificateReadySchema = z40.object({
  ...certificateFields,
  representative: z40.string().trim().min(1).max(80),
  products: z40.array(
    z40.object({
      ...productFields,
      unitWeight: z40.number().positive().max(1e6),
      purityPermille: z40.number().positive().max(1e3),
      mint: z40.string().trim().min(1).max(120)
    })
  ).min(1).max(50)
}).refine((d) => d.customerId !== null || (d.customerName ?? "").trim() !== "", {
  message: "Enter the customer name.",
  path: ["customerName"]
});
var COIN_WORDS = /coin|philharmoni|krugerrand|maple|britannia|eagle|sovereign|libertad|kangaroo|nugget|panda|buffalo/i;
function parseUnitWeight(text4) {
  const frac = /(\d+)\s*\/\s*(\d+)\s*(?:troy\s*)?(?:oz|ounces?)\b/i.exec(text4);
  if (frac) return { unit: "oz", value: Math.round(Number(frac[1]) / Number(frac[2]) * 1e6) / 1e6 };
  const m = /(\d+(?:[.,]\d+)?)\s*(kg|kilos?|kilograms?|grams?|g|(?:troy\s*)?oz|(?:troy\s*)?ounces?)\b/i.exec(text4);
  if (!m) return null;
  const n = Number((m[1] ?? "").replace(",", "."));
  const u = (m[2] ?? "").toLowerCase();
  if (u.startsWith("k")) return { unit: "g", value: n * 1e3 };
  if (u.startsWith("g")) return { unit: "g", value: n };
  return { unit: "oz", value: n };
}
var ONE_OZ = { unit: "oz", value: 1 };
var COINS = [
  { name: /half[\s-]*sovereign/i, gold: 916.7, weight: { unit: "g", value: 3.994 } },
  { name: /sovereign/i, gold: 916.7, weight: { unit: "g", value: 7.988 } },
  { name: /krugerrand/i, mint: "South African Mint", gold: 916.7, silver: 999, weight: ONE_OZ, namedIsFine: true },
  { name: /american (?:gold )?eagle|gold eagle/i, mint: "United States Mint", gold: 916.7, weight: ONE_OZ, namedIsFine: true },
  { name: /silver eagle/i, mint: "United States Mint", silver: 999, weight: ONE_OZ },
  { name: /britannia/i, mint: "Royal Mint", gold: 999.9, silver: 999, weight: ONE_OZ },
  { name: /maple/i, mint: "Royal Canadian Mint", gold: 999.9, silver: 999.9, weight: ONE_OZ },
  { name: /philharmoni/i, mint: "Austrian Mint", gold: 999.9, silver: 999, weight: ONE_OZ },
  { name: /buffalo/i, mint: "United States Mint", gold: 999.9, silver: 999, weight: ONE_OZ },
  { name: /kangaroo|nugget/i, mint: "Perth Mint", gold: 999.9, weight: ONE_OZ }
];
var BAR_PURITY = { GOLD: 999.9, SILVER: 999 };
function unitSpec(line) {
  const assumed = [];
  const coin = COINS.find((c) => c.name.test(line.itemName));
  const usual = coin ? coin[line.metal === "GOLD" ? "gold" : "silver"] : /\bbars?\b/i.test(line.itemName) ? BAR_PURITY[line.metal] : void 0;
  let weight = parseUnitWeight(line.itemName) ?? (line.weightLabel ? parseUnitWeight(line.weightLabel) : null);
  if (weight && line.purityPermille && !parseUnitWeight(line.itemName) && /\bmelt\b/i.test(line.weightLabel ?? "")) {
    const grams = weight.unit === "oz" ? weight.value * GRAMS_PER_TROY_OUNCE : weight.value;
    weight = { unit: "g", value: Math.round(grams / (line.purityPermille / 1e3) * 1e4) / 1e4 };
  }
  if (!weight && coin?.weight && usual) {
    weight = coin.weight;
    assumed.push("weight");
  }
  let purityPermille = line.purityPermille ?? null;
  if (purityPermille === null && usual) {
    purityPermille = usual;
    assumed.push("purity");
  }
  if (weight?.unit === "oz" && coin?.namedIsFine && line.metal === "GOLD" && purityPermille) {
    weight = { unit: "oz", value: Math.round(weight.value / (purityPermille / 1e3) * 1e6) / 1e6 };
  }
  return { weight, purityPermille, assumed };
}
function namedFineOz(line) {
  if (line.metal !== "GOLD") return null;
  const coin = COINS.find((c) => c.name.test(line.itemName));
  if (!coin?.gold || coin.weight?.unit !== "oz") return null;
  const named = parseUnitWeight(line.itemName) ?? (line.weightLabel ? parseUnitWeight(line.weightLabel) : null) ?? coin.weight;
  return named.unit === "oz" ? named.value : null;
}
var round = (n, dp) => Math.round(n * 10 ** dp) / 10 ** dp;
function certificateTotals(p) {
  const totalGramsRaw = p.unit === "oz" ? p.quantity * p.unitWeight * GRAMS_PER_TROY_OUNCE : p.quantity * p.unitWeight;
  const fineGramsRaw = totalGramsRaw * p.purityPermille / 1e3;
  return {
    totalOz: round(totalGramsRaw / GRAMS_PER_TROY_OUNCE, 2),
    totalGrams: round(totalGramsRaw, 2),
    fineOz: round(fineGramsRaw / GRAMS_PER_TROY_OUNCE, 2),
    fineGrams: round(fineGramsRaw, 2)
  };
}
function buildCertificateDraft(src) {
  const products = [];
  for (const line of src.lines) {
    const metal = line.metal?.toUpperCase();
    if (metal !== "GOLD" && metal !== "SILVER") continue;
    const coin = COIN_WORDS.test(line.itemName);
    const { weight, purityPermille } = unitSpec({ ...line, metal });
    products.push({
      name: line.itemName,
      family: `${metal}_${coin ? "COIN" : "BAR"}`,
      quantity: Math.max(1, Math.round(line.qty)),
      unit: weight?.unit ?? "oz",
      unitWeight: weight?.value ?? null,
      purityPermille,
      mint: line.refinery?.trim() || COINS.find((c) => c.name.test(line.itemName))?.mint || ""
    });
  }
  return {
    kind: "CERTIFICATE",
    customerId: src.customerId,
    ...src.customerId === null && src.customerName ? { customerName: src.customerName } : {},
    invoiceRefs: src.invoiceRefs,
    verificationDate: src.verificationDate,
    representative: "",
    products
  };
}
var CertificateLookupRequestSchema = z40.object({
  /** An invoice number: a Zoho-era invoice, or a Business Central document number. */
  invoiceRef: z40.string().trim().min(1).max(60)
});
var CertificateLookupResponseSchema = z40.object({
  draft: CertificateDraftSchema,
  /** Shown on the review form for checking; never stored in the draft. */
  customerName: z40.string(),
  source: z40.enum(["ZOHO", "BC", "IMPORT"])
});
var CertificateImportResponseSchema = CertificateLookupResponseSchema.extend({
  source: z40.literal("IMPORT"),
  documentKind: DocumentKindSchema,
  documentNo: z40.string(),
  /** True when the printed customer name matched one customer in Goldilocks. */
  customerLinked: z40.boolean(),
  /** What staff should look at: lines left out, products not recognised, values taken from the printed text. */
  notes: z40.array(z40.string())
});
var DocumentDetectResponseSchema = z40.object({
  documentNo: z40.string(),
  documentKind: DocumentKindSchema,
  customerName: z40.string(),
  lineCount: z40.number().int(),
  /** False when the wording tool would refuse this file. */
  correctable: z40.boolean()
});
var DocumentSummarySchema = z40.object({
  id: z40.number().int(),
  kind: z40.enum(["CERTIFICATE", "RECAP", "INVOICE_CORRECTION"]),
  invoiceRefs: z40.array(z40.string()),
  createdAt: z40.string(),
  createdBy: z40.string()
});
var DocumentListResponseSchema = z40.object({ documents: z40.array(DocumentSummarySchema) });

// src/recap-line.ts
var DISPLAY = {
  "PAMP SUISSE": "PAMP Suisse",
  "BAIRD & CO": "Baird & Co",
  "C HAFNER": "C. Hafner",
  "MUNZE OSTERREICH": "Austrian Mint",
  "OPM METALS": "OPM Metals",
  SEMPSA: "SEMPSA"
};
var EXTRA_REFINERIES = [
  ["Canadian Mint", "Royal Canadian Mint"],
  ["RCM", "Royal Canadian Mint"],
  ["JBR", "JBR"],
  ["UBS", "UBS"],
  ["Agosi", "Agosi"],
  ["Commerzbank", "Commerzbank"],
  ["Heimerle", "Heimerle + Meule"],
  ["Republic Metals", "Republic Metals"],
  ["South African Mint", "South African Mint"],
  ["StoneX", "StoneX"],
  ["Geiger", "Geiger Edelmetalle"],
  ["Bulmint", "Bulgarian Mint"],
  ["Bulgarian Mint", "Bulgarian Mint"],
  ["Scottish Bullion", "Scottish Bullion"],
  ["JM", "Johnson Matthey"],
  ["PMAP", "PAMP Suisse"]
];
var titleCase = (s) => s.toLowerCase().replace(/(^|[\s-])([a-z])/g, (_, a, b) => a + b.toUpperCase());
function refineryLabel(text4) {
  const raw = (text4 ?? "").trim();
  if (!raw) return "";
  const extra = EXTRA_REFINERIES.find(([spelling]) => spelling.toLowerCase() === raw.toLowerCase());
  if (extra) return extra[1];
  const listed = listedRefinery(raw);
  if (listed === null) return "";
  return listed ? DISPLAY[listed] ?? titleCase(listed) : raw;
}
var fold = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
var spellingRe = (s) => fold(s).split(/[^A-Za-z0-9]+/).filter(Boolean).join("[^A-Za-z0-9]{0,3}");
var REFINERY_NAMES = [
  ...REFINERIES.flatMap((r) => [r.refinery, ...r.spellings].map((s) => [s, DISPLAY[r.refinery] ?? titleCase(r.refinery)])),
  ...EXTRA_REFINERIES
].sort((a, b) => b[0].length - a[0].length);
var LABEL_OF = new Map(REFINERY_NAMES.map(([s, label]) => [fold(s).toLowerCase().replace(/[^a-z0-9]/g, ""), label]));
var REFINERY_RE = new RegExp(`(?<![A-Za-z0-9])(?:${REFINERY_NAMES.map(([s]) => spellingRe(s)).join("|")})(?![A-Za-z0-9])`, "gi");
var OFTEN_MISTYPED = ["Valcambi", "Metalor", "Umicore", "Heraeus", "Argor"];
function oneSlip(a, b) {
  if ([...a].sort().join("") === [...b].sort().join("")) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y || x === y.slice(1) || x.slice(1) === y.slice(1);
}
function tidyNames(text4) {
  return text4.replace(/([a-z]{2})(?=[A-Z]{0,3}\d{4,})/g, "$1 ").replace(/[A-Za-z]{4,9}/g, (w) => OFTEN_MISTYPED.find((n) => oneSlip(w.toLowerCase(), n.toLowerCase())) ?? w);
}
function refineriesIn(text4) {
  return [...text4.matchAll(REFINERY_RE)].map((m) => ({
    label: LABEL_OF.get(m[0].toLowerCase().replace(/[^a-z0-9]/g, "")) ?? "",
    at: m.index,
    end: m.index + m[0].length
  }));
}
var COIN_NAMES = [
  [/krugg?er+ands?\b|\bkrugers?\b/i, "Krugerrand"],
  [/kangaroo/i, "Kangaroo"],
  [/\bnuggets?\b/i, "Nugget"],
  [/britt?ann?ia/i, "Britannia"],
  [/\bmaple/i, "Maple Leaf"],
  [/phil+h?armoni/i, "Philharmonic"],
  [/buffalo/i, "Buffalo"],
  [/\bpandas?\b/i, "Panda"],
  [/trees? of life/i, "Tree of Life"],
  [/queen'?s'? beast/i, "Queen's Beasts"],
  [/tudor beast/i, "Tudor Beasts"],
  [/koala/i, "Koala"],
  [/kookaburra/i, "Kookaburra"],
  [/athenian owl/i, "Athenian Owl"],
  [/\blibertad/i, "Libertad"],
  [/\bangels?\b/i, "Angel"],
  [/\blunar\b|year of the/i, "Lunar"],
  [/half[\s-]*sovereign/i, "Half Sovereign"],
  [/quarter[\s-]*sovereign/i, "Quarter Sovereign"],
  [/double[\s-]*sovereign/i, "Double Sovereign"],
  [/(?:quintuple|five|5)[\s-]*sovereign/i, "Quintuple Sovereign"],
  [/sovereign/i, "Full Sovereign"]
];
var EAGLE = /(?:american|gold|silver|platinum)\s+(?:gold\s+|silver\s+)?eagle|\beagles?\b/i;
function coinName(text4) {
  const known = COIN_NAMES.find(([re]) => re.test(text4));
  if (known) return known[1];
  const foreign = readForeignCoin(text4);
  if (foreign?.sure) return foreign.coin.name;
  return EAGLE.test(text4) ? "American Eagle" : "";
}
var BAR = /\bbars?\b|combi\s?bar|kinebar|\bingots?\b/i;
var LOOSE = /\bmelt\b|\bscrap\b/i;
var COIN = /\bcoins?\b|maplegram|\bproofs?\b/i;
function lineType(...names) {
  for (const name of names) {
    if (!name) continue;
    if (LOOSE.test(name)) return null;
    if (BAR.test(name)) return "bar";
    if (COIN.test(name) || coinName(name)) return "coin";
  }
  return names.some((n) => n && refineriesIn(fold(n)).some((r) => !/mint/i.test(r.label))) ? "bar" : null;
}
var FRACTION = { half: "1/2", quarter: "1/4", tenth: "1/10", twentieth: "1/20" };
var num3 = (n) => String(Math.round(n * 100) / 100);
function weightLabel(text4) {
  const word = /\b(half|quarter|tenth|twentieth)[\s-]*(?:an?\s+)?(?:troy\s*)?(?:oz|ounce)/i.exec(text4)?.[1];
  if (word) return `${FRACTION[word.toLowerCase()]}oz`;
  const fraction = /(\d+)\s*\/\s*(\d+)\s*(?:troy\s*)?(?:oz|ounces?)\b/i.exec(text4);
  if (fraction) return `${fraction[1]}/${fraction[2]}oz`;
  const tola = /(\d+)\s*tolas?\b/i.exec(text4);
  if (tola) return `${tola[1]} tola`;
  const w = parseUnitWeight(text4);
  if (!w) return null;
  if (w.unit === "oz") return `${num3(w.value)}oz`;
  return w.value >= 1e3 ? `${num3(w.value / 1e3)}kg` : `${num3(w.value)}g`;
}
function recapProduct(line) {
  const names = [line.printedName, line.itemName].filter((n) => !!n);
  const type = lineType(...names, names.some((n) => LOOSE.test(n)) ? null : line.description);
  const all = [...names, line.description ?? ""];
  let weight = names.map(weightLabel).find(Boolean) ?? null;
  if (!weight && type === "coin") {
    const usual = unitSpec(line).weight;
    if (usual) weight = usual.unit === "oz" ? "1oz" : `${num3(usual.value)}g`;
  }
  weight ??= weightLabel(line.description ?? "");
  const product = weight && type ? `${weight} ${type}` : line.itemName.replace(/\s*\((?:(?:19|20)\d{2}|mixed years?)\)/gi, "").replace(/\s*-?\s*mixed years?\b/gi, "").replace(/\s{2,}/g, " ").trim();
  const coin = type === "bar" ? "" : all.map(coinName).find(Boolean);
  const printed = all.flatMap((t) => refineriesIn(tidyNames(fold(t))).map((r) => r.label));
  const refinery = printed.find((l) => l !== "Merrion Gold");
  return { product, type, mint: coin || refinery || refineryLabel(line.refinery) || printed[0] || "" };
}
var NOT_SERIALS = [
  /(?<!\d)\d{1,2}([./-])\d{1,2}\1\d{2,5}(?!\d)/g,
  // 24.09.25, 14/08/2026, and a slip like 02/05/20204
  /\b\d{3}\/1000\b/g,
  // fineness
  /\((?:grams?|oz|ounces?)\)\s*:?\s*[\d.,]+/gi,
  /(?<!\d)71(?:06|08|18)\d{4,6}(?!\d)/g,
  // customs codes
  /\bEORI\b\W*\w+/gi,
  /(?<!\d)20\d{2}([./-])\d{1,2}\1\d{1,2}(?!\d)/g,
  /\b(?:collect\w*|deliver\w*|sold|bought|posted)\b[\s:-]*\d{1,2}[./-]\d{1,2}(?!\d)/gi,
  /\b(?:commodity|tariff|hs|hts)\s*(?:code)?\s*(?:no\.?)?\s*[-:]?\s*\d{4,10}/gi,
  /\b(?:ticket|order|invoice|from|a-?mark|po|ref(?:erence)?)\s*(?:no\.?|number)?\s*[:#]+\s*[A-Z-]*\d+/gi,
  /\b(?:INV|PSIN|PPIN|PPI|SOR|POR|SQT|SO|PO)-?\d{4,}/g,
  /\b(?:DU-)?G?P-?20\d{6}\b/g,
  /(?:tel|phone|mobile)\b[^A-Za-z]{6,20}|\+\d[\d\s()-]{7,}\d/gi,
  /[€$£]\s*\d[\d.,]*/g,
  /\d[\d.,]*\s*(?:€|eur|euro|gbp|usd)\b/gi,
  /(?<![A-Za-z\d])\d[\d.,]*\s*(?:troy\s*)?(?:oz|ounces?|g|gr|grams?|gram|kg|kilos?|%|ct|carats?|k|mm|x|years?|weeks?|days?|pcs|pieces?|bars?|coins?)\b/gi,
  /\d[\d.,]*\s*%/g,
  /(?<![A-Za-z\d.])\d{1,3}(?:,\d{3})+(?:\.\d+)?(?!\d)/g,
  // 70,000.62
  /(?<![A-Za-z\d])\d{0,4}\.\d{1,4}(?!\d)/g
  // 999.9, .9167
];
var SERIAL = /(?<![A-Za-z0-9])(?:[A-Z]{1,5}-\d{3,10}|(?!(?:MG|NO|OZ|KG|EU|UK|US|CH|TO|OF|IN|ON|AT)\s)[A-Z]{1,2}\s\d{4,8}|\d{4}-\d{5,8}|\d{4}\/\d{4}|(?=(?:[A-Z]*\d){4})[A-Z0-9]{4,14}|[A-Z]{1,3}\d{3})(?![A-Za-z0-9])/g;
var YEAR = /^(?:19|20)\d{2}$/;
var LABELS = /^(?:serials?|numbers?|nos?|sn|collect\w*|deliver\w*|bars?|purity|origin|weight|code|manufacturer|contact|date|delivery|gold|silver|bullion|investment|grade|storage|fine|cast|from|x)$/i;
function unlistedRefinery(before) {
  const named = /(?:^|[\n¦]|\s-\s)\s*([A-Z][A-Za-z&.+' -]{2,30}?)\s*:\s*$/.exec(before)?.[1];
  if (named && !named.split(/\s+/).some((w) => LABELS.test(w))) return named.trim();
  const words2 = /(?:^|[\n¦]|-)\s*((?:[A-Z][A-Za-z&.']*\s+){2,4})$/.exec(before)?.[1]?.trim();
  if (words2 && !words2.split(/\s+/).some((w) => LABELS.test(w))) return words2;
  const short = /(?<![A-Za-z])([A-Z]{2,5})\s*[-:]?\s*$/.exec(before)?.[1];
  return short && !LABELS.test(short) ? short : "";
}
function rangeOf(text4, bars, quantity) {
  const [a, b] = bars;
  if (bars.length !== 2 || !a || !b || quantity < 3) return null;
  const from = /^(\D*)(\d+)$/.exec(a.serial);
  const to = /^(\D*)(\d+)$/.exec(b.serial);
  if (!from || !to || from[1] !== to[1] || from[2].length !== to[2].length) return null;
  if (Number(to[2]) - Number(from[2]) + 1 !== quantity || !/\d\s*(?:-|–|to)\s*[A-Z]*\s?\d/i.test(text4)) return null;
  return Array.from({ length: quantity }, (_, i) => ({
    refinery: a.refinery,
    serial: `${from[1]}${String(Number(from[2]) + i).padStart(from[2].length, "0")}`
  }));
}
function readBars(description, quantity) {
  let text4 = tidyNames(fold(description.replace(/\u00a0/g, " "))).replace(/\b[A-Za-z]{1,2}(?=\d{5,8}\b)/g, (letters) => letters.toUpperCase());
  for (const re of NOT_SERIALS) text4 = text4.replace(re, " \xA6 ");
  const named = refineriesIn(text4);
  for (const r of named) text4 = text4.slice(0, r.at) + " ".repeat(r.end - r.at) + text4.slice(r.end);
  const found = [];
  let unlisted = null;
  let last = -1;
  for (const m of text4.matchAll(SERIAL)) {
    const serial = m[0].replace(/\s+/g, "");
    if (YEAR.test(serial)) continue;
    const before = named.filter((r) => r.end <= m.index).at(-1);
    const start = Math.max(last, before?.end ?? -1);
    if (/^\d{4}$/.test(serial) && (start < 0 || /[^\s,;:|/-]/.test(text4.slice(start, m.index)))) continue;
    last = m.index + m[0].length;
    unlisted ??= before ? "" : unlistedRefinery(text4.slice(0, m.index)) || (serial.startsWith("MGA") ? "Merrion Gold" : "");
    found.push({ serial, refinery: before?.label ?? (unlisted || named[0]?.label || ""), sure: serial.length > 4 });
  }
  const unique = found.filter((f, i) => found.findIndex((o) => o.serial === f.serial) === i);
  let kept = found.length === quantity ? found : unique;
  if (kept.length > quantity && kept.some((f) => f.sure)) kept = kept.filter((f) => f.sure);
  const bars = kept.map(({ serial, refinery }) => ({ serial, refinery }));
  return rangeOf(text4, bars, quantity) ?? bars;
}
function refineryOfRest(description, bars) {
  const named = [...new Set(refineriesIn(tidyNames(fold(description))).map((r) => r.label))];
  const unused = named.filter((n) => !bars.some((b) => b.refinery === n));
  if (unused.length === 1) return unused[0];
  return unused.length === 0 && named.length === 1 ? named[0] : "";
}

// src/holdings.ts
import { z as z41 } from "zod";
var DP = 6;
var ONE = 10n ** BigInt(DP);
var SCALE2 = ONE * ONE;
function parseSpotInput(raw) {
  let v = raw.replace(/[^0-9.,-]/g, "");
  if (v.includes("-")) return null;
  const dot = v.lastIndexOf(".");
  const comma = v.lastIndexOf(",");
  if (dot >= 0 && comma >= 0) v = dot > comma ? v.replace(/,/g, "") : v.replace(/\./g, "").replace(",", ".");
  else if (/^[1-9]\d{0,2}((,\d{3})+|(\.\d{3}){2,})$/.test(v)) v = v.replace(/[.,]/g, "");
  else v = v.replace(",", ".");
  if (!/^\d*\.?\d+$|^\d+\.$/.test(v)) return null;
  if (/^0*\.?0*$/.test(v)) return null;
  return v.endsWith(".") ? v.slice(0, -1) : v;
}
function toScaled(s) {
  const [whole = "0", frac = ""] = s.trim().split(".");
  return BigInt(whole || "0") * ONE + BigInt(frac.padEnd(DP, "0").slice(0, DP));
}
function divRound(n, d) {
  const neg = n < 0n !== d < 0n;
  const a = n < 0n ? -n : n;
  const b = d < 0n ? -d : d;
  const q = (2n * a + b) / (2n * b);
  return neg ? -q : q;
}
function group(whole) {
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}
function money(scaled2, signed) {
  const cents = divRound(scaled2, SCALE2 / 100n);
  const neg = cents < 0n;
  const a = neg ? -cents : cents;
  const text4 = `${group((a / 100n).toString())}.${(a % 100n).toString().padStart(2, "0")}`;
  return (neg ? "-" : signed ? "+" : "") + text4;
}
function pct(tenths) {
  const neg = tenths < 0n;
  const a = neg ? -tenths : tenths;
  return `${neg ? "-" : "+"}${a / 10n}.${a % 10n}%`;
}
var wholeCents = (scaled2) => divRound(scaled2, SCALE2 / 100n) * (SCALE2 / 100n);
function computeHoldings(lots, spotRaw) {
  const spotText = parseSpotInput(spotRaw);
  if (spotText === null || lots.length === 0) return null;
  const spot2 = toScaled(spotText);
  let totalValue = 0n;
  let totalCost = 0n;
  const out = [];
  for (const lot of lots) {
    const value = wholeCents(toScaled(lot.oz) * spot2);
    const cost = wholeCents(toScaled(lot.cost) * ONE);
    totalValue += value;
    totalCost += cost;
    out.push({ value: money(value, false), gain: money(value - cost, true) });
  }
  const gain = totalValue - totalCost;
  const totalGainPct = totalCost === 0n ? "\u2013" : pct(divRound(gain * 1000n, totalCost));
  const averageNote = totalValue >= totalCost ? "Spot is at or above your average cost" : totalValue === 0n ? "\u2013" : `Spot needs to rise ${(divRound((totalCost - totalValue) * 1000n, totalValue) / 10n).toString()}.${(divRound((totalCost - totalValue) * 1000n, totalValue) % 10n).toString()}% to reach your average cost`;
  return {
    lots: out,
    totalValue: money(totalValue, false),
    totalGain: money(gain, true),
    totalGainPct,
    averageNote
  };
}
var RecapLotCandidateSchema = z41.object({
  key: z41.string(),
  invoiceRef: z41.string(),
  name: z41.string(),
  metal: z41.enum(["GOLD", "SILVER"]),
  qty: z41.number(),
  /** Fine troy ounces as a decimal string, null when weight or purity is not known (staff fill it in). */
  fineOz: z41.string().nullable(),
  /** Cost as a decimal string, null when unknown. */
  cost: z41.string().nullable(),
  /** On by default only when both fineOz and cost are known. */
  included: z41.boolean(),
  /** Serial numbers of the bars on the line; empty when the document lists none. */
  serials: z41.array(z41.string()),
  /** Refiner or mint of the bars; empty when not known. */
  refinery: z41.string()
});
function plain2(n) {
  return n.toFixed(DP).replace(/\.?0+$/, "");
}
var inOunces = (line) => line.qty >= 100 && /total ounces/i.test(`${line.itemName} ${line.printedName ?? ""} ${line.description ?? ""}`);
function barsOf(line, isBar, count2) {
  const listed = (line.serials ?? []).map((s) => s.trim()).filter((s) => /\d/.test(s) && !/collect|deliver/i.test(s));
  if (listed.length > 0) {
    const read = readBars((line.serials ?? []).join("\n"), count2);
    return read.length >= listed.length ? read : listed.map((serial) => ({ serial, refinery: "" }));
  }
  return isBar ? readBars(line.description ?? "", count2) : [];
}
function splitOver(total, sizes, scale) {
  if (total === null) return sizes.map(() => null);
  const each = shares(total, sizes.reduce((a, n) => a + n, 0), scale);
  let at2 = 0;
  return sizes.map((n) => plain2(each.slice(at2, at2 += n).reduce((a, v) => a + Math.round(Number(v) * scale), 0) / scale));
}
function draftRecapLots(lines) {
  const lots = [];
  const notes = [];
  for (const line of lines) {
    const metal = line.metal?.toUpperCase();
    if (metal !== "GOLD" && metal !== "SILVER") continue;
    const { product, type, mint } = recapProduct({ ...line, metal });
    const quote = `${line.invoiceRef}, "${line.printedName || line.itemName || product}"`;
    const itemName = [line.itemName, parseUnitWeight(line.itemName) ? "" : line.printedName, type === "coin" ? mint : ""].filter(Boolean).join(" ");
    const { weight, purityPermille } = unitSpec({ ...line, itemName, metal });
    const loose = inOunces(line);
    let fineOz = null;
    const coinOz = type === "bar" ? null : namedFineOz({ ...line, itemName, metal });
    if (loose && purityPermille) fineOz = plain2(line.qty * (purityPermille / 1e3));
    else if (coinOz !== null) fineOz = plain2(line.qty * coinOz);
    else if (weight && purityPermille) {
      const oz = weight.unit === "oz" ? weight.value : weight.value / GRAMS_PER_TROY_OUNCE;
      fineOz = plain2(line.qty * oz * (purityPermille / 1e3));
    }
    const cost = line.cost === null ? null : plain2(line.cost);
    let bars = barsOf(line, type !== "coin", line.qty);
    const count2 = loose ? Math.max(1, bars.length) : line.qty;
    if (Number.isInteger(count2) && bars.length > count2 && type !== "coin") {
      notes.push(`${quote}: ${bars.length} possible serials for ${count2} ${count2 === 1 ? "bar" : "bars"}, so none is filled in (${bars.map((b) => b.serial).join(", ")}).`);
      bars = [];
    } else if (Number.isInteger(count2) && bars.length > 0 && bars.length < count2 && type !== "coin") {
      notes.push(`${quote}: ${bars.length} of ${count2} serials found. Add the others.`);
    }
    if (type === "coin" && !mint) notes.push(`${quote}: the coin is not named. Enter its mint.`);
    const groups = [];
    const add = (refinery, serials, qty) => {
      const same2 = groups.find((g) => g.refinery === refinery);
      if (same2) {
        same2.serials.push(...serials);
        same2.qty += qty;
      } else groups.push({ refinery, serials: [...serials], qty });
    };
    const whole = Number.isInteger(count2) && type !== "coin";
    if (whole) {
      for (const b of bars) add(refineryLabel(b.refinery) || mint, [b.serial], 1);
      const rest = count2 - bars.length;
      if (rest > 0) add(bars.length === 0 ? mint : refineryOfRest(line.description ?? "", bars), [], rest);
    }
    if (groups.length === 0) groups.push({ refinery: mint, serials: bars.map((b) => b.serial), qty: count2 });
    const sizes = groups.map((g) => g.qty);
    const ozOf = groups.length === 1 ? [fineOz] : splitOver(fineOz, sizes, 10 ** DP);
    const costOf = groups.length === 1 ? [cost] : splitOver(cost, sizes, 100);
    groups.forEach(
      (g, i) => lots.push({
        key: groups.length === 1 ? line.key : `${line.key}/${i + 1}`,
        invoiceRef: line.invoiceRef,
        name: product,
        metal,
        qty: g.qty,
        fineOz: ozOf[i] ?? null,
        cost: costOf[i] ?? null,
        included: fineOz !== null && cost !== null,
        serials: g.serials,
        refinery: g.refinery
      })
    );
  }
  return { lots, notes };
}
var buildRecapLots = (lines) => draftRecapLots(lines).lots;
var MAX_RECAP_ROWS = 200;
function isBarLine(line) {
  return /\bbars?\b/i.test(line.name ?? "");
}
function recapRowCount(line) {
  if (!isBarLine(line)) return 1;
  const whole = line.qty !== void 0 && Number.isInteger(line.qty) ? line.qty : 1;
  return Math.max(whole, line.serials?.length ?? 0, 1);
}
function shares(total, n, scale) {
  const units = Math.round(Number(total) * scale);
  const base = Math.floor(units / n);
  return Array.from({ length: n }, (_, i) => plain2((base + (i < units - base * n ? 1 : 0)) / scale));
}
function recapRows(lines) {
  return lines.flatMap((line) => {
    const n = recapRowCount(line);
    const oz = shares(line.fineOz, n, 10 ** DP);
    const cost = shares(line.cost, n, 100);
    return oz.map((fineOz, i) => ({ ...line, fineOz, cost: cost[i], serial: isBarLine(line) ? line.serials?.[i] ?? "" : (line.serials ?? []).join(", ") }));
  });
}
var RecapLookupRequestSchema = z41.object({
  /** Invoice numbers (Zoho-era or Business Central document numbers) of one customer. */
  invoiceRefs: z41.array(z41.string().trim().min(1).max(60)).min(1).max(20)
});
var RecapLookupResponseSchema = z41.object({
  customerId: z41.number().int().positive(),
  /** For the review screen only; never stored in a record or logged. */
  customerName: z41.string(),
  /** Always EUR: recaps are shown in euro. */
  currency: z41.string(),
  lots: z41.array(RecapLotCandidateSchema),
  /** What staff should know about the costs, such as VAT being included. */
  notes: z41.array(z41.string()).optional()
});
var RecapImportResponseSchema = RecapLookupResponseSchema.extend({
  /** Null when the printed customer name did not match exactly one customer. */
  customerId: z41.number().int().positive().nullable(),
  source: z41.literal("IMPORT"),
  documentKind: DocumentKindSchema,
  documentNo: z41.string(),
  customerLinked: z41.boolean(),
  /** What staff should look at: lines left out, products not recognised, values to check. */
  notes: z41.array(z41.string())
});
var Decimal = z41.string().regex(/^\d+(\.\d{1,6})?$/, "Use a plain number");
var RecapReadySchema = z41.object({
  kind: z41.literal("RECAP"),
  /** Null for an imported document whose customer is not in Goldilocks; the typed name is then in customerName. */
  customerId: z41.number().int().positive().nullable(),
  customerName: z41.string().trim().min(1).max(200).optional(),
  invoiceRefs: z41.array(z41.string().trim().min(1).max(60)).min(1).max(20),
  /** ISO currency code taken from the customer's invoices. */
  currency: z41.string().regex(/^[A-Z]{3}$/),
  /** Spot price per troy ounce as typed; read with parseSpotInput. */
  spot: z41.string().trim().min(1).max(20),
  date: z41.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  lots: z41.array(
    z41.object({
      invoiceRef: z41.string().trim().min(1).max(60),
      name: z41.string().trim().min(1).max(200),
      metal: z41.enum(["GOLD", "SILVER"]),
      fineOz: Decimal,
      cost: Decimal,
      /** Bars or items on the line; absent on recaps stored before rows were per bar. */
      qty: z41.number().positive().max(1e4).optional(),
      /** One per bar, in order; empty where a bar has none. */
      serials: z41.array(z41.string().trim().max(60)).max(200).default([]),
      refinery: z41.string().trim().max(60).default("")
    })
  ).min(1).max(MAX_RECAP_ROWS)
}).refine((d) => d.lots.reduce((a, l) => a + recapRowCount(l), 0) <= MAX_RECAP_ROWS, {
  message: `A recap holds up to ${MAX_RECAP_ROWS} rows.`,
  path: ["lots"]
}).refine((d) => parseSpotInput(d.spot) !== null, { message: "Enter the spot price.", path: ["spot"] }).refine((d) => d.customerId !== null || d.customerName !== void 0, {
  message: "Enter the customer name.",
  path: ["customerName"]
});

// src/invoice-correction.ts
import { z as z42 } from "zod";
var InvoiceLineSchema = z42.object({
  productName: z42.string(),
  /** The serial number column. Empty when the invoice has none. */
  serial: z42.string(),
  /** Free text under the line, where serial numbers go. */
  comment: z42.string(),
  quantity: z42.string(),
  unitPrice: z42.string(),
  lineTotal: z42.string(),
  vatRate: z42.string()
});
var InvoiceModelSchema = z42.object({
  invoiceNo: z42.string(),
  invoiceDate: z42.string(),
  dueDate: z42.string(),
  /** The customer block exactly as printed. It is only compared, never stored or logged. */
  customerBlock: z42.string(),
  currency: z42.string(),
  lines: z42.array(InvoiceLineSchema),
  net: z42.string(),
  vat: z42.string(),
  gross: z42.string(),
  /** Payment made and balance due, when the invoice prints them. */
  paid: z42.string().optional(),
  balanceDue: z42.string().optional()
});
var NEXT_STEP = "Issue a credit note and a new invoice in Business Central instead.";
function normaliseAmount(value) {
  const cleaned = value.replace(/[,\s€$£]/g, "").replace(/^\(-\)/, "-");
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return cleaned;
  const [whole = "0", fraction = ""] = cleaned.split(".");
  const trimmed = fraction.replace(/0+$/, "");
  const sign = whole.startsWith("-") ? "-" : "";
  const digits = whole.replace("-", "").replace(/^0+(?=\d)/, "");
  return `${sign}${digits}${trimmed ? `.${trimmed}` : ""}`;
}
var blocked = (field2) => ({
  allowed: false,
  field: field2,
  reason: `The ${field2} cannot be changed on an issued invoice. ${NEXT_STEP}`
});
function sameAmount(a, b) {
  return normaliseAmount(a) === normaliseAmount(b);
}
function classifyCorrection(before, after) {
  if (before.invoiceNo !== after.invoiceNo) return blocked("invoice number");
  if (before.invoiceDate !== after.invoiceDate) return blocked("invoice date");
  if (before.dueDate !== after.dueDate) return blocked("due date");
  if (before.customerBlock !== after.customerBlock) return blocked("customer");
  if (before.currency !== after.currency) return blocked("currency");
  if (before.lines.length !== after.lines.length) return blocked("number of lines");
  for (let i = 0; i < before.lines.length; i += 1) {
    const b = before.lines[i];
    const a = after.lines[i];
    const n = i + 1;
    if (!sameAmount(b.quantity, a.quantity)) return blocked(`line ${n} quantity`);
    if (!sameAmount(b.unitPrice, a.unitPrice)) return blocked(`line ${n} unit price`);
    if (!sameAmount(b.lineTotal, a.lineTotal)) return blocked(`line ${n} line total`);
    if (!sameAmount(b.vatRate, a.vatRate)) return blocked(`line ${n} VAT rate`);
  }
  if (!sameAmount(before.net, after.net)) return blocked("net total");
  if (!sameAmount(before.vat, after.vat)) return blocked("VAT total");
  if (!sameAmount(before.gross, after.gross)) return blocked("gross total");
  if (!sameAmount(before.paid ?? "", after.paid ?? "")) return blocked("payment made");
  if (!sameAmount(before.balanceDue ?? "", after.balanceDue ?? "")) return blocked("balance due");
  for (let i = 0; i < after.lines.length; i += 1) {
    if (after.lines[i].productName.trim() === "") {
      return { allowed: false, field: `line ${i + 1} product name`, reason: "A product name cannot be left empty." };
    }
  }
  return { allowed: true };
}
var CorrectionEditSchema = z42.discriminatedUnion("kind", [
  z42.object({
    kind: z42.literal("REPLACE_TEXT"),
    role: z42.enum(["PRODUCT_NAME", "SERIAL", "LINE_COMMENT"]),
    lineIndex: z42.number().int().min(0).max(200),
    oldText: z42.string().min(1).max(300),
    newText: z42.string().trim().min(1).max(300)
  }),
  z42.object({
    kind: z42.literal("ADD_SERIAL"),
    lineIndex: z42.number().int().min(0).max(200),
    text: z42.string().trim().min(1).max(300)
  }),
  z42.object({
    kind: z42.literal("ADD_LINE_COMMENT"),
    lineIndex: z42.number().int().min(0).max(200),
    text: z42.string().trim().min(1).max(300)
  })
]);
var CorrectionRequestSchema = z42.object({
  /** The version the person was looking at; the server answers 409 if a newer one exists. */
  baseVersion: z42.number().int().min(0),
  /** Why the correction is made. Kept on the correction record, never in the audit detail or logs. */
  reason: z42.string().trim().min(5).max(500),
  edits: z42.array(CorrectionEditSchema).min(1).max(20)
});
var InvoiceCorrectionStateSchema = z42.object({
  invoiceNo: z42.string(),
  /** The latest stored version. 0 is the invoice as uploaded. */
  version: z42.number().int().min(0),
  /** False when the file just uploaded differs from the stored original; the stored version is still the one used. */
  sameAsOriginal: z42.boolean(),
  lines: z42.array(
    z42.object({
      productName: z42.string(),
      serial: z42.string(),
      comment: z42.string()
    })
  ),
  versions: z42.array(
    z42.object({
      version: z42.number().int().min(0),
      createdAt: z42.string(),
      createdBy: z42.string(),
      reason: z42.string()
    })
  )
});
var BC_FOLLOW_UP_STATES = ["BC_PENDING", "BC_DONE"];
var BcFollowUpItemSchema = z42.object({
  id: z42.number().int(),
  invoiceNo: z42.string(),
  version: z42.number().int(),
  state: z42.enum(BC_FOLLOW_UP_STATES),
  createdAt: z42.string(),
  createdBy: z42.string(),
  doneBy: z42.string().nullable(),
  doneAt: z42.string().nullable()
});
var BcFollowUpListResponseSchema = z42.object({
  items: z42.array(BcFollowUpItemSchema)
});

// src/analytics.schema.ts
import { z as z43 } from "zod";
var ANALYTICS_PRESETS = ["30d", "90d", "12m", "ytd", "month"];
var AnalyticsPresetSchema = z43.enum(ANALYTICS_PRESETS);
var AnalyticsQuerySchema = z43.object({
  preset: AnalyticsPresetSchema.default("90d")
});
function resolveAnalyticsPeriod(preset, today) {
  const end = /* @__PURE__ */ new Date(`${today}T00:00:00Z`);
  const start = new Date(end);
  if (preset === "30d") start.setUTCDate(start.getUTCDate() - 29);
  else if (preset === "90d") start.setUTCDate(start.getUTCDate() - 89);
  else if (preset === "12m") {
    const yearAgo = new Date(Date.UTC(end.getUTCFullYear() - 1, end.getUTCMonth(), 1));
    const lastDay = new Date(Date.UTC(yearAgo.getUTCFullYear(), yearAgo.getUTCMonth() + 1, 0)).getUTCDate();
    yearAgo.setUTCDate(Math.min(end.getUTCDate(), lastDay) + 1);
    start.setTime(yearAgo.getTime());
  } else if (preset === "month") start.setUTCDate(1);
  else start.setUTCMonth(0, 1);
  const days = Math.round((end.getTime() - start.getTime()) / 864e5) + 1;
  const prevEnd = new Date(start);
  prevEnd.setUTCDate(prevEnd.getUTCDate() - 1);
  const prevStart = new Date(prevEnd);
  prevStart.setUTCDate(prevStart.getUTCDate() - (days - 1));
  const iso = (d) => d.toISOString().slice(0, 10);
  return {
    preset,
    current: { from: iso(start), to: iso(end) },
    previous: { from: iso(prevStart), to: iso(prevEnd) }
  };
}
var AiFeedbackRequestSchema = z43.object({ helpful: z43.boolean() });
var QUOTE_LINK_DAYS = 7;
var HELD_CUTOFF_SETTING_KEY = "analytics.heldCutoff";
var DEFAULT_HELD_CUTOFF = "2026-07-01";
var isRealIsoDate = (v) => {
  const d = /* @__PURE__ */ new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};
var HeldCutoffSchema = z43.object({
  date: z43.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use the form YYYY-MM-DD").refine(isRealIsoDate, "That is not a real date")
});

// src/price-history.schema.ts
import { z as z44 } from "zod";
var PriceOnDateQuerySchema = z44.object({
  /** YYYY-MM-DD. Left out: the latest recorded day. */
  date: z44.iso.date().optional()
});

// src/people.schema.ts
import { z as z45 } from "zod";
var Reason2 = z45.string().trim().min(3, "Say why, in a few words").max(300);
var ROLES = SessionUserRoleEnum.options;
var PermissionOverrideSchema = z45.object({
  key: PermissionKeySchema,
  granted: z45.boolean(),
  /** ISO date-time; null means no end date. */
  expiresAt: z45.string().max(64).datetime().nullable()
});
var AdminUserSchema = z45.object({
  id: z45.string(),
  email: z45.string(),
  firstName: z45.string(),
  lastName: z45.string(),
  role: SessionUserRoleEnum,
  admin: z45.boolean(),
  isActive: z45.boolean(),
  branch: SessionBranchSchema.nullable(),
  lastLoginAt: z45.string().nullable(),
  overrides: z45.array(
    PermissionOverrideSchema.extend({ reason: z45.string(), createdBy: z45.string(), createdAt: z45.string() })
  ),
  /** What the person can use right now: role preset plus live overrides (admins hold everything). */
  permissions: PermissionListResponseSchema
});
var AdminUserListSchema = z45.array(AdminUserSchema);
var UpdateUserRequestSchema = z45.object({
  role: SessionUserRoleEnum.optional(),
  admin: z45.boolean().optional(),
  isActive: z45.boolean().optional(),
  branchId: z45.number().int().positive().nullable().optional(),
  reason: Reason2
}).refine((v) => v.role !== void 0 || v.admin !== void 0 || v.isActive !== void 0 || v.branchId !== void 0, {
  message: "Nothing to change"
});
var SetOverridesRequestSchema = z45.object({
  /** The person's full set of overrides after the change (replaces what they had). */
  overrides: z45.array(PermissionOverrideSchema).refine((o) => new Set(o.map((x) => x.key)).size === o.length, {
    message: "One override per permission"
  }),
  reason: Reason2
});
var PermissionMatrixSchema = z45.object(
  Object.fromEntries(ROLES.map((r) => [r, PermissionListResponseSchema]))
);
var UpdatePermissionMatrixRequestSchema = z45.object({
  changes: z45.array(z45.object({ role: SessionUserRoleEnum, key: PermissionKeySchema, granted: z45.boolean() })).min(1, "Nothing to change"),
  reason: Reason2
});
var InviteUserRequestSchema = z45.object({
  email: z45.string().max(254).trim().toLowerCase().email(),
  firstName: z45.string().max(200).min(1, "First name is required"),
  lastName: z45.string().max(200).min(1, "Last name is required"),
  role: SessionUserRoleEnum,
  admin: z45.boolean().default(false),
  branchId: z45.number().int().positive().nullable().default(null)
});
function diffPermissionMatrix(before, after) {
  const out = [];
  for (const role of ROLES) {
    const was = new Set(before[role]);
    const now = new Set(after[role]);
    for (const key of PERMISSION_KEYS) {
      if (was.has(key) !== now.has(key)) out.push({ role, key, granted: now.has(key) });
    }
  }
  return out;
}
function diffUserChanges(before, patch) {
  return ["role", "admin", "isActive", "branchId"].filter((f) => patch[f] !== void 0 && patch[f] !== before[f]).map((field2) => ({ field: field2, from: before[field2], to: patch[field2] }));
}
var describeOverride = (o) => `${o.granted ? "grant" : "remove"}${o.expiresAt ? ` until ${o.expiresAt.slice(0, 10)}` : ""}`;
var overrideIdentity = (o) => `${o.granted}|${o.expiresAt ? new Date(o.expiresAt).toISOString() : ""}`;
function diffOverrides(before, after) {
  const a = new Map(before.map((o) => [o.key, o]));
  const b = new Map(after.map((o) => [o.key, o]));
  const id4 = (o) => o ? overrideIdentity(o) : null;
  const text4 = (o) => o ? describeOverride(o) : null;
  return [.../* @__PURE__ */ new Set([...a.keys(), ...b.keys()])].sort().filter((k) => id4(a.get(k)) !== id4(b.get(k))).map((key) => ({ key, from: text4(a.get(key)), to: text4(b.get(key)) }));
}

// src/activity.schema.ts
import { z as z46 } from "zod";
var ACTIVITY_AREAS = [
  "dashboard",
  "pricing",
  "orders",
  "customer-orders",
  "customers",
  "inventory",
  "stocktake",
  "invoices",
  "tradesheets",
  "import",
  "knowledge",
  "assistant",
  "analytics",
  "rules",
  "project",
  "admin",
  "settings",
  "other"
];
var ACTIVITY_AREA_LABELS = {
  dashboard: "Pricing workbook",
  pricing: "Pricing",
  orders: "Orders",
  "customer-orders": "Customer orders",
  customers: "Customers",
  inventory: "Inventory",
  stocktake: "Stocktake",
  invoices: "Invoices",
  tradesheets: "Tradesheets",
  import: "Import",
  knowledge: "Knowledge",
  assistant: "Assistant",
  analytics: "Analytics",
  rules: "Rules",
  project: "Project",
  admin: "Admin",
  settings: "Settings",
  other: "Other"
};
function activityAreaOf(path) {
  const first = (path.replace(/^[#/]+/, "").split(/[/?#]/)[0] ?? "").toLowerCase();
  return ACTIVITY_AREAS.includes(first) ? first : "other";
}
var ACTIVITY_ACTION_LABELS = {
  "price.copy": "Copied a price",
  "assistant.ask": "Asked the assistant",
  "order.update": "Updated an order",
  "handover.create": "Wrote a handover",
  "customer-order.create": "Logged a customer order",
  "customer-order.update": "Updated a customer order",
  "product.update": "Edited a product",
  "market-mode.set": "Changed market mode",
  "import.run": "Ran an import",
  "stocktake.update": "Worked on a stocktake",
  "live-stock.paste": "Pasted live stock",
  "live-stock.update": "Updated live stock",
  "kb.edit": "Edited an SOP",
  "export.csv": "Exported a file"
};
var activityActionLabel = (key) => ACTIVITY_ACTION_LABELS[key] ?? key;
var ActivityEventSchema = z46.object({
  kind: z46.enum(["view", "action"]),
  area: z46.enum(ACTIVITY_AREAS),
  action: z46.string().regex(/^[a-z][a-z.-]{1,40}$/).optional(),
  detail: z46.string().trim().max(120).optional(),
  /** When it happened in the browser; the server keeps it only if it is within the last 15 minutes. */
  at: z46.string().max(64).datetime().optional()
});
var ActivityBatchSchema = z46.object({
  events: z46.array(ActivityEventSchema).max(50).default([]),
  /** Seconds of active use since the last batch (tab visible and touched); capped server-side. */
  activeSeconds: z46.number().int().min(0).max(600).default(0)
});

// src/settings.schema.ts
import { z as z47 } from "zod";
var NOTIFICATION_KINDS = ["feed_down", "order_step", "import_review", "permission_changed", "price_alert"];
var NotificationKindSchema = z47.enum(NOTIFICATION_KINDS);
var NOTIFICATION_LABELS = {
  feed_down: "Price feed failing or prices stale",
  order_step: "An order reached a new step",
  import_review: "An import finished or items wait for review",
  permission_changed: "Someone\u2019s role or permissions changed",
  price_alert: "A metal price crossed your alert"
};
var USER_PREFERENCES_MAX_BYTES = 8e3;
var TradeSheetCodeSchema = z47.string().trim().max(6).regex(/^[\p{L}\p{N}]*$/u, "Use letters and numbers only.").default("");
var UserPreferencesSchema = z47.object({
  /** The page-wide Simple / Detailed switch. */
  detail: z47.enum(["simple", "detailed"]).default("detailed"),
  /** Single-key shortcuts (1–4, T, G, A, P, Q, /). Ctrl+K and arrows always work. */
  singleKeyShortcuts: z47.boolean().default(true),
  quote: z47.object({
    signOff: z47.string().max(300).default(""),
    defaultChannel: z47.enum(["whatsapp", "email"]).nullable().default(null)
  }).default({ signOff: "", defaultChannel: null }),
  board: z47.object({
    view: z47.string().max(40).default("GOLD"),
    pins: z47.array(z47.number().int().positive()).max(60).default([])
  }).default({ view: "GOLD", pins: [] }),
  /** This person's own initials and branch code on copied trade sheet rows. */
  tradeSheet: z47.object({ initials: TradeSheetCodeSchema, branch: TradeSheetCodeSchema }).default({ initials: "", branch: "" }),
  notifications: z47.object({ muted: z47.array(NotificationKindSchema).default([]) }).default({ muted: [] })
}).refine((v) => JSON.stringify(v).length <= USER_PREFERENCES_MAX_BYTES, { message: "Those settings are too large to save." });
var CompanyQuoteTemplateSchema = z47.object({
  opening: z47.string().trim().max(500).nullable(),
  closingNote: z47.string().trim().max(1e3).nullable()
});
var QUOTE_PLACEHOLDERS = ["name", "spot_time"];
function renderQuoteText(template, values) {
  return template.replace(
    /\{(\w+)\}/g,
    (whole, key) => QUOTE_PLACEHOLDERS.includes(key) ? values[key] : whole
  );
}
var NotificationSchema = z47.object({
  id: z47.number().int(),
  kind: NotificationKindSchema,
  title: z47.string(),
  body: z47.string(),
  link: z47.string().nullable(),
  createdAt: z47.string(),
  readAt: z47.string().nullable()
});
var NotificationListSchema = z47.object({ items: z47.array(NotificationSchema), unread: z47.number().int() });
function isMuted(prefs, kind) {
  return prefs.muted.includes(kind);
}
var SignedInSessionSchema = z47.object({
  id: z47.string(),
  device: z47.string(),
  ip: z47.string().nullable(),
  createdAt: z47.string(),
  lastActiveAt: z47.string(),
  current: z47.boolean()
});
var SignedInSessionListSchema = z47.array(SignedInSessionSchema);
function parseUserAgent(ua) {
  if (!ua) return "Unknown device";
  const browser = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const system = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X|Macintosh/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "unknown system";
  return `${browser} on ${system}`;
}
var MarkNotificationsReadSchema = z47.object({ ids: z47.array(z47.number().int().positive()).max(200).optional() });

// src/price-alert.schema.ts
import { z as z48 } from "zod";
var PRICE_ALERT_MAX_PER_PERSON = 10;
var PRICE_ALERT_DIRECTIONS = ["above", "below"];
var PriceAlertDirectionSchema = z48.enum(PRICE_ALERT_DIRECTIONS);
var PriceAlertMetalSchema = z48.enum(["GOLD", "SILVER", "PLATINUM", "PALLADIUM"]);
var CreatePriceAlertSchema = z48.object({
  metalType: PriceAlertMetalSchema,
  direction: PriceAlertDirectionSchema,
  priceEur: z48.number().positive().max(1e6)
});
var PriceAlertSchema = z48.object({
  id: z48.number().int(),
  metalType: PriceAlertMetalSchema,
  direction: PriceAlertDirectionSchema,
  priceEur: z48.number(),
  createdAt: z48.string(),
  lastNotifiedAt: z48.string().nullable()
});
var PriceAlertListSchema = z48.array(PriceAlertSchema);

// src/view-as.ts
var VIEW_AS_HEADER = "x-view-as";
var VIEW_AS_OPTIONS = [
  { value: "MANAGER", label: "Manager", role: "MANAGER", region: "IE" },
  { value: "SALES", label: "Sales", role: "SALES", region: "IE" },
  { value: "ACCOUNTING", label: "Accounting", role: "ACCOUNTING", region: "IE" },
  { value: "AUDITOR", label: "Auditor", role: "AUDITOR", region: "IE" },
  { value: "SALES:UK", label: "UK branch staff", role: "SALES", region: "UK" }
];
function parseViewAs(raw) {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return null;
  return VIEW_AS_OPTIONS.find((o) => o.value === value) ?? null;
}

// src/notebook.schema.ts
import { z as z49 } from "zod";
var NOTEBOOK_TEXT_MAX = 2e4;
var NOTEBOOK_TASKS_MAX = 200;
var NOTEBOOK_PAGE_MAX = 100;
var NOTEBOOK_RETENTION_MONTHS = 12;
var NOTEBOOK_FOLLOW_UP_DAYS = 2;
var id = z49.number().int().positive().max(2147483647);
var at = z49.string().max(40).datetime({ offset: true });
var NotebookNoteTypeEnum = z49.enum(["quote", "buyback", "collect", "task", "call", "note"]);
var NotebookStatusEnum = z49.enum([
  "missing",
  "ready",
  "sent",
  "won",
  "lost",
  "check_safe",
  "confirmed",
  "booked",
  "collected",
  "open",
  "done"
]);
var QUOTE_STATUSES = ["missing", "ready", "sent", "won", "lost"];
var TODO_STATUSES = ["open", "done"];
var NOTEBOOK_STATUSES = {
  quote: QUOTE_STATUSES,
  buyback: QUOTE_STATUSES,
  collect: ["check_safe", "confirmed", "booked", "collected"],
  task: TODO_STATUSES,
  call: TODO_STATUSES,
  note: TODO_STATUSES
};
var NotebookCorrectionsSchema = z49.record(z49.string().max(64), z49.string().max(500).nullable()).refine((r) => Object.keys(r).length <= 200, "Too many corrections");
var NotebookContactInputSchema = z49.object({
  name: z49.string().trim().max(200).nullable().optional(),
  email: z49.string().trim().max(254).nullable().optional(),
  phone: z49.string().trim().max(40).nullable().optional(),
  /** Only set when the person confirmed the link. */
  customerId: id.nullable().optional()
});
var NotebookTaskInputSchema = z49.object({
  /** Given for a to-do the note already has; left out for a new one. */
  id: id.optional(),
  text: z49.string().max(500),
  dueAt: at.nullable().optional(),
  done: z49.boolean().optional()
});
var noteFields = {
  type: NotebookNoteTypeEnum,
  status: NotebookStatusEnum,
  /** Exactly as typed. */
  text: z49.string().max(NOTEBOOK_TEXT_MAX),
  corrections: NotebookCorrectionsSchema.nullable(),
  /** Links one of the person's own contacts (found by phone or email). */
  contactId: id,
  /** null takes the contact off the note. */
  contact: NotebookContactInputSchema.nullable(),
  /** The full list: a to-do of the note that is not in it is deleted. Left out, the to-dos are not touched. */
  tasks: z49.array(NotebookTaskInputSchema).max(NOTEBOOK_TASKS_MAX)
};
var NotebookNoteCreateSchema = z49.object(noteFields).partial();
var NotebookNoteUpdateSchema = z49.object(noteFields).partial();
var NotebookTaskUpdateSchema = z49.object({
  text: z49.string().max(500).optional(),
  dueAt: at.nullable().optional(),
  done: z49.boolean().optional()
});
var NotebookSearchRequestSchema = z49.object({
  q: z49.string().trim().max(200).optional(),
  type: NotebookNoteTypeEnum.optional(),
  status: NotebookStatusEnum.optional(),
  contactId: id.optional(),
  customerId: id.optional(),
  limit: z49.number().int().min(1).max(NOTEBOOK_PAGE_MAX).default(50),
  offset: z49.number().int().min(0).default(0)
});
var spot = z49.number().positive().max(1e6);
var quoteItem = TradeCartItemRequestSchema.extend({
  quantity: z49.coerce.number().int().min(1).max(1e4).default(1),
  percent: z49.coerce.number().min(0).max(1e3)
});
var NotebookQuoteCartSchema = z49.object({
  metalType: MetalTypeEnum,
  customSpot: spot.optional(),
  items: z49.array(quoteItem).min(1).max(TRADE_CART_MAX_ITEMS)
});
var NotebookQuoteCreateSchema = z49.object({
  side: TradeTransactionTypeEnum,
  carts: z49.array(NotebookQuoteCartSchema).min(1).max(4).refine((c) => new Set(c.map((x) => x.metalType)).size === c.length, "One cart per metal"),
  /** True when the price is being copied or sent now. */
  sent: z49.boolean().optional()
});
var spotShape = { GOLD: spot, SILVER: spot, PLATINUM: spot, PALLADIUM: spot };
var NotebookRepriceRequestSchema = z49.object({
  spots: z49.object(spotShape).partial().optional()
});
var NotebookContactLookupSchema = z49.object({ phone: z49.string().trim().max(40).optional(), email: z49.string().trim().max(254).optional() }).refine((v) => !!v.phone || !!v.email, "A phone number or an email is needed");
var NotebookCustomerLookupSchema = z49.object({ q: z49.string().trim().min(2).max(80) });

// src/notebook-parse.ts
var IBAN_RE = /\b[A-Z]{2}\d{2}(?:[ -]?[A-Z0-9]{4}){2,7}(?:[ -]?[A-Z0-9]{1,3})?\b/gi;
var CARD_RE = /(?<![\d+])[2-6](?:[ -]?\d){12,18}(?!\d)/g;
var ID_RE = /\b\d{7}[A-W][A-IW]?\b|\b(?:pps|passport|driving licen[cs]e|licen[cs]e (?:no|number)|id (?:no|number))\b[\s:#.]*(?:(?:no|number)\b[\s:#.]*)?(?=[a-z]*\d)[a-z0-9]{6,}/gi;
function ibanValid(value) {
  const s = value.replace(/[ -]/g, "").toUpperCase();
  if (s.length < 15 || s.length > 34) return false;
  let rem = 0;
  for (const ch of s.slice(4) + s.slice(0, 4)) {
    const n = parseInt(ch, 36);
    rem = (n > 9 ? rem * 100 + n : rem * 10 + n) % 97;
  }
  return rem === 1;
}
function luhnValid(value) {
  const digits = value.replace(/\D/g, "");
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) d = d * 2 > 9 ? d * 2 - 9 : d * 2;
    sum += d;
  }
  return sum % 10 === 0;
}
function takePrivate(segment, lineIndex, warnings) {
  let found = false;
  const take = (rest2, re, kind, valid) => rest2.replace(re, (v) => {
    if (!valid(v)) return v;
    found = true;
    warnings.push({ kind, lineIndex });
    return " ";
  });
  let rest = take(segment, IBAN_RE, "IBAN", ibanValid);
  rest = take(rest, CARD_RE, "CARD_NUMBER", luhnValid);
  rest = take(rest, ID_RE, "ID_NUMBER", () => true);
  return { rest, found };
}
var EMAIL_RE2 = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/i;
var PHONE_START_RE = /(?<![\w.,/€$£+])(?:\+(?=\d)|\(?0|353(?=[ .-]?\d)|18[0-9]0(?=[ .-]?\d))|(?<=\b(?:phone|ph|tel|mobile|mob|number)(?:\s+(?:no|number|is))?\b[\s:.\-]*)\(?\d/gi;
var PHONE_GROUP_RE = /^(?:\+?\(?\+?\d+\)?)/;
var LABEL_RE = /^(?:e-?mail|mail|phone|ph|tel|mobile|mob|number|no|name|his|her|their|is)$/i;
function phoneAt(text4, from) {
  let end = from;
  let digits = 0;
  let previous = 0;
  for (; ; ) {
    const gap = end === from ? "" : /^[ .-]*/.exec(text4.slice(end))[0];
    const group2 = PHONE_GROUP_RE.exec(text4.slice(end + gap.length))?.[0];
    if (!group2) break;
    const after = text4.slice(end + gap.length + group2.length);
    const length = group2.replace(/\D/g, "").length;
    if (/^(?:[a-z%€]|\s*x(?![a-z])|\s*(?:oz|g|kg)\b)/i.test(after)) break;
    if (digits >= 7 && /\s/.test(gap) && /^\.\d{1,2}(?!\d)/.test(after)) break;
    if (digits >= 9 && (length === 1 || length === 2 && previous >= 3)) break;
    if (digits + length > 15) break;
    digits += length;
    previous = length;
    end += gap.length + group2.length;
  }
  return digits >= 7 ? text4.slice(from, end).trim() : null;
}
function findPhone(text4) {
  for (const start of text4.matchAll(PHONE_START_RE)) {
    const phone = phoneAt(text4, start.index);
    if (phone && (!phone.startsWith("353") || phone.replace(/\D/g, "").length >= 11)) return phone;
  }
  return null;
}
var dropLabels = (s) => s.split(/\s+/).filter((w) => w && !LABEL_RE.test(w.replace(/[:.\-–]+$/, "")) && !/^[:.\-–]+$/.test(w)).join(" ");
var WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
var MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
var PRE = "(?:\\b(?:on|next|this)\\s+)?";
var RELATIVE_RE = new RegExp(`${PRE}\\b(today|tonight|tomorrow|tomorow|tmrw|tmw)\\b`, "i");
var WEEKDAY_RE = new RegExp(
  `${PRE}\\b(mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)\\b`,
  "i"
);
var NAMED_DATE_RE = new RegExp(`${PRE}\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTHS.join("|")})[a-z]*\\b`, "i");
var SLASH_DATE_RE = new RegExp(`${PRE}(?<![\\d/.])(\\d{1,2})/(\\d{1,2})(?:/(\\d{2}|\\d{4}))?(?![\\d/a-z])`, "i");
var CLOCK_RE = /(?:\b(?:at|@|by)\s+)?(?<![\d.:])([01]?\d|2[0-3]):([0-5]\d)(?:\s*(am|pm)\b)?/i;
var AMPM_RE = /(?:\b(?:at|@|by)\s+)?(?<![\d.:])(1[0-2]|0?\d)(?:[.:]([0-5]\d))?\s*(am|pm)\b/i;
var NOON_RE = /(?:\b(?:at|by)\s+)?\bnoon\b/i;
var AT_HOUR_RE = /\b(?:at|by)\s+([01]?\d|2[0-3])(?:[.:]([0-5]\d))?(?![\d.%:])/i;
var pad2 = (n) => String(n).padStart(2, "0");
var isoDay2 = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
var plusDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
function dayOfYear(now, day, month, year) {
  let d = new Date(year ?? now.getFullYear(), month, day);
  if (d.getMonth() !== month || d.getDate() !== day) return null;
  if (year === void 0 && d < plusDays(now, 0)) d = new Date(now.getFullYear() + 1, month, day);
  return d;
}
function clock(hour, minute, ampm) {
  let h = hour;
  if (ampm) h = hour % 12 + (ampm.toLowerCase() === "pm" ? 12 : 0);
  else if (hour >= 1 && hour <= 7) h = hour + 12;
  return `${pad2(h)}:${pad2(minute)}`;
}
function takeDate(text4, now) {
  let date = null;
  let rest = text4;
  const cut = (m2, value) => {
    if (!value || date) return;
    date = value;
    rest = rest.slice(0, m2.index) + " " + rest.slice(m2.index + m2[0].length);
  };
  let m = RELATIVE_RE.exec(rest);
  if (m) cut(m, plusDays(now, /^to(day|night)$/i.test(m[1]) ? 0 : 1));
  if (!date && (m = NAMED_DATE_RE.exec(rest))) cut(m, dayOfYear(now, Number(m[1]), MONTHS.indexOf(m[2].toLowerCase())));
  if (!date && (m = SLASH_DATE_RE.exec(rest))) {
    const year = m[3] ? Number(m[3].length === 2 ? `20${m[3]}` : m[3]) : void 0;
    const fraction = year === void 0 && m[1] === "1" && ["2", "4", "10", "20"].includes(m[2]);
    if (!fraction) cut(m, dayOfYear(now, Number(m[1]), Number(m[2]) - 1, year));
  }
  if (!date && (m = WEEKDAY_RE.exec(rest))) {
    const target = WEEKDAYS.indexOf(m[1].slice(0, 3).toLowerCase());
    cut(m, plusDays(now, (target - now.getDay() + 7) % 7 || 7));
  }
  return { rest, date };
}
function takeWhen(segment, now, bareAt) {
  const { rest: afterDate, date } = takeDate(segment, now);
  let rest = afterDate;
  let time2 = null;
  const tries = [
    [CLOCK_RE, (m) => clock(Number(m[1]), Number(m[2]), m[3])],
    [AMPM_RE, (m) => clock(Number(m[1]), Number(m[2] ?? 0), m[3])],
    [NOON_RE, () => "12:00"],
    ...bareAt || date ? [[AT_HOUR_RE, (m) => clock(Number(m[1]), Number(m[2] ?? 0))]] : []
  ];
  for (const [re, read] of tries) {
    const m = re.exec(rest);
    if (!m) continue;
    time2 = read(m);
    rest = rest.slice(0, m.index) + " " + rest.slice(m.index + m[0].length);
    break;
  }
  const due = date || time2 ? { date: isoDay2(date ?? now), time: time2 } : null;
  return { rest: rest.replace(/\s+/g, " ").trim(), due };
}
var VARIANT_SKU_RE = /-(PAMP-DIWALI|PAMP|COMBIBAR)-BAR$/;
var UNIT = "(?:oz|ounces?|g|grams?|kg|kilos?|tolas?)\\b";
var NUMBER_WORDS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
var LEADING_QTY_RE = /^(\d{1,4})\s*[x×](?![a-z])\s*/i;
var PLAIN_QTY_RE = new RegExp(`^(\\d{1,4}|${NUMBER_WORDS.join("|")})\\s+(?!${UNIT})`, "i");
var TRAILING_QTY_RE = /(?<=\s)[x×]\s?(\d{1,4})(?=\s|$)/i;
var PREMIUM_RE = /(?:\s+(?:at|@|premium|prem|disc(?:ount)?)\s*|\s+)[+-]?(\d{1,2}(?:\.\d{1,2})?)\s*%?(?:\s*(?:premium|prem|disc(?:ount)?))?$/i;
var PREMIUM_ONLY_RE = /^(?:(?:at|@|premium|prem|disc(?:ount)?)\s*)?[+-]?(\d{1,2}(?:\.\d{1,2})?)\s*%?(?:\s*(?:premium|prem|disc(?:ount)?))?$/i;
var LEAD_IN_RE = /^(?:(?:i|we|he|she|they|also|maybe|possibly|probably|just|about|another|wants?(?:\s+to\s+(?:buy|sell|collect))?|wanting|looking\s+(?:for|to\s+(?:buy|sell|collect))|interested\s+in|selling|buying|sold|bought|sell|buy|ha(?:ve|s)|got|needs?|ordered)\s+)+/i;
var FORM_WORD_RE = /\b(bars?|coins?|combibar|sov(?:ereign)?s?)\b/i;
var WEIGHT_RE3 = new RegExp(`\\d\\s*-?\\s*${UNIT}`, "i");
var DESIGN_RE = /\b(sovs?|sovereigns?|brits?|britannias?|krugs?|krugers?|krugerrands?|maples?|phils?|philharmonics?|kangaroos?|nuggets?|eagles?)\b/i;
var stripped = /* @__PURE__ */ new WeakMap();
function withoutVariants(cat) {
  let hit = stripped.get(cat);
  if (!hit) {
    hit = { ...cat, pricing: cat.pricing.filter((p) => !VARIANT_SKU_RE.test(p.sku.toUpperCase())) };
    stripped.set(cat, hit);
  }
  return hit;
}
function variantOf(productId2, words2, cat) {
  const variant = /\bcombi ?bars?\b/i.test(words2) ? "COMBIBAR" : /\bpamp\b/i.test(words2) ? /\bdiwali\b/i.test(words2) ? "PAMP-DIWALI" : "PAMP" : null;
  if (!variant) return null;
  const base = cat.pricing.find((p) => p.id === productId2)?.sku.toUpperCase();
  if (!base?.endsWith("-BAR")) return null;
  const sku = base.replace(/-BAR$/, `-${variant}-BAR`);
  return cat.pricing.find((p) => p.sku.toUpperCase() === sku) ?? null;
}
function readProduct2(segment, catalogue) {
  const condition = /\s+(?:if|when)\s+.*$/i.exec(segment);
  let words2 = (condition ? segment.slice(0, condition.index) : segment).replace(LEAD_IN_RE, "").trim();
  let quantity = null;
  let timesSign = false;
  const leading = LEADING_QTY_RE.exec(words2) ?? PLAIN_QTY_RE.exec(words2);
  if (leading) {
    const n = leading[1].toLowerCase();
    quantity = NUMBER_WORDS.indexOf(n) + 1 || Number(n);
    timesSign = LEADING_QTY_RE.test(words2);
    words2 = words2.slice(leading[0].length);
  } else {
    const trailing = TRAILING_QTY_RE.exec(words2);
    if (trailing) {
      quantity = Number(trailing[1]);
      timesSign = true;
      words2 = (words2.slice(0, trailing.index) + words2.slice(trailing.index + trailing[0].length)).replace(/\s+/g, " ").trim();
    }
  }
  if (quantity === null) {
    const kilos = new RegExp(`^(\\d{1,4}|${NUMBER_WORDS.join("|")})\\s+(?=kilo\\s*bars?\\b)`, "i").exec(words2);
    if (kilos) {
      quantity = NUMBER_WORDS.indexOf(kilos[1].toLowerCase()) + 1 || Number(kilos[1]);
      words2 = words2.slice(kilos[0].length);
    }
  }
  words2 = words2.replace(/\bhalf\s+(?:a\s+)?kilo\b/gi, "500g").replace(/(?<!\d\s*)\b(?:a\s+)?kilo(?:gram)?(?=\s|$)/gi, "1kg");
  let percent = null;
  const premium = PREMIUM_RE.exec(words2);
  if (premium) {
    percent = Number(premium[1]);
    words2 = words2.slice(0, premium.index).trim();
  }
  if (!words2 || quantity === 0) return null;
  const hasWeight = WEIGHT_RE3.test(words2);
  const hasDesign = DESIGN_RE.test(words2);
  const hasForm = FORM_WORD_RE.test(words2);
  if (!hasWeight && !hasDesign && !hasForm && !timesSign) return null;
  const textMetal = /\bsilver\b/i.test(words2) ? "SILVER" : /\bplatinum\b/i.test(words2) ? "PLATINUM" : /\bpalladium\b/i.test(words2) ? "PALLADIUM" : /\bgold\b/i.test(words2) ? "GOLD" : null;
  const match = matchProductName({ text: words2, metal: textMetal ?? "GOLD" }, withoutVariants(catalogue));
  const matched = (match.outcome === "PRICING" || match.outcome === "SPECIFIC") && match.productId !== void 0;
  const extraWords = words2.split(/\s+/).filter((w) => !WEIGHT_RE3.test(w) && !DESIGN_RE.test(w) && !FORM_WORD_RE.test(w)).length;
  if (quantity === null && extraWords > (hasWeight ? 3 : 1)) return null;
  if (!matched && quantity === null && !hasWeight) return null;
  const variant = matched ? variantOf(match.productId, words2, catalogue) : null;
  const productId2 = variant?.id ?? (matched ? match.productId : null);
  const specific = !variant && matched && match.salesProductId !== void 0 ? catalogue.specific?.find((s) => s.id === match.salesProductId) : void 0;
  return {
    words: words2,
    extra: condition ? condition[0].trim() : "",
    quantity: quantity ?? 1,
    quantityGiven: quantity !== null,
    productId: productId2,
    ...specific ? { salesProductId: specific.id } : {},
    label: specific?.name ?? catalogue.pricing.find((p) => p.id === productId2)?.name ?? words2,
    metal: match.metal ?? textMetal ?? "GOLD",
    metalGiven: textMetal !== null,
    percent,
    confidence: matched ? match.confidence : "UNCLEAR",
    ...matched && match.question && !variant ? { question: match.question } : {}
  };
}
function readProducts(segment, catalogue) {
  const parts = segment.split(/\s+(?:and|\+|&|plus)\s+/i);
  if (parts.length > 1) {
    const each = parts.map((p) => readProduct2(p, catalogue));
    if (each.every((p) => p !== null)) return each;
  }
  const one = readProduct2(segment, catalogue);
  return one ? [one] : [];
}
var TYPE_RE = /^\s*(quote|buy\s?back|collect(?:ion)?|tasks?|call(?!\s*back))\b\s*[:\-–]?\s*/i;
var TODO_RE = /^(?:to\s?do\b|remember|remind|ring|call|phone|check|send|e-?mail|book|order|confirm|follow[\s-]?up|chase|ask|meet|post|prepare|print|pay)\b|\b(?:call\s?back|ring\s?back|callback|appointment|appt|holdings recap)\b/i;
var PAYMENT_RE = /(?:\b(?:paying|pays|pay|will pay|by|in|with)\s+)*\b(cash|(?:debit |credit )?card)\b(?:\s+payment)?/i;
var NAME_RE = /^\p{L}[\p{L}'’.\-]*(?: \p{L}[\p{L}'’.\-]*){0,3}$/u;
var NOT_NAME_RE = /\b(?:new|existing|regular|customer|client|gold|silver|platinum|palladium|urgent|asap|yes|no|ok|vat|delivery|collection|interested|price|premium|safe|in|for|the|a|to|of|and|is|not|with|on|at|from|wants?|looking|call|back|quote|buyback|today|tomorrow|sold|bought|sell|selling|buy|buying|maybe|possibly|probably|also|have|got|need|needs|ordered|another|i|we|kilos?|bars?|coins?|asked|asks|about|said|says|very|will|would|he|she|they|her|his|has|had|was|been|came|some|more|just|note)\b/i;
var NAME_SEGMENTS = 4;
var NAME_THEN_PRODUCT_RE = /^(\D+?)\s+(\d{1,4}(?:\s*[x×](?![a-z])|\s).*)$/i;
function asName(words2) {
  const name = words2.replace(/^(?:(?:for|name\s+is|name\s*:?)\s+|(?:mr|mrs|ms)\.?\s+)/i, "").trim();
  if (!NAME_RE.test(name) || NOT_NAME_RE.test(name)) return null;
  const parts = name.split(" ").length;
  return /^\p{Lu}/u.test(name) || parts >= 2 && parts <= 3 ? name : null;
}
var typeOfWord = (word) => {
  const w = word.toLowerCase();
  if (w.startsWith("buy")) return "buyback";
  if (w.startsWith("collect")) return "collect";
  if (w.startsWith("task")) return "task";
  return w;
};
var splitSegments = (line) => line.split(/(?<!\d),|,(?!\d{3}(?!\d))/);
var keyFactory = () => {
  const seen = /* @__PURE__ */ new Map();
  return (prefix, words2) => {
    const base = `${prefix}:${words2.toLowerCase().replace(/\s+/g, " ").trim()}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return `${base}#${n}`;
  };
};
function readTaskLines(lines, now, note) {
  const key = keyFactory();
  let first = true;
  lines.forEach((line, lineIndex) => {
    let segment = line.trim();
    if (first && segment) {
      first = false;
      segment = segment.replace(/^tasks?\b\s*[:\-–]?\s*/i, "");
    }
    const { found } = takePrivate(segment, lineIndex, note.warnings);
    segment = segment.replace(/^(?:[-*•]|\[\s?\]|\d+[.)])\s+/, "").trim();
    if (!segment) return;
    if (found) {
      note.todos.push({ key: key("t", segment), lineIndex, text: segment, due: null });
      return;
    }
    const { rest, due } = takeWhen(segment, now, true);
    const text4 = rest || segment;
    note.todos.push({ key: key("t", text4), lineIndex, text: text4, due });
  });
}
function readLines(lines, options, note) {
  const key = keyFactory();
  const { now, catalogue } = options;
  let position = 0;
  let lastProduct = null;
  let openTodo = null;
  lines.forEach((line, lineIndex) => {
    for (const piece of splitSegments(line)) {
      let segment = piece.trim();
      if (position === 0) {
        const after = segment.replace(TYPE_RE, "");
        if (/^call\b/i.test(segment) && takeWhen(after, now, true).due) {
          note.name = asName(takeWhen(after, now, true).rest);
        } else segment = after;
      }
      if (!segment) {
        if (piece.trim()) position++;
        continue;
      }
      position++;
      const addText = (text4) => note.texts.push({ key: key("x", text4), lineIndex, text: text4 });
      const addTodo = (text4, due) => {
        const todo = { key: key("t", text4), lineIndex, text: text4, due };
        note.todos.push(todo);
        openTodo = due ? null : todo;
      };
      const priv = takePrivate(segment, lineIndex, note.warnings);
      if (priv.found) {
        addText(segment);
        continue;
      }
      let rest = segment;
      let detail = false;
      const email = EMAIL_RE2.exec(rest);
      if (email && !note.email) {
        note.email = email[0].replace(/\.$/, "");
        rest = rest.replace(email[0], " ");
        detail = true;
      }
      const phone = note.phone ? null : findPhone(rest);
      if (phone) {
        note.phone = phone;
        rest = rest.replace(phone, " ");
        detail = true;
      }
      if (detail) rest = dropLabels(rest);
      rest = rest.replace(/\s+/g, " ").trim();
      if (!rest) continue;
      const premiumOnly = PREMIUM_ONLY_RE.exec(rest);
      if (premiumOnly && lastProduct && lastProduct.percent === null && lineIndex - lastProduct.lineIndex <= 1) {
        lastProduct.percent = Number(premiumOnly[1]);
        continue;
      }
      const pay = PAYMENT_RE.exec(rest);
      if (pay) {
        note.payment = pay[1].toLowerCase() === "cash" ? "CASH" : "CARD";
        const without = (rest.slice(0, pay.index) + rest.slice(pay.index + pay[0].length)).replace(/\s+/g, " ").trim();
        if (!without) continue;
        rest = without;
      }
      const joined = position <= NAME_SEGMENTS && !note.name ? NAME_THEN_PRODUCT_RE.exec(rest) : null;
      const leadingName = joined && /^\p{Lu}\S*(?:\s+\p{Lu}\S*)+$/u.test(joined[1]) ? asName(joined[1]) : null;
      if (leadingName && !TODO_RE.test(rest) && readProducts(joined[2], catalogue).length > 0) {
        note.name = leadingName;
        rest = joined[2];
      }
      const when = takeWhen(rest, now, false);
      const isTodo = TODO_RE.test(rest);
      const products = isTodo ? [] : readProducts(when.rest, catalogue);
      if (products.length > 0) {
        for (const { words: words2, extra, ...p } of products) {
          lastProduct = { key: key("p", normaliseProductText(words2)), lineIndex, raw: segment, ...p };
          note.products.push(lastProduct);
          if (extra) addText(extra);
        }
        if (when.due) addTodo(segment, when.due);
        continue;
      }
      const timed = takeWhen(rest, now, true);
      if (timed.due) {
        const pending = openTodo;
        if (!timed.rest && pending) {
          pending.due = timed.due;
          openTodo = null;
        } else addTodo(timed.rest || segment, timed.due);
        continue;
      }
      if (isTodo) {
        addTodo(rest.replace(/^to\s?do\b\s*[:\-–]?\s*/i, ""), null);
        continue;
      }
      const name = position <= NAME_SEGMENTS && !note.name ? asName(rest) : null;
      if (name) {
        note.name = name;
        continue;
      }
      addText(rest);
    }
  });
}
function missingFields(note) {
  if (note.type === null || note.type === "task") return [];
  const need = note.type === "quote" || note.type === "buyback" ? ["name", "email", "phone", "product"] : ["name", "phone"];
  return need.filter((f) => f === "product" ? note.products.length === 0 : !note[f]);
}
function parseNote(text4, options) {
  const corrections = options.corrections ?? {};
  const lines = String(text4 ?? "").split(/\r?\n/);
  const firstLine = lines.find((l) => l.trim()) ?? "";
  const written = TYPE_RE.exec(firstLine);
  const type = corrections.type !== void 0 ? corrections.type : written ? typeOfWord(written[1]) : null;
  const note = {
    type,
    suggestedType: null,
    name: null,
    email: null,
    phone: null,
    payment: null,
    products: [],
    todos: [],
    texts: [],
    warnings: [],
    missing: []
  };
  if (type === "task") readTaskLines(lines, options.now, note);
  else readLines(lines, options, note);
  if (type === null) {
    note.suggestedType = note.products.length > 0 ? "quote" : note.todos.length > 0 && !note.phone && !note.email ? "task" : null;
  }
  if (corrections.name !== void 0) note.name = corrections.name;
  if (corrections.email !== void 0) note.email = corrections.email;
  if (corrections.phone !== void 0) note.phone = corrections.phone;
  if (corrections.payment !== void 0) note.payment = corrections.payment;
  note.products = note.products.flatMap((p) => {
    const c = corrections.products?.[p.key];
    if (!c) return [p];
    const { removed, ...changes } = c;
    if (removed) return [];
    const fixed = { ...p, ...changes };
    if (changes.productId !== void 0) {
      fixed.confidence = "CERTAIN";
      delete fixed.question;
      if (changes.salesProductId === void 0) delete fixed.salesProductId;
    }
    if (changes.quantity !== void 0) fixed.quantityGiven = true;
    if (changes.metal !== void 0) fixed.metalGiven = true;
    return [fixed];
  });
  note.todos = note.todos.flatMap((t) => {
    const c = corrections.todos?.[t.key];
    if (!c) return [t];
    const { removed, ...changes } = c;
    return removed ? [] : [{ ...t, ...changes }];
  });
  note.missing = missingFields(note);
  return note;
}

// src/notebook-links.schema.ts
import { z as z50 } from "zod";
var id2 = z50.number().int().positive().max(2147483647);
var NotebookStockRequestSchema = z50.object({ productIds: z50.array(id2).min(1).max(100) });
var NotebookHandOverSchema = z50.object({ toUserId: z50.string().min(1).max(64) });
var TARGET_RE = /\b(?:if|when|once)\s+(?:the\s+)?(?:(it|gold|silver|platinum|palladium)\s+)?(?:(?:spot|price)\s+)?(?:(drops?|falls?|dips?|rises?|climbs?|goes|gets|is)\s+)?(?:(below|under|above|over|to)\s+)?(?:(?:€|eur)\s*)?(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)(k(?![a-z\d]))?(?!\d|k|%|[.,]\d)/i;
function readTargetPrice(text4) {
  const match = TARGET_RE.exec(text4);
  if (!match) return null;
  const [, metal, verb, preposition, figure, thousands] = match;
  const word = (preposition && preposition.toLowerCase() !== "to" ? preposition : verb)?.toLowerCase() ?? "";
  const direction = /^(below|under|drop|fall|dip)/.test(word) ? "below" : /^(above|over|rise|climb)/.test(word) ? "above" : null;
  const price = Math.round(Number(figure.replace(/,/g, "")) * (thousands ? 1e3 : 1) * 100) / 100;
  let named = metal?.toLowerCase();
  if (named === "it") {
    const others = new Set(text4.toLowerCase().match(/\b(?:gold|silver|platinum|palladium)\b/g));
    const moves = /^(drop|fall|dip|rise|climb)/i.test(verb ?? "");
    named = others.size === 1 ? [...others][0] : others.size === 0 && moves && price < 100 ? "silver" : void 0;
  }
  const metalType = named?.toUpperCase() ?? "GOLD";
  if (!direction || !(price > 0) || metalType === "GOLD" && price < 100) return null;
  return { metalType, direction, price };
}

// src/orders-export.ts
function paidQuotes(rows) {
  const DAY = 864e5;
  const word = (s) => s.trim().toLowerCase();
  const sameCustomer = (q, p) => q.customerId !== null && q.customerId === p.customerId || (q.customerId === null || p.customerId === null) && !!word(q.client) && word(q.client) === word(p.client);
  const sameProduct = (q, p) => q.productId !== null && p.productId !== null ? q.productId === p.productId : word(q.productText) === word(p.productText);
  const found = /* @__PURE__ */ new Map();
  for (const q of rows) if (q.quoteOnly && q.collected) found.set(q.id, null);
  const dated = rows.filter((r) => r.date !== null).sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
  const quotes = dated.filter((r) => r.quoteOnly);
  for (const p of dated) {
    if (p.quoteOnly || !p.receipt || p.receipt <= 0) continue;
    const from = new Date(Date.parse(p.date) - QUOTE_LINK_DAYS * DAY).toISOString().slice(0, 10);
    const q = quotes.filter((x) => !found.has(x.id) && x.date >= from && x.date <= p.date && sameCustomer(x, p) && sameProduct(x, p)).pop();
    if (q) found.set(q.id, { reference: p.reference, date: p.date });
  }
  return found;
}
var paidQuoteAction = (paid) => ({
  code: "CHECK_QUOTE",
  label: paid ? `Check: paid on ${paid.reference} (${paid.date}), this row still says Quote Only` : "Check: marked collected, but this row still says Quote Only",
  who: null,
  step: null
});
function ordersCsv(rows) {
  return toCsv(
    ["Date", "Reference", "Customer", "Branch", "Metal", "Quantity", "Product", "Amount (EUR)", "CPTY", "Supplier invoice", "Stage", "Next action", "Open sheet tasks"],
    rows.map((r) => [
      r.date ?? "",
      r.reference,
      r.client,
      r.branchCode ?? "",
      r.metal,
      r.qty ?? "",
      r.product,
      r.amount ?? "",
      r.cpty ?? "",
      r.supplierInvoice ?? "",
      ORDER_LIFECYCLE_LABELS[r.lifecycle],
      r.nextAction.label,
      r.openTasks
    ])
  );
}

// src/rules/catalogue.ts
var RULE_BRANCHES = [
  { id: "all", name: "All branches" },
  { id: "dublin", name: "Dublin" },
  { id: "cork", name: "Cork" },
  { id: "barcelona", name: "Barcelona" }
];
var RULE_METALS = [
  { value: "gold", label: "Gold" },
  { value: "silver", label: "Silver" },
  { value: "platinum", label: "Platinum" },
  { value: "palladium", label: "Palladium" }
];
var RULE_CATEGORIES = [
  { value: "bar", label: "Bar" },
  { value: "coin", label: "Coin" }
];
var RULE_INTENTS = [
  { value: "buy", label: "Buy" },
  { value: "sell", label: "Sell" }
];
var REQUEST_RULE_FIELDS = {
  intent: { kind: "enum", options: RULE_INTENTS, config: { label: "Customer wants to" } },
  metal: { kind: "enum", options: RULE_METALS, config: { label: "Metal" } },
  category: { kind: "enum", options: RULE_CATEGORIES, config: { label: "Category" } },
  product: { kind: "enum", options: null, config: { label: "Asks for" } },
  quantity: { kind: "number", config: { label: "Quantity", min: 1, integer: true } },
  budget: { kind: "number", config: { label: "Budget", prefix: "\u20AC", min: 0, step: 500 } },
  stockConfirmed: { kind: "boolean", config: { label: "Stock confirmed" } }
};
var PRODUCT_RULE_FIELDS = {
  product: { kind: "enum", options: null, config: { label: "Product" } },
  metal: { kind: "enum", options: RULE_METALS, config: { label: "Metal" } },
  category: { kind: "enum", options: RULE_CATEGORIES, config: { label: "Category" } },
  weight: { kind: "number", config: { label: "Weight", suffix: "g", min: 0 } },
  stockConfirmed: { kind: "boolean", config: { label: "Stock confirmed" } }
};

// src/rules/conditions.ts
import { z as z51 } from "zod";
var OPERATORS = {
  enum: ["eq", "neq", "in", "notIn", "isNull", "isNotNull"],
  number: ["eq", "neq", "lt", "lte", "gt", "gte", "between", "notBetween", "in", "notIn", "isNull", "isNotNull"],
  boolean: ["eq", "neq", "isNull", "isNotNull"]
};
function matchesCondition(condition, facts) {
  return test(condition, facts) === true;
}
function test(condition, facts) {
  if (condition.kind === "group") {
    if (condition.children.length === 0) return true;
    const results = condition.children.map((child) => test(child, facts));
    const settling = condition.combinator === "or";
    const result = results.includes(settling) ? settling : results.includes(null) ? null : !settling;
    return condition.not && result !== null ? !result : result;
  }
  const actual = facts[condition.field];
  const missing = actual === void 0 || actual === null;
  if (condition.operator === "isNull") return missing;
  if (missing) return condition.operator === "isNotNull" ? false : null;
  const value = condition.value;
  const list2 = Array.isArray(value) ? value : [];
  const above = (limit) => typeof limit === "number" && Number(actual) >= limit;
  const below = (limit) => typeof limit === "number" && Number(actual) <= limit;
  switch (condition.operator) {
    case "isNotNull":
      return true;
    case "eq":
      return actual === value;
    case "neq":
      return actual !== value;
    case "in":
      return list2.includes(actual);
    case "notIn":
      return !list2.includes(actual);
    case "gte":
      return above(value);
    case "gt":
      return above(value) && actual !== value;
    case "lte":
      return below(value);
    case "lt":
      return below(value) && actual !== value;
    case "between":
      return above(list2[0]) && below(list2[1]);
    case "notBetween":
      return !(above(list2[0]) && below(list2[1]));
  }
}
function ruleProblem(catalogue, field2, operator, value) {
  const def = Object.prototype.hasOwnProperty.call(catalogue, field2) ? catalogue[field2] : void 0;
  if (!def) return `Unknown field "${field2}"`;
  if (!OPERATORS[def.kind].includes(operator)) {
    return `"${operator}" cannot be used on "${field2}"`;
  }
  if (operator === "isNull" || operator === "isNotNull") return null;
  const fits = (item) => {
    if (def.kind === "number") return typeof item === "number" && Number.isFinite(item);
    if (def.kind === "boolean") return typeof item === "boolean";
    if (typeof item !== "string" || item.length === 0 || item.length > 128) return false;
    return !def.options || def.options.some((option) => option.value === item);
  };
  if (operator === "between" || operator === "notBetween") {
    const ok2 = Array.isArray(value) && value.length === 2 && value.every(fits) && value[0] <= value[1];
    return ok2 ? null : `"${field2}" needs a low and a high value`;
  }
  if (operator === "in" || operator === "notIn") {
    const ok2 = Array.isArray(value) && value.length > 0 && value.length <= 200 && value.every(fits);
    return ok2 ? null : `"${field2}" needs a list of values`;
  }
  return fits(value) ? null : `"${field2}" has no valid value`;
}
function conditionSchema(catalogue) {
  const schema = z51.lazy(
    () => z51.discriminatedUnion("kind", [
      z51.object({
        kind: z51.literal("rule"),
        field: z51.string().max(64),
        operator: z51.enum([...OPERATORS.number]),
        value: z51.unknown().optional()
      }).superRefine((rule, ctx) => {
        const problem = ruleProblem(catalogue, rule.field, rule.operator, rule.value);
        if (problem) ctx.addIssue({ code: "custom", message: problem });
      }),
      z51.object({
        kind: z51.literal("group"),
        combinator: z51.enum(["and", "or"]),
        not: z51.boolean().optional(),
        children: z51.array(schema).max(50)
      })
    ])
  );
  return schema;
}

// src/rules/rule-set.schema.ts
import { z as z52 } from "zod";
var id3 = z52.string().min(1).max(64);
var productId = z52.string().min(1).max(64);
var PremiumPercentSchema = z52.string().max(8).regex(/^\d{1,3}(\.\d{1,4})?$/).refine((value) => Number(value) <= 100, "A premium cannot be above 100%");
var period = {
  effectiveFrom: z52.iso.datetime({ offset: true }).optional(),
  effectiveUntil: z52.iso.datetime({ offset: true }).optional()
};
var OfferPremiumSchema = z52.discriminatedUnion("mode", [
  z52.object({ mode: z52.literal("normal") }),
  z52.object({ mode: z52.literal("match"), productId }),
  z52.object({ mode: z52.literal("fixed"), percent: PremiumPercentSchema })
]);
var RuleOfferSchema = z52.object({
  id: id3,
  kind: z52.enum(["offer", "swap", "mix", "push", "manager", "best-fit"]),
  productId: productId.optional(),
  otherProductId: productId.optional(),
  quantity: z52.number().int().min(1).max(1e4).default(1),
  premium: OfferPremiumSchema.default({ mode: "normal" }),
  /** The offer is only for stated budgets up to this many euros. */
  maxBudget: z52.number().min(0).max(1e8).multipleOf(0.01).optional()
});
var OfferRuleSchema = z52.object({
  id: id3,
  when: conditionSchema(REQUEST_RULE_FIELDS),
  offerId: id3,
  ...period
});
var LimitRuleSchema = z52.object({
  id: id3,
  when: conditionSchema(PRODUCT_RULE_FIELDS),
  minPremiumPercent: PremiumPercentSchema,
  ...period
});
var perBranch = (item) => z52.object({
  all: item.optional(),
  dublin: item.optional(),
  cork: item.optional(),
  barcelona: item.optional()
});
var RuleSetSchema = z52.object({
  offers: z52.array(RuleOfferSchema).max(200),
  offerRules: perBranch(z52.array(OfferRuleSchema).max(100)),
  /** The offer id used when no rule matches. A branch without one uses the All branches fallback. */
  fallbacks: perBranch(id3),
  limits: perBranch(z52.array(LimitRuleSchema).max(100))
});
var RuleVersionSchema = z52.object({
  version: z52.number().int().min(1),
  status: z52.enum(["draft", "published", "rolled-back"]),
  effectiveFrom: period.effectiveFrom,
  rules: RuleSetSchema
});

// src/rules/evaluate.ts
import { Decimal as Decimal2 } from "decimal.js";
var MAX_OFFERS = 2;
function time(value) {
  const ms = Date.parse(value);
  if (Number.isNaN(ms)) throw new Error(`Invalid rule date "${value}"`);
  return ms;
}
function inForce(period2, at2) {
  if (period2.effectiveFrom && at2.getTime() < time(period2.effectiveFrom)) return false;
  return !period2.effectiveUntil || at2.getTime() < time(period2.effectiveUntil);
}
function activeRuleVersion(versions, at2) {
  let active = null;
  for (const version of versions) {
    if (version.status !== "published" || !inForce({ effectiveFrom: version.effectiveFrom }, at2)) continue;
    if (!active || version.version > active.version) active = version;
  }
  return active;
}
function forBranch(lists, branch) {
  const own = branch === "all" ? [] : lists[branch] ?? [];
  return [...own, ...lists.all ?? []];
}
function withinBudget(offer, facts) {
  if (offer.maxBudget === void 0) return true;
  return facts.budget !== void 0 && facts.budget <= offer.maxBudget;
}
function evaluateOffers(rules, facts, context) {
  const offers = new Map(rules.offers.map((offer) => [offer.id, offer]));
  const found = [];
  for (const rule of forBranch(rules.offerRules, context.branch)) {
    if (found.length === MAX_OFFERS) break;
    const offer = offers.get(rule.offerId);
    if (!offer || found.some((match) => match.offer.id === offer.id)) continue;
    if (!inForce(rule, context.at) || !matchesCondition(rule.when, facts)) continue;
    if (withinBudget(offer, facts)) found.push({ offer, ruleId: rule.id });
  }
  if (found.length > 0) return found;
  const fallbackId = rules.fallbacks[context.branch] ?? rules.fallbacks.all;
  const fallback = fallbackId === void 0 ? void 0 : offers.get(fallbackId);
  return fallback && withinBudget(fallback, facts) ? [{ offer: fallback, ruleId: null }] : [];
}
function productRuleFacts(product, stockConfirmed) {
  return {
    product: product.sku,
    metal: product.metalType.toLowerCase(),
    category: (product.category ?? (/bar/i.test(product.name) ? "BAR" : "COIN")).toLowerCase(),
    weight: product.weight,
    stockConfirmed
  };
}
function strictestLimit(rules, facts, context) {
  let strictest = null;
  for (const rule of forBranch(rules.limits, context.branch)) {
    if (!inForce(rule, context.at) || !matchesCondition(rule.when, facts)) continue;
    if (!strictest || new Decimal2(rule.minPremiumPercent).gt(strictest.minPremiumPercent)) strictest = rule;
  }
  return strictest;
}
function quoteOffer(input) {
  const { rules, offer, product, matchProduct, context } = input;
  const normal = new Decimal2(product.spreadSell);
  let asked = normal;
  if (offer.premium.mode === "fixed") asked = new Decimal2(offer.premium.percent).div(100);
  else if (offer.premium.mode === "match" && matchProduct?.sku === offer.premium.productId) {
    asked = new Decimal2(matchProduct.spreadSell);
  }
  let premium = Decimal2.min(asked, normal);
  let heldBy = null;
  if (premium.lt(normal)) {
    const limit = strictestLimit(rules, productRuleFacts(product, input.stockConfirmed), context);
    const floor = limit && new Decimal2(limit.minPremiumPercent).div(100);
    if (limit && floor && premium.lt(floor)) {
      premium = Decimal2.min(floor, normal);
      heldBy = limit.id;
    }
  }
  const priced = calculateProductPrice({ ...product, spreadSell: premium.toNumber() }, input.spotPrices);
  const times = (unit) => new Decimal2(unit).times(input.quantity).toNumber();
  return {
    premium: premium.toNumber(),
    reduced: premium.lt(normal),
    heldBy,
    unitPrice: priced.priceSell,
    unitPriceExVat: priced.priceSellVatExcl,
    total: times(priced.priceSell),
    totalExVat: times(priced.priceSellVatExcl)
  };
}

// src/rules/api.schema.ts
import { z as z53 } from "zod";
function setProblems(rules) {
  const problems = [];
  const unique = (ids, what) => {
    const repeated = ids.find((id4, index) => ids.indexOf(id4) !== index);
    if (repeated !== void 0) problems.push(`${what} id "${repeated}" is used twice`);
  };
  const offers = new Set(rules.offers.map((offer) => offer.id));
  const offerRules = Object.values(rules.offerRules).flatMap((list2) => list2 ?? []);
  const limits = Object.values(rules.limits).flatMap((list2) => list2 ?? []);
  unique(rules.offers.map((offer) => offer.id), "Offer");
  unique(offerRules.map((rule) => rule.id), "Offer rule");
  unique(limits.map((rule) => rule.id), "Limit");
  for (const id4 of [...offerRules.map((rule) => rule.offerId), ...Object.values(rules.fallbacks)]) {
    if (id4 !== void 0 && !offers.has(id4)) problems.push(`There is no offer "${id4}"`);
  }
  for (const rule of [...offerRules, ...limits]) {
    const { effectiveFrom: from, effectiveUntil: until } = rule;
    if (from && until && Date.parse(until) <= Date.parse(from)) problems.push(`Rule "${rule.id}" ends before it starts`);
  }
  return problems;
}
var SaveRuleDraftSchema = z53.object({
  version: z53.number().int().min(1),
  revision: z53.number().int().min(0),
  rules: RuleSetSchema.superRefine((rules, ctx) => {
    for (const message of setProblems(rules)) ctx.addIssue({ code: "custom", message });
  })
});
var PublishRuleDraftSchema = z53.object({
  version: z53.number().int().min(1),
  revision: z53.number().int().min(1),
  effectiveFrom: z53.iso.datetime({ offset: true }).optional()
});
var RuleVersionSummarySchema = z53.object({
  version: z53.number().int().min(1),
  status: RuleVersionSchema.shape.status,
  revision: z53.number().int().min(1),
  effectiveFrom: z53.iso.datetime().optional(),
  updatedBy: z53.string(),
  updatedAt: z53.iso.datetime(),
  publishedBy: z53.string().optional(),
  publishedAt: z53.iso.datetime().optional(),
  rolledBackBy: z53.string().optional(),
  rolledBackAt: z53.iso.datetime().optional()
});
var RuleVersionDetailSchema = RuleVersionSummarySchema.extend({ rules: RuleSetSchema });
var RulesOverviewSchema = z53.object({
  /** The published version in force now. */
  active: RuleVersionDetailSchema.nullable(),
  draft: RuleVersionDetailSchema.nullable(),
  /** Every version, newest first. */
  versions: z53.array(RuleVersionSummarySchema)
});

// src/message-template.ts
var MESSAGE_PLACEHOLDERS = ["customerName", "items", "validity", "signature"];
var TOKEN = /\{\{\s*(\w+)\s*\}\}/g;
var isKnown = (key) => MESSAGE_PLACEHOLDERS.includes(key);
function renderMessageTemplate(template, values) {
  return template.replace(TOKEN, (whole, key) => isKnown(key) ? values[key] : whole);
}
function unknownPlaceholders(template) {
  return [...new Set([...template.matchAll(TOKEN)].map((m) => m[1]).filter((key) => !isKnown(key)))];
}

// src/message-template.schema.ts
import { z as z54 } from "zod";
var MessageFormatSchema = z54.enum(["whatsapp", "email"]);
var MessageTemplateInputSchema = z54.object({
  name: z54.string().trim().min(1, "Give the template a name.").max(80),
  format: MessageFormatSchema,
  body: z54.string().trim().min(1, "Write the message.").max(4e3)
});
var MessageTemplateSchema = MessageTemplateInputSchema.extend({
  id: z54.number().int(),
  updatedBy: z54.string(),
  updatedAt: z54.iso.datetime()
});
var MessageTemplateListSchema = z54.array(MessageTemplateSchema);

// src/order-request.schema.ts
import { z as z55 } from "zod";
var ORDER_REQUEST_MAX_LINES = 50;
var ORDER_REQUEST_MAX_QUANTITY = 99;
var ORDER_REQUEST_NOTES_MAX = 1e3;
var OrderRequestPaymentMethodEnum = z55.enum(["bank", "card", "cash"]);
var OrderRequestLineSchema = z55.object({
  productId: z55.number().int().positive().max(2147483647),
  quantity: z55.number().int().min(1).max(ORDER_REQUEST_MAX_QUANTITY)
});
var CreateOrderRequestSchema = z55.object({
  /** The shop's `MG-YYMMDD-XXXX` reference, the one the customer is shown. */
  reference: z55.string().regex(/^MG-\d{6}-[A-Z2-9]{4}$/),
  name: z55.string().trim().min(2).max(200),
  email: z55.string().trim().max(254).pipe(z55.email()),
  phone: z55.string().trim().regex(/^\+?[\d\s()-]{7,20}$/),
  branch: PublicBranchEnum,
  notes: z55.string().trim().max(ORDER_REQUEST_NOTES_MAX).default(""),
  paymentMethod: OrderRequestPaymentMethodEnum.default("bank"),
  /** Both boxes must be ticked. */
  paymentAck: z55.literal(true),
  terms: z55.literal(true),
  lines: z55.array(OrderRequestLineSchema).min(1).max(ORDER_REQUEST_MAX_LINES).refine((lines) => new Set(lines.map((l) => l.productId)).size === lines.length, "Each product may appear once")
});
var OrderRequestResponseSchema = z55.object({
  /** False while saving is switched off: nothing was kept. */
  stored: z55.boolean(),
  /** Null when nothing was stored. */
  reference: z55.string().nullable(),
  /** The goods total as the server priced it, without any payment fee. Null when nothing was stored. */
  indicativeTotal: z55.number().nullable()
});
var ORDER_REQUEST_STATUSES = ["new", "contacted", "completed", "cancelled"];
var OrderRequestStatusEnum = z55.enum(ORDER_REQUEST_STATUSES);
var ORDER_REQUEST_STATUS_LABELS = {
  new: "New",
  contacted: "Contacted",
  completed: "Completed",
  cancelled: "Cancelled"
};
var ORDER_REQUEST_STAFF_NOTE_MAX = 2e3;
var ORDER_REQUEST_LIST_LIMIT = 500;
var StaffOrderRequestSchema = z55.object({
  id: z55.number().int(),
  reference: z55.string(),
  name: z55.string(),
  email: z55.string(),
  phone: z55.string(),
  branch: z55.string(),
  /** The customer's own message. */
  notes: z55.string(),
  paymentMethod: z55.string(),
  lines: z55.array(
    z55.object({
      productId: z55.number().int(),
      name: z55.string(),
      quantity: z55.number(),
      unitPrice: z55.number(),
      lineTotal: z55.number()
    })
  ),
  indicativeTotal: z55.number(),
  spotAsOf: z55.string(),
  pricesStale: z55.boolean(),
  createdAt: z55.string(),
  status: OrderRequestStatusEnum,
  staffNote: z55.string(),
  updatedAt: z55.string().nullable(),
  updatedBy: z55.string().nullable()
});
var StaffOrderRequestListSchema = z55.object({
  /** False while the website does not save requests, so none can arrive. */
  savingEnabled: z55.boolean(),
  requests: z55.array(StaffOrderRequestSchema)
});
var UpdateOrderRequestSchema = z55.object({
  status: OrderRequestStatusEnum.optional(),
  staffNote: z55.string().trim().max(ORDER_REQUEST_STAFF_NOTE_MAX).optional()
}).refine((b) => b.status !== void 0 || b.staffNote !== void 0, "Nothing to change");

// src/collections.ts
import { z as z56 } from "zod";
var COLLECTION_CHECKS = ["CONTENTS", "BAGGED", "INVOICE"];
var COLLECTION_CHECK_LABELS = {
  CONTENTS: "Contents checked against the invoice",
  BAGGED: "Bag is in the customer safe",
  INVOICE: "Paid and invoiced in BC"
};
function collectionStage(order) {
  if (order.queues.includes("defer")) return null;
  switch (order.lifecycle) {
    case "ALLOCATED":
    case "MATCHED":
      return "READY";
    case "PAID":
    case "ORDERED":
    case "ARRIVED":
      return "COMING";
    default:
      return null;
  }
}
var CollectionCheckItemEnum = z56.enum(COLLECTION_CHECKS);
var CollectionCheckSchema = z56.object({
  tradeId: z56.number(),
  item: CollectionCheckItemEnum,
  by: z56.string(),
  at: z56.iso.datetime()
});
var CollectionCheckListSchema = z56.array(CollectionCheckSchema);
var SetCollectionCheckRequestSchema = z56.object({ item: CollectionCheckItemEnum, done: z56.boolean() });

// src/management-figures.schema.ts
import { z as z57 } from "zod";
var ManagementFiguresQuerySchema = z57.object({
  /** YYYY-MM; the current month (Dublin) when left out. */
  month: z57.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use the form YYYY-MM").optional()
});
var conversionRate = (f) => f.quotes > 0 ? f.converted / f.quotes : null;
var HEADERS = [
  "Month",
  "Group",
  "Name",
  "Paid trades",
  "Pieces",
  "Sales EUR",
  "Profit EUR",
  "Margin %",
  "Quotes",
  "Converted",
  "Still open",
  "Conversion %"
];
function managementFiguresCsv(data) {
  const cents = (n) => Math.round(n * 100) / 100;
  const pct2 = (n) => n === null ? "" : Math.round(n * 1e3) / 10;
  const row = (group2, f) => [
    data.month,
    group2,
    f.label,
    f.trades,
    f.pieces,
    cents(f.sales),
    cents(f.profit),
    pct2(f.margin),
    f.quotes,
    f.converted,
    f.open,
    pct2(conversionRate(f))
  ];
  return toCsv(HEADERS, [
    row("Total", data.total),
    ...data.byBranch.map((f) => row("Branch", f)),
    ...data.byProduct.map((f) => row("Product", f)),
    ...data.byPerson.map((f) => row("Person", f))
  ]);
}
export {
  ACTIVITY_ACTION_LABELS,
  ACTIVITY_AREAS,
  ACTIVITY_AREA_LABELS,
  ADMIN_ONLY_PAGES,
  AI_MESSAGE_MAX_LENGTH,
  AI_QUESTION_MAX_LENGTH,
  AI_STAFF_NOTES_MAX_LENGTH,
  AI_UNANSWERED_WEEKS,
  ALIAS_USAGE_SOURCES,
  ALIAS_VIEWS,
  ANALYTICS_PRESETS,
  ASSISTANT_DRAFT_MODES,
  AcceptInviteRequestSchema,
  ActivityBatchSchema,
  ActivityEventSchema,
  AddBarRequestSchema,
  AddCoinRequestSchema,
  AddEvidenceRequestSchema,
  AddLiveStockBarRequestSchema,
  AdjustLiveStockRequestSchema,
  AdminLogEntrySchema,
  AdminLogsQuerySchema,
  AdminLogsResponseSchema,
  AdminOverviewSchema,
  AdminUserListSchema,
  AdminUserSchema,
  AiAnswerStatusEnum,
  AiCitationSchema,
  AiFeedbackRequestSchema,
  AiModeEnum,
  AiSpotNoteSchema,
  AiStatusSchema,
  AiUnansweredItemSchema,
  AiUnansweredQuerySchema,
  AiUnansweredReportSchema,
  AiUnansweredStatusEnum,
  AiUnansweredWeekSchema,
  AiUsageSchema,
  AliasCountsSchema,
  AliasRowSchema,
  AliasSeenInSchema,
  AliasTargetSchema,
  AliasUsageExampleSchema,
  AliasUsageMetalSchema,
  AliasUsageResponseSchema,
  AliasUsageSourceSchema,
  AliasesQuerySchema,
  AliasesResponseSchema,
  AllocationSummarySchema,
  AnalyticsPresetSchema,
  AnalyticsQuerySchema,
  ApiCatalogueSchema,
  ApiEndpointParameterSchema,
  ApiEndpointSchema,
  ApiErrorResponseSchema,
  ApiSuccessResponseSchema,
  ApplyPerMetalRequestSchema,
  ApplyPerMetalResultSchema,
  AskRequestSchema,
  AskResponseSchema,
  AskStreamEventSchema,
  AuditEntrySchema,
  AuditLogResponseSchema,
  AuditQuerySchema,
  AuthResponseSchema,
  BAR_EXPORT_HEADERS,
  BAR_STATUSES,
  BC_FOLLOW_UP_STATES,
  BC_HISTORY_KINDS,
  BRAND,
  BRAND_MARK,
  BackfillHistoryQuerySchema,
  BarOriginEnum,
  BarStatusEnum,
  BaselineBarRowSchema,
  BaselineCoinRowSchema,
  BcAwaitingRequestSchema,
  BcAwaitingResultSchema,
  BcFollowUpItemSchema,
  BcFollowUpListResponseSchema,
  BcHistoryRequestSchema,
  BcHistoryResultSchema,
  BcItemProductOptionSchema,
  BcItemSchema,
  BcItemsResponseSchema,
  BcLedgerRowSchema,
  BcReceiptRowSchema,
  BcSalesProductActionSchema,
  BcSalesProductRowSchema,
  BcSalesProductsApplyRequestSchema,
  BcSalesProductsApplyResultSchema,
  BcSalesProductsPreviewSchema,
  BcShipmentLineRowSchema,
  BcShipmentRowSchema,
  BranchRegionEnum,
  BranchSchema,
  CARD_FEE_PERCENT,
  CASH_AML_THRESHOLD,
  COIN_DESIGNS,
  COIN_EXPORT_HEADERS,
  COLLAPSE_ABOVE_CHARACTERS,
  COLLECTED_FLAGS,
  COLLECTED_TASK,
  COLLECTION_CHECKS,
  COLLECTION_CHECK_LABELS,
  COMPANY,
  CPTY_KINDS,
  CUSTOMER_ORDERS_MAX_ROWS,
  CUSTOMER_ORDER_STATUSES,
  CUSTOMER_ORDER_STATUS_LABELS,
  CarryForwardRequestSchema,
  CarryForwardResultSchema,
  CertificateDraftSchema,
  CertificateImportResponseSchema,
  CertificateLookupRequestSchema,
  CertificateLookupResponseSchema,
  CertificateProductDraftSchema,
  CertificateReadySchema,
  ChangePasswordSchema,
  ClientErrorReportBatchSchema,
  ClientErrorReportSchema,
  CollectionCheckItemEnum,
  CollectionCheckListSchema,
  CollectionCheckSchema,
  ColorModeEnum,
  CompanyQuoteTemplateSchema,
  CorrectionEditSchema,
  CorrectionRequestSchema,
  CreateBranchRequestSchema,
  CreateCustomerOrderRequestSchema,
  CreateDiscrepancyRequestSchema,
  CreateLiveStockLineRequestSchema,
  CreateOrderRequestSchema,
  CreatePriceAlertSchema,
  CreateProductDtoSchema,
  CreateSalesProductRequestSchema,
  CreateSpotPriceDtoSchema,
  CreateStocktakeRequestSchema,
  CreateUserRequestSchema,
  CurrencyEnum,
  CustomerInvoiceRowSchema,
  CustomerListResponseSchema,
  CustomerListRowSchema,
  CustomerOrderEvidenceSchema,
  CustomerOrderRowSchema,
  CustomerOrderSchema,
  CustomerOrderStatusEnum,
  CustomerProfileSchema,
  DEFAULT_HELD_CUTOFF,
  DEFAULT_ROLE_PERMISSIONS,
  DISCREPANCY_ISSUE_TYPES,
  DOCUMENT_KIND_LABEL,
  DbColumnSchema,
  DbDeleteQuerySchema,
  DbInsertRequestSchema,
  DbRowResponseSchema,
  DbRowsQuerySchema,
  DbRowsResponseSchema,
  DbTableSummarySchema,
  DbTablesResponseSchema,
  DbUpdateRequestSchema,
  DiscrepancyIssueTypeEnum,
  DiscrepancySchema,
  DocumentDetectResponseSchema,
  DocumentKindSchema,
  DocumentListResponseSchema,
  DocumentSummarySchema,
  DuplicateRowSchema,
  DuplicatesResponseSchema,
  EMPTY_SCOPE_VIEW,
  EVIDENCE_KINDS,
  EVIDENCE_KIND_LABELS,
  ErrorLogEntrySchema,
  ErrorLogKindEnum,
  ErrorLogQuerySchema,
  ErrorLogSeverityEnum,
  ErrorLogSourceEnum,
  EvidenceKindEnum,
  ExpectedCustomerStockSchema,
  FAKE_CUSTOMERS,
  FIRST_TRADE_YEAR,
  FIT_HIGH,
  FIT_HIGH_SILVER,
  FIT_LOW,
  FOREIGN_COINS,
  FetchAttemptSchema,
  FetchLogQuerySchema,
  FetchMetricsSchema,
  FetchSourceEnum,
  FetchTriggerEnum,
  GRAMS_PER_TROY_OUNCE,
  HELD_CUTOFF_SETTING_KEY,
  HELD_ORDER_STATUSES,
  HandoverSchema,
  HealthCheckRecordSchema,
  HealthCheckResultSchema,
  HealthCheckSchema,
  HealthCheckStatusEnum,
  HealthDependencyEnum,
  HealthDiagnosticsSchema,
  HealthFetchHistoryQuerySchema,
  HealthHistoryQuerySchema,
  HealthItemSchema,
  HealthSnapshotSchema,
  HealthStatusEnum,
  HeldCutoffSchema,
  HistoricCloseQuerySchema,
  HistoricSpotSchema,
  HourlyStatsSchema,
  IMPORT_SCHEMA_VERSION,
  IMPORT_TABLE_NAMES,
  IMPORT_TABLE_SPECS,
  INVITE_PASSWORD_MAX,
  INVITE_PASSWORD_MIN,
  ISSUE_TYPE_LABELS,
  ITEM_EVENT_KINDS,
  ITEM_STATUSES,
  ImportBatchListSchema,
  ImportBatchSummarySchema,
  ImportCustomerOrdersRequestSchema,
  ImportCustomerOrdersResultSchema,
  ImportJournalRequestSchema,
  ImportJournalResultSchema,
  ImportMetaSchema,
  ImportPhysicalRequestSchema,
  ImportPhysicalResultSchema,
  ImportRowIssueCodeSchema,
  ImportRowIssueSchema,
  ImportTableSchemas,
  IntradaySpotResponseSchema,
  InventoryBarRowSchema,
  InventoryBarsQuerySchema,
  InventoryBarsResponseSchema,
  InventoryCoinRowSchema,
  InventoryCoinsQuerySchema,
  InventoryCoinsResponseSchema,
  InventoryPositionSchema,
  InventoryStocktakeRefSchema,
  InviteUserRequestSchema,
  InvoiceCollectedSchema,
  InvoiceCorrectionStateSchema,
  InvoiceDetailSchema,
  InvoiceLineRowSchema,
  InvoiceLineSchema,
  InvoiceLinkRowSchema,
  InvoiceListResponseSchema,
  InvoiceListRowSchema,
  InvoiceModelSchema,
  ItemTraceEventSchema,
  ItemTraceQuerySchema,
  ItemTraceSchema,
  JOURNAL_EXPORT_HEADERS,
  KB_BC_HUB,
  KB_BC_HUB_PATH,
  KB_CATEGORIES,
  KB_CATEGORY_INFO,
  KB_FLOW_BARS,
  KB_GUIDE,
  KB_REVIEW_MONTHS,
  KB_REVIEW_WARNING_DAYS,
  KB_TERMS,
  KB_UNRESOLVED_HREF_PREFIX,
  KbCategoryEnum,
  KbDocumentListResponseSchema,
  KbDocumentSchema,
  KbFrontmatterSchema,
  KbJurisdictionEnum,
  KbSlugSchema,
  KbStatusEnum,
  KbVisibilityEnum,
  LINK_CONFIDENCES,
  LINK_TYPES,
  LIVE_BRANCH_CODES,
  LIVE_BRANCH_NAMES,
  LatestHandoverSchema,
  LimitRuleSchema,
  LinkBcItemRequestSchema,
  LinkDecisionRequestSchema,
  LinkDecisionResultSchema,
  LinkDecisionSchema,
  LinkLiveStockBranchRequestSchema,
  LiveBarStatusSchema,
  LiveBaselinePreviewSchema,
  LiveBaselineRequestSchema,
  LiveBaselineResultSchema,
  LiveKindSchema,
  LiveMetalSchema,
  LiveMovementSourceSchema,
  LiveStockBarSchema,
  LiveStockBoardQuerySchema,
  LiveStockBoardSchema,
  LiveStockBranchSchema,
  LiveStockBranchesResponseSchema,
  LiveStockLineSchema,
  LiveStockMovementSchema,
  LogLevelEnum,
  LoginRequestSchema,
  LoginResponseSchema,
  LoginSchema,
  LowThresholdRequestSchema,
  MAX_LISTED_ISSUES,
  MAX_OFFERS,
  MAX_RECAP_ROWS,
  MELT_CATEGORIES,
  MESSAGE_PLACEHOLDERS,
  ManagementFiguresQuerySchema,
  MapAliasRequestSchema,
  MarkNotificationsReadSchema,
  MarketDataResponseSchema,
  MarketModeStateSchema,
  MeltCalculatorRequestSchema,
  MeltCalculatorResponseSchema,
  MeltCategoryDataSchema,
  MeltCategoryKeyEnum,
  MessageFormatSchema,
  MessageResponseSchema,
  MessageTemplateInputSchema,
  MessageTemplateListSchema,
  MessageTemplateSchema,
  MetalFeedSchema,
  MetalSymbolSchema,
  MetalTypeEnum,
  NOTEBOOK_FOLLOW_UP_DAYS,
  NOTEBOOK_PAGE_MAX,
  NOTEBOOK_RETENTION_MONTHS,
  NOTEBOOK_STATUSES,
  NOTEBOOK_TASKS_MAX,
  NOTEBOOK_TEXT_MAX,
  NOTIFICATION_KINDS,
  NOTIFICATION_LABELS,
  NameSuggestionAcceptRequestSchema,
  NameSuggestionAcceptResultSchema,
  NameSuggestionDecisionRequestSchema,
  NameSuggestionDecisionResultSchema,
  NameSuggestionTargetSchema,
  NotebookContactInputSchema,
  NotebookContactLookupSchema,
  NotebookCorrectionsSchema,
  NotebookCustomerLookupSchema,
  NotebookHandOverSchema,
  NotebookNoteCreateSchema,
  NotebookNoteTypeEnum,
  NotebookNoteUpdateSchema,
  NotebookQuoteCartSchema,
  NotebookQuoteCreateSchema,
  NotebookRepriceRequestSchema,
  NotebookSearchRequestSchema,
  NotebookStatusEnum,
  NotebookStockRequestSchema,
  NotebookTaskInputSchema,
  NotebookTaskUpdateSchema,
  NotificationKindSchema,
  NotificationListSchema,
  NotificationSchema,
  OPTIONAL_COLUMNS,
  ORDER_LIFECYCLE,
  ORDER_LIFECYCLE_LABELS,
  ORDER_REQUEST_LIST_LIMIT,
  ORDER_REQUEST_MAX_LINES,
  ORDER_REQUEST_MAX_QUANTITY,
  ORDER_REQUEST_NOTES_MAX,
  ORDER_REQUEST_STAFF_NOTE_MAX,
  ORDER_REQUEST_STATUSES,
  ORDER_REQUEST_STATUS_LABELS,
  ORDER_STEPS,
  OfferPremiumSchema,
  OfferRuleSchema,
  OrderDetailSchema,
  OrderEventSchema,
  OrderLifecycleEnum,
  OrderListQuerySchema,
  OrderListResponseSchema,
  OrderQueueEnum,
  OrderRequestLineSchema,
  OrderRequestPaymentMethodEnum,
  OrderRequestResponseSchema,
  OrderRequestStatusEnum,
  OrderRowSchema,
  OrderSourceEnum,
  OrderStepEnum,
  OverAllocatedLotSchema,
  OverAllocatedResponseSchema,
  PERMISSION_KEYS,
  PERMISSION_LABELS,
  PLAN_ROW_STATUSES,
  PORTFOLIO_MAX_BUDGET,
  PORTFOLIO_MAX_QTY,
  PORTFOLIO_SMALL_INVESTOR_LIMIT,
  PRICE_ALERT_DIRECTIONS,
  PRICE_ALERT_MAX_PER_PERSON,
  PRODUCT_FAMILIES,
  PRODUCT_NORM_EXAMPLES,
  PRODUCT_RULE_FIELDS,
  PUBLIC_BRANCH_CODES,
  PURCHASE_FIELDS,
  PaginationSchema,
  PaymentRowSchema,
  PerMetalChoiceSchema,
  PermissionKeySchema,
  PermissionListResponseSchema,
  PermissionMatrixSchema,
  PermissionOverrideSchema,
  PhysicalRegisterSchema,
  PlanCountsSchema,
  PlanRowSchema,
  PlanRowStatusEnum,
  Platform,
  PortfolioBuildRequestSchema,
  PortfolioBuildResponseSchema,
  PortfolioLineItemSchema,
  PortfolioProductTypeFilterEnum,
  PortfolioStrategyResultSchema,
  PremiumPercentSchema,
  PriceAlertDirectionSchema,
  PriceAlertListSchema,
  PriceAlertSchema,
  PriceOnDateQuerySchema,
  PriceQuotaSchema,
  PricingProductOptionListSchema,
  PricingProductOptionSchema,
  PriorityStrengthEnum,
  ProductArraySchema,
  ProductCategoryEnum,
  ProductMapSchema,
  ProductSchema,
  ProductStockLevelSchema,
  ProductStockLevelsResponseSchema,
  ProductsSchema,
  ProfitAnalysisMissingFieldEnum,
  ProfitAnalysisRequestSchema,
  ProfitAnalysisResponseSchema,
  PublicAvailabilityEnum,
  PublicBranchEnum,
  PublicPriceHistoryQuerySchema,
  PublicProductSchema,
  PublicSpotSchema,
  PublishRuleDraftSchema,
  QUOTE_LINK_DAYS,
  QUOTE_PLACEHOLDERS,
  QuoteRowSchema,
  RECORD_PAGE_MAX,
  REDACTED_CODE_COLUMNS,
  REDACTED_NAME_TABLES,
  REDACTED_TEXT_COLUMNS,
  REFINERIES,
  REGISTER_EXPORT_HEADERS,
  RELINK_TABLES,
  REPLY_STYLE_MAX_LENGTH,
  REPLY_STYLE_SETTING_KEY,
  REQUEST_RULE_FIELDS,
  ROADMAP_QUEUE_MAX_TEXT,
  ROADMAP_SCOPE_FILES,
  RULE_BRANCHES,
  RULE_CATEGORIES,
  RULE_INTENTS,
  RULE_METALS,
  RawProductSchema,
  RawSpotPriceSchema,
  RecalculateOverridesSchema,
  RecapImportResponseSchema,
  RecapLookupRequestSchema,
  RecapLookupResponseSchema,
  RecapLotCandidateSchema,
  RecapReadySchema,
  ReconcileResultSchema,
  RecordSearchRequestSchema,
  RecordStepRequestSchema,
  RefreshRequestSchema,
  RefreshResponseSchema,
  RegisterSchema,
  RelinkRequestSchema,
  RelinkResultSchema,
  RelinkTableResultSchema,
  ReplyStyleResponseSchema,
  ReplyStyleSchema,
  ResolveSheetApplicationRequestSchema,
  ReviewLinkRowSchema,
  ReviewLinkTypeSchema,
  ReviewLinksQuerySchema,
  ReviewLinksResponseSchema,
  ReviewPageQuerySchema,
  ReviewSummarySchema,
  RoadmapDocumentSchema,
  RoadmapEditError,
  RoadmapEditRequestSchema,
  RoadmapEditSchema,
  RoadmapInboxItemSchema,
  RoadmapInboxPromoteSchema,
  RoadmapInboxRefreshSchema,
  RoadmapInboxSchema,
  RoadmapPullRequestSchema,
  RoadmapPullResultSchema,
  RoadmapPushRequestSchema,
  RoadmapPushResultSchema,
  RoadmapQueueAppendedSchema,
  RoadmapQueueEntrySchema,
  RoadmapQueueFiledRequestSchema,
  RoadmapQueueFiledResultSchema,
  RoadmapQueueListSchema,
  RoadmapQueueRequestSchema,
  RoadmapQueueSourceSchema,
  RoadmapScopeDecisionSchema,
  RoadmapScopeDoneSchema,
  RoadmapScopeItemSchema,
  RoadmapScopeKeySchema,
  RoadmapScopeRefreshSchema,
  RoadmapScopeSchema,
  RoadmapScopeTaskSchema,
  RoadmapScopeViewSchema,
  RoadmapSyncStatusSchema,
  RouteStatsSchema,
  RuleOfferSchema,
  RuleSetSchema,
  RuleVersionDetailSchema,
  RuleVersionSchema,
  RuleVersionSummarySchema,
  RulesOverviewSchema,
  SAFE_STATUSES,
  SALE_FIELDS,
  SHEETS,
  SHOP_DESCRIPTION_MAX,
  SOP_SCOPE_BY_REGION,
  SPOT_FETCH_INTERVAL_MS,
  SPOT_LATE_AFTER_MS,
  SPOT_RED_AFTER_MS,
  SPOT_STALE_AFTER_MS,
  STEP_ROLE,
  STOCK_METALS,
  SYSTEMS,
  SalesProductListSchema,
  SalesProductSchema,
  SaveHandoverRequestSchema,
  SaveRuleDraftSchema,
  SerialsCheckedEnum,
  SessionBranchSchema,
  SessionUserRoleEnum,
  SessionUserSchema,
  SetCollectionCheckRequestSchema,
  SetKbStatusRequestSchema,
  SetKbVisibilityRequestSchema,
  SetLiveStockBarStatusRequestSchema,
  SetOverridesRequestSchema,
  SetUserBranchRequestSchema,
  SettingEntrySchema,
  SettleNamesRequestSchema,
  SettleNamesResultSchema,
  SettleResultSchema,
  SheetApplyItemSchema,
  SheetApplyPreviewSchema,
  SheetApplyResultSchema,
  SheetKindSchema,
  SheetLineOptionSchema,
  SheetNameEnum,
  SheetTaskListQuerySchema,
  SheetTaskSchema,
  ShippedNotCollectedListSchema,
  ShippedNotCollectedRowSchema,
  ShippedNotCollectedTasksResultSchema,
  SignedInSessionListSchema,
  SignedInSessionSchema,
  SpotPriceArraySchema,
  SpotPriceMapSchema,
  SpotPriceSchema,
  SpotStatusResponseSchema,
  StaffOrderRequestListSchema,
  StaffOrderRequestSchema,
  StockLevelStateSchema,
  StockMetalEnum,
  StockMetalSchema,
  StocktakeBarSchema,
  StocktakeCoinSchema,
  StocktakeDetailSchema,
  StocktakeLineSchema,
  StocktakeSchema,
  StocktakeStatusEnum,
  TRADESHEET_LOT_VIEWS,
  TRADE_CART_MAX_ITEMS,
  TRADE_METAL_SLIDER_BOUNDS,
  TRADE_STATES,
  TabPlanSchema,
  TableSizeSchema,
  TaskCheckEnum,
  TaskQueryParamsSchema,
  TaskStatusSchema,
  TradeBootstrapResponseSchema,
  TradeCartItemRequestSchema,
  TradeCartLineSchema,
  TradeCartRequestSchema,
  TradeCartResponseSchema,
  TradeProductSchema,
  TradeTransactionTypeEnum,
  TradesheetImportPlanSchema,
  TradesheetImportRequestSchema,
  TradesheetImportResultSchema,
  TradesheetLotDetailSchema,
  TradesheetLotSchema,
  TradesheetLotsListSchema,
  TradesheetLotsQuerySchema,
  TradesheetPLineSchema,
  TradesheetPLinesSchema,
  TradesheetSaleSchema,
  TradesheetSalesListSchema,
  TradesheetSalesQuerySchema,
  TradesheetTabSchema,
  TransferLiveStockRequestSchema,
  UI_SETTINGS_MAX_BYTES,
  USER_PREFERENCES_MAX_BYTES,
  UiSettingsSchema,
  UnresolvedLotRowSchema,
  UnresolvedLotsResponseSchema,
  UpdateBarRequestSchema,
  UpdateBranchRequestSchema,
  UpdateCoinRequestSchema,
  UpdateCustomerOrderRequestSchema,
  UpdateDiscrepancyRequestSchema,
  UpdateKbDocumentRequestSchema,
  UpdateMarketModeRequestSchema,
  UpdateOrderRequestSchema,
  UpdatePermissionMatrixRequestSchema,
  UpdateProductFullDtoSchema,
  UpdateShopDescriptionSchema,
  UpdateStockRequestSchema,
  UpdateStocktakeLineRequestSchema,
  UpdateStocktakeRequestSchema,
  UpdateUserRequestSchema,
  UserPreferencesSchema,
  UserProfileSchema,
  UserRole,
  UserSchema,
  UserStatus,
  VIEW_AS_HEADER,
  VIEW_AS_OPTIONS,
  WORKBOOK_CHUNK_MAX_ROWS,
  WORKBOOK_LOAD_ORDER,
  WorkbookChunkRequestSchema,
  WorkbookChunkResultSchema,
  absorbFile,
  activeRuleVersion,
  activityActionLabel,
  activityAreaOf,
  aiInputLimit,
  aliasKey,
  aliasOk,
  allowedSteps,
  applyRoadmapEdit,
  assignOccurrences,
  assistantAccess,
  bcDate,
  bcEventKind,
  bcItemNoFromSku,
  buildArticleLayout,
  buildBarExportRows,
  buildBlocks,
  buildCertificateDraft,
  buildCoinExportRows,
  buildJournalExportRows,
  buildNameLookup,
  buildPortfolioStrategies,
  buildRecapLots,
  buildRegisterExportRows,
  bundleScopeFiles,
  calculateProductPrice,
  canFindPLine,
  canSeeKbVisibility,
  canUseAssistantMode,
  capabilitiesFor,
  certificateTotals,
  classifyCorrection,
  classifyCpty,
  classifySection,
  classifyTab,
  coerceCell,
  coinTokens,
  collectionStage,
  companyAddressLines,
  compareProcedures,
  compareProducts,
  compareSerials,
  compareStockLabels,
  computeCurrentBuybackValue,
  computeHoldings,
  computeMeltValue,
  computeProfit,
  computeRequiredSpotForTarget,
  computeTransactionPrice,
  computeVariance,
  conditionSchema,
  conversionRate,
  coreRef,
  countTasks,
  createErrorReference,
  customerOrderChanges,
  customerSafeRow,
  deriveMetalHint,
  deriveOrder,
  deriveTradeState,
  detectBcHistoryKind,
  detectDateOrder,
  detectFileType,
  detectTabType,
  diffOverrides,
  diffPermissionMatrix,
  diffUserChanges,
  documentKindOf,
  downsampleSeries,
  draftRecapLots,
  effectivePermissions,
  effectiveVatRate,
  evaluateOffers,
  expectedCustomerStock,
  extractQtyAndProduct,
  extractSources,
  fakeRedactionMap,
  fakeWorkbookSheets,
  fillKind,
  findAppOnlyTasks,
  findBrokenLinks,
  findDuplicateSerials,
  findHeaderRow,
  findLinks,
  findTodos,
  fingerprint,
  flowBarFor,
  flowNextSlug,
  guessSheetMonth,
  guessSheetMonthFromTabs,
  guideLibraryTargets,
  headingAnchor,
  hedgeAsksToOrder,
  heldKey,
  heldStock,
  homePathFor,
  indexKbDocument,
  isBarLine,
  isBondedProduct,
  isCashOverThreshold,
  isClosingBar,
  isDraftMode,
  isMuted,
  isOpenOrder,
  isPhysicallyHere,
  isRealSerial,
  isRealTradeYear,
  isReferenceCell,
  isSpotMarketClosed,
  isStopStep,
  itemStatusAfter,
  kbArticlePath,
  kbReviewDueOn,
  kbReviewStatus,
  limitQuery,
  lineMatchesKey,
  lineType,
  linkOrdersToTradesheet,
  listedRefinery,
  liveRefinery,
  liveSerialKey,
  managementFiguresCsv,
  mapBcHistory,
  mapBcReport,
  mapOutsideCode,
  mapPurchaseHeaders,
  mapSaleHeaders,
  matchLines2 as matchLines,
  matchProductName,
  matchTradeLine,
  matchesCondition,
  meltLabel,
  mergeMetalPrices,
  mergeRoadmap,
  metalAwareAlias,
  metalInText,
  metalsFitting,
  namedFineOz,
  nextAction,
  normaliseBackfillHeaders,
  normaliseName,
  normaliseProductText,
  normaliseRefinery,
  normalizeClient,
  normalizeProductName,
  normalizeReference,
  normalizeSerial,
  onHandSerials,
  orderLifecycle,
  orderSource,
  orderStock,
  orderStockAdvice,
  ordersCsv,
  paidQuoteAction,
  paidQuotes,
  parseBarWeight,
  parseBarsPaste,
  parseBlocks,
  parseCoinName,
  parseCoinsPaste,
  parseCustomerOrdersPaste,
  parseDecisions,
  parseDeferredLinks,
  parseDesignDoc,
  parseJournalPaste,
  parseKbDocument,
  parseMetal,
  parseNote,
  parsePastedTable,
  parseProductName,
  parsePurchaseRow,
  parseQuantity,
  parseReference,
  parseRoadmap,
  parseSaleRow,
  parseScopeBundle,
  parseScopeFile,
  parseSheetDate,
  parseSheetNumber,
  parseSoldComment,
  parseSpotInput,
  parseTrackingPaste,
  parseTradesheetPaste,
  parseTsv,
  parseUnitWeight,
  parseUserAgent,
  parseViewAs,
  parseWeight,
  parseWeightGrams,
  planAutolinks,
  planBarImport,
  planBaseline,
  planCustomerOrderImport,
  planRow,
  planUpload,
  priceMetalEvidence,
  pricingSkuFor,
  procedureFlow,
  productRuleFacts,
  productStockKey,
  productStockLevels,
  publicAvailability,
  publicBranches,
  publicCatalogSchema,
  publicCategory,
  publicMint,
  publicPriceHistorySchema,
  publicSlug,
  quoteOffer,
  readBars,
  readCollected,
  readForeignCoin,
  readImportWorkbook,
  readProduct,
  readTargetPrice,
  recapProduct,
  recapRowCount,
  recapRows,
  referenceMatchKey,
  refineryInText,
  refineryLabel,
  refineryMatch,
  refineryOfRest,
  refineryWords,
  renderMessageTemplate,
  renderQuoteText,
  resolveAnalyticsPeriod,
  resolveProduct,
  resolveRowProduct,
  rewriteKbLinks,
  roundBuyPrice,
  roundSellPrice,
  rowIsBlank,
  ruleTone,
  searchKb,
  serialKey,
  shareTermsAcrossBlocks,
  sheetTasksForStep,
  solveMissingPurchaseField,
  sopScopeFor,
  sortBranchCodes,
  splitDocSections,
  splitFrontmatter,
  splitScopeBundle,
  splitSections,
  splitSerials,
  spotFreshness,
  spotLookup,
  strictestLimit,
  stripHeader2 as stripHeader,
  suggestProductForBcItem,
  summarizeBars,
  summarizeLines,
  taskShowsDone,
  termRegExp,
  toCsv,
  toIsoDate,
  toPlainText,
  totalCounted,
  unitSpec,
  unknownPlaceholders,
  unredactTables,
  variantGrams,
  withCardFee,
  withoutOptionalColumns
};
