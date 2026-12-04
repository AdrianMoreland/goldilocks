import { describe, expect, it } from "vitest";

import { clampQuantity, estimate, hasPricedData, estimateLine, formatCents, toCents, valueOfWeightCents, weightToMilligrams, type EstimateProduct, type SellItem } from "./sell-estimate";

const bar: EstimateProduct = { id: "1", name: "1 oz Gold Bar", metal: "gold", type: "bar", weightGrams: 31.1, buybackPrice: 3000 };
const noPrice: EstimateProduct = { ...bar, id: "2", name: "No price", buybackPrice: null };

describe("sell estimate", () => {
  it("converts to integer cents without float drift", () => {
    expect(toCents(0.1 + 0.2)).toBe(30);
    expect(toCents(19.99)).toBe(1999);
  });

  it("converts ounces and grams to milligrams", () => {
    expect(weightToMilligrams(1, "g")).toBe(1000);
    expect(weightToMilligrams(1, "oz")).toBe(31103);
    expect(weightToMilligrams(0, "g")).toBe(0);
    expect(weightToMilligrams(-2, "g")).toBe(0);
    expect(weightToMilligrams(Number.NaN, "oz")).toBe(0);
  });

  it("values a weight at a per-gram rate, rounded down to the cent", () => {
    expect(valueOfWeightCents(10_000, 100)).toBe(100_000); // 10 g at 100.00 per g
    expect(valueOfWeightCents(333, 1.01)).toBe(33); // 0.333 g x 1.01 = 0.336 -> 33 cents
    expect(valueOfWeightCents(10_000, null)).toBeNull();
    expect(valueOfWeightCents(10_000, 0)).toBeNull();
    expect(valueOfWeightCents(0, 100)).toBeNull();
  });

  it("prices a product line as buyback price x quantity", () => {
    const item: SellItem = { id: "a", kind: "product", product: bar, quantity: 3 };
    expect(estimateLine(item, {}).cents).toBe(900_000);
  });

  it("shows no price for a product without a buyback price", () => {
    expect(estimateLine({ id: "a", kind: "product", product: noPrice, quantity: 2 }, {}).cents).toBeNull();
  });

  it("prices a custom line from the metal's per-gram rate", () => {
    const item: SellItem = { id: "c", kind: "custom", metal: "silver", weight: 31.1, unit: "g", quantity: 2 };
    expect(estimateLine(item, { silver: 1.1 }).cents).toBe(Math.floor((31_100 * 110) / 1000) * 2);
    expect(estimateLine(item, { silver: null }).cents).toBeNull();
    expect(estimateLine(item, {}).cents).toBeNull();
  });

  it("sums priced lines exactly and flags unpriced ones", () => {
    const items: SellItem[] = [
      { id: "a", kind: "product", product: { ...bar, buybackPrice: 0.1 }, quantity: 3 },
      { id: "b", kind: "product", product: { ...bar, buybackPrice: 0.2 }, quantity: 3 },
      { id: "c", kind: "product", product: noPrice, quantity: 1 },
    ];
    const result = estimate(items, {});
    expect(result.totalCents).toBe(90); // 0.30 + 0.60, not 0.8999999
    expect(result.hasUnpriced).toBe(true);
    expect(result.hasTotal).toBe(true);
  });

  it("has no total when nothing is priced or the list is empty", () => {
    expect(estimate([], {})).toMatchObject({ totalCents: 0, hasUnpriced: false, hasTotal: false });
    expect(estimate([{ id: "c", kind: "product", product: noPrice, quantity: 1 }], {})).toMatchObject({ hasUnpriced: true, hasTotal: false });
  });

  it("clamps quantity and formats cents", () => {
    expect(clampQuantity(0)).toBe(1);
    expect(clampQuantity(5000)).toBe(999);
    expect(clampQuantity(Number.NaN)).toBe(1);
    expect(formatCents(123_450)).toBe("€1,234.50");
  });

  it("knows when the catalogue has no priced data at all", () => {
    expect(hasPricedData({}, [])).toBe(false);
    expect(hasPricedData({ gold: null, silver: 0 }, [{ buybackPrice: null }])).toBe(false);
    expect(hasPricedData({ gold: 100 }, [])).toBe(true);
    expect(hasPricedData({ gold: null }, [{ buybackPrice: 50 }])).toBe(true);
  });
});
