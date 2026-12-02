import { describe, expect, it } from "vitest";

import { suggestBasket } from "./basket";
import type { StoreProduct } from "./store-types";

const make = (over: Partial<StoreProduct> & { id: string; sellPrice: number; weightGrams: number }): StoreProduct => ({
  slug: over.id,
  sku: over.id,
  name: over.id,
  metal: "gold",
  type: "bar",
  mint: null,
  pricePerGram: Math.round((over.sellPrice / over.weightGrams) * 100) / 100,
  availability: "in-stock",
  branches: ["DU"],
  ...over,
});

const products = [
  make({ id: "kilo-bar", sellPrice: 106839, weightGrams: 1000 }),
  make({ id: "oz-coin", type: "coin", sellPrice: 3409, weightGrams: 31.1 }),
  make({ id: "oz-bar", sellPrice: 3414, weightGrams: 31.1 }),
  make({ id: "sovereign", type: "coin", sellPrice: 811, weightGrams: 7.32 }),
  make({ id: "gram-bar", sellPrice: 139, weightGrams: 1 }),
  make({ id: "ten-g-bar", sellPrice: 1159, weightGrams: 10 }),
  make({ id: "gone", sellPrice: 50, weightGrams: 1, availability: "unavailable", branches: [] }),
  make({ id: "silver-coin", metal: "silver", type: "coin", sellPrice: 61, weightGrams: 31.1 }),
];
const shape = (b: ReturnType<typeof suggestBasket>) => b?.lines.map((l) => `${l.quantity}x${l.product.id}`);

describe("suggestBasket", () => {
  it("takes the best price per gram first, as many as fit, in at most three lines", () => {
    const basket = suggestBasket(products, { metal: "gold", budget: 5000, kind: "either" });
    expect(shape(basket)).toEqual(["1xoz-coin", "2xsovereign", "1xgram-bar"]);
    expect(basket?.total).toBe(5170);
    expect(basket?.over).toBe(170);
    expect(basket?.grams).toBeCloseTo(46.74);
    expect(basket?.perGram).toBeCloseTo(110.61, 2);
  });

  it("never goes more than 5% over the amount", () => {
    for (const budget of [150, 900, 3300, 5000, 12000, 120000]) {
      const basket = suggestBasket(products, { metal: "gold", budget, kind: "either" });
      expect(basket!.total).toBeLessThanOrEqual(budget * 1.05);
    }
  });

  it("uses the headroom to reach a piece just above the amount", () => {
    expect(shape(suggestBasket(products, { metal: "gold", budget: 3300, kind: "coin" }))).toEqual(["1xoz-coin"]);
  });

  it("keeps to the metal and type asked for and skips unavailable products", () => {
    expect(shape(suggestBasket(products, { metal: "gold", budget: 3500, kind: "bar" }))).toEqual(["1xoz-bar", "1xgram-bar"]);
    expect(shape(suggestBasket(products, { metal: "silver", budget: 200, kind: "either" }))).toEqual(["3xsilver-coin"]);
    expect(suggestBasket(products, { metal: "gold", budget: 60, kind: "either" })).toBeNull();
  });

  it("returns null for no amount", () => {
    expect(suggestBasket(products, { metal: "gold", budget: 0, kind: "either" })).toBeNull();
    expect(suggestBasket(products, { metal: "gold", budget: Number.NaN, kind: "either" })).toBeNull();
  });
});
