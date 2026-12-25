import { describe, expect, it } from "vitest";

import { convertWeight, parseWeight, portfolioValue } from "./calculators";
import type { StoreProduct, TickerPrice } from "./store-types";

const make = (over: Partial<StoreProduct> & { id: string; weightGrams: number }): StoreProduct => ({
  slug: over.id,
  sku: over.id,
  name: over.id,
  metal: "gold",
  type: "bar",
  mint: null,
  sellPrice: 9999,
  pricePerGram: 100,
  availability: "in-stock",
  branches: [],
  ...over,
});

const products = [make({ id: "oz", weightGrams: 31.1034768 }), make({ id: "kilo-silver", metal: "silver", weightGrams: 1000 })];
const spot: TickerPrice[] = [
  { metal: "gold", label: "Gold", price: 3000, changePercent: 0 },
  { metal: "silver", label: "Silver", price: 31.1034768, changePercent: 0 },
];
const line = (productId: string, quantity: number) => ({ productId, slug: productId, name: productId, quantity });

describe("portfolioValue", () => {
  it("values each line at the spot of its metal, not at the sell price", () => {
    const { lines, total } = portfolioValue([line("oz", 2), line("kilo-silver", 1)], products, spot);
    expect(lines.map((l) => l.value)).toEqual([6000, 1000]);
    expect(total).toBe(7000);
  });

  it("shows no total when a line cannot be valued", () => {
    expect(portfolioValue([line("oz", 1), line("kilo-silver", 1)], products, spot.slice(0, 1)).total).toBeNull();
    expect(portfolioValue([line("gone", 1)], products, spot).total).toBeNull();
    expect(portfolioValue([], products, spot).total).toBeNull();
  });
});

describe("convertWeight", () => {
  it("converts between grams, kilograms and troy ounces", () => {
    expect(convertWeight(1, "oz", "g")).toBe(31.1034768);
    expect(convertWeight(2500, "g", "kg")).toBe(2.5);
    expect(convertWeight(1, "kg", "oz")).toBeCloseTo(32.1507, 4);
  });
});

describe("parseWeight", () => {
  it("reads a plain number with a dot or comma decimal", () => {
    expect(["14", " 2.5 ", "2,5", ".5", "0,125", "1."].map(parseWeight)).toEqual([14, 2.5, 2.5, 0.5, 0.125, 1]);
  });

  it("refuses anything else rather than reading another number from it", () => {
    for (const raw of ["1/4", "1e3", "-1", "1 000", "1,000", "1,234.5", "10g", "0", ""]) expect(parseWeight(raw)).toBeNull();
  });
});
