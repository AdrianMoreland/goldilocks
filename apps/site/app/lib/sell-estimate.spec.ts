import { describe, expect, it } from "vitest";

import { JEWELLERY_PURITIES, LIKELY_RANGE_PERCENT, likelyRange, meltValue, parseItems, serializeItems, splitByMetal, clampQuantity, estimate, hasPricedData, estimateLine, formatCents, toCents, valueOfWeightCents, weightToMilligrams, type EstimateProduct, type SellItem } from "./sell-estimate";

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

  it("takes jewellery in 21ct, 22ct and 24ct only", () => {
    expect(JEWELLERY_PURITIES.map((p) => [p.carat, p.fineness])).toEqual([
      [21, 875],
      [22, 917],
      [24, 999],
    ]);
  });

  it("shows no price for jewellery while there is no rate for its purity", () => {
    const item: SellItem = { id: "j", kind: "jewellery", metal: "gold", weight: 12, unit: "g", fineness: 917, quantity: 1 };
    expect(estimateLine(item, { gold: 100 }).cents).toBeNull(); // the bullion rate is never borrowed
    expect(estimateLine(item, { gold: 100 }, { 917: null }).cents).toBeNull();
  });

  it("prices jewellery from its own purity rate when one is given", () => {
    const item: SellItem = { id: "j", kind: "jewellery", metal: "gold", weight: 10, unit: "g", fineness: 917, quantity: 2 };
    expect(estimateLine(item, {}, { 917: 80 }).cents).toBe(10 * 8000 * 2);
    expect(estimateLine(item, {}, { 875: 80 }).cents).toBeNull();
  });

  it("totals a mix of jewellery, coin and bar as the sum of its priced lines", () => {
    const coin: EstimateProduct = { id: "c", name: "Sovereign", metal: "gold", type: "coin", weightGrams: 7.32, buybackPrice: 700 };
    const silverBar: EstimateProduct = { id: "s", name: "1 kg silver bar", metal: "silver", type: "bar", weightGrams: 1000, buybackPrice: 1459 };
    const items: SellItem[] = [
      { id: "1", kind: "jewellery", metal: "gold", weight: 12, unit: "g", fineness: 917, quantity: 1 },
      { id: "2", kind: "product", product: coin, quantity: 2 },
      { id: "3", kind: "product", product: silverBar, quantity: 1 },
    ];
    const withRate = estimate(items, {}, { 917: 80 });
    expect(withRate.lines.map((l) => l.cents)).toEqual([96_000, 140_000, 145_900]);
    expect(withRate.totalCents).toBe(381_900);
    const noRate = estimate(items, {});
    expect(noRate.lines[0]!.cents).toBeNull();
    expect(noRate.totalCents).toBe(285_900);
    expect(noRate).toMatchObject({ hasUnpriced: true, hasTotal: true });
  });

  it("gives the likely range as the total plus and minus a small percent", () => {
    expect(LIKELY_RANGE_PERCENT).toBe(3);
    expect(likelyRange(100_000)).toEqual({ low: 97_000, high: 103_000 });
    expect(likelyRange(0)).toEqual({ low: 0, high: 0 });
  });

  it("works out the melt value from spot and fineness, and says when it is partial", () => {
    const bar: EstimateProduct = { id: "b", name: "1 oz", metal: "gold", type: "bar", weightGrams: 31.1034768, buybackPrice: null, fineness: 999.9 };
    const items: SellItem[] = [{ id: "1", kind: "product", product: bar, quantity: 2 }];
    expect(meltValue(items, { gold: 3000 })).toEqual({ cents: 2 * Math.floor(0.9999 * 300_000), complete: true });
    expect(meltValue(items, {})).toEqual({ cents: 0, complete: false });
    const noFineness: SellItem = { id: "2", kind: "product", product: { ...bar, fineness: undefined }, quantity: 1 };
    expect(meltValue([noFineness], { gold: 3000 }).complete).toBe(false);
  });

  it("splits the priced total by metal", () => {
    const silver: EstimateProduct = { id: "s", name: "Silver", metal: "silver", type: "bar", weightGrams: 1000, buybackPrice: 1000 };
    const gold: EstimateProduct = { id: "g", name: "Gold", metal: "gold", type: "bar", weightGrams: 31.1, buybackPrice: 3000 };
    const items: SellItem[] = [
      { id: "1", kind: "product", product: silver, quantity: 1 },
      { id: "2", kind: "product", product: gold, quantity: 1 },
      { id: "3", kind: "jewellery", metal: "gold", weight: 5, unit: "g", fineness: 875, quantity: 1 },
    ];
    const { lines } = estimate(items, {});
    expect(splitByMetal(items, lines)).toEqual([
      { metal: "silver", cents: 100_000 },
      { metal: "gold", cents: 300_000 },
    ]);
  });

  it("keeps a list in the browser and reads it back, dropping bad lines", () => {
    const items: SellItem[] = [
      { id: "1", kind: "jewellery", metal: "gold", weight: 12.5, unit: "g", fineness: 917, quantity: 2 },
      { id: "2", kind: "product", product: bar, quantity: 3 },
    ];
    const back = parseItems(serializeItems(items));
    expect(back).toHaveLength(2);
    expect(back[0]).toMatchObject({ kind: "jewellery", fineness: 917, quantity: 2 });
    expect(back[1]).toMatchObject({ kind: "product", quantity: 3, product: { id: "1", buybackPrice: null } });
    expect(parseItems(null)).toEqual([]);
    expect(parseItems("not json")).toEqual([]);
    expect(parseItems(JSON.stringify([{ id: "x", kind: "jewellery", metal: "gold", weight: 5, unit: "g", fineness: 750, quantity: 1 }]))).toEqual([]);
    expect(parseItems(JSON.stringify([{ id: "x", kind: "jewellery", metal: "gold", weight: 0, unit: "g", fineness: 917, quantity: 1 }]))).toEqual([]);
  });
});
