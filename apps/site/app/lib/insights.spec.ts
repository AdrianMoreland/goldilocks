import { describe, expect, it } from "vitest";
import { en } from "../i18n/en";

import { emptyFilters } from "./filters";
import { biggerBarSwap, earliestReady, facetCounts, isInStockOnly, popularPicks, premiumOverSpot, rangeTiles, similarProducts, sizeSiblings, weightLabel } from "./insights";
import type { StoreProduct, TickerPrice } from "./store-types";

const make = (over: Partial<StoreProduct> & { id: string }): StoreProduct => ({
  slug: over.id,
  sku: over.id,
  name: over.id,
  metal: "gold",
  type: "bar",
  weightGrams: 31.1,
  mint: null,
  sellPrice: 3414,
  pricePerGram: 109.77,
  availability: "in-stock",
  branches: ["DU"],
  ...over,
});

const spot: TickerPrice[] = [{ metal: "gold", label: "Gold", price: 3223.13, changePercent: 0.11 }];

describe("premiumOverSpot", () => {
  it("compares the price with the metal it holds", () => {
    expect(premiumOverSpot(make({ id: "bar" }), spot)).toBe(5.9);
  });
  it("is null without a price or a spot price", () => {
    expect(premiumOverSpot(make({ id: "bar", sellPrice: null }), spot)).toBeNull();
    expect(premiumOverSpot(make({ id: "bar", metal: "silver" }), spot)).toBeNull();
  });
});

describe("earliestReady", () => {
  const monday = new Date("2026-11-30T10:00:00Z");
  it("is the next business day for stock held in a branch", () => {
    expect(earliestReady(make({ id: "bar" }), monday)?.toISOString().slice(0, 10)).toBe("2026-12-01");
  });
  it("has no date for supplier orders", () => {
    expect(earliestReady(make({ id: "bar", availability: "supplier-order", branches: [] }), monday)).toBeNull();
  });
});

describe("facetCounts", () => {
  const products = [make({ id: "a" }), make({ id: "b", metal: "silver" }), make({ id: "c", type: "coin", mint: "US Mint" }), make({ id: "d", availability: "unavailable", branches: [] })];
  it("counts each option against the other active filters", () => {
    const counts = facetCounts(products, { ...emptyFilters(), metals: ["gold"] }, ["US Mint"]);
    expect(counts.metals).toEqual({ gold: 3, silver: 1, platinum: 0, palladium: 0 });
    expect(counts.types).toEqual({ coin: 1, bar: 2 });
    expect(counts.mints["US Mint"]).toBe(1);
    expect(counts.inStock).toBe(2);
    expect(counts.branches.DU).toBe(2);
  });
  it("knows the In-stock-only switch", () => {
    expect(isInStockOnly({ ...emptyFilters(), availability: ["in-stock"] })).toBe(true);
    expect(isInStockOnly({ ...emptyFilters(), availability: ["in-stock", "supplier-order"] })).toBe(false);
  });
});

describe("similarProducts and sizeSiblings", () => {
  const bar = make({ id: "bar" });
  const products = [bar, make({ id: "cheaper", sellPrice: 3409 }), make({ id: "dearer", sellPrice: 3433 }), make({ id: "ten-g", weightGrams: 10, sellPrice: 1159 }), make({ id: "silver", metal: "silver" })];
  it("lists the same metal and weight, cheapest first, with the difference", () => {
    expect(similarProducts(bar, products).map((s) => [s.product.id, s.delta])).toEqual([
      ["cheaper", -5],
      ["dearer", 19],
    ]);
  });
  it("finds other sizes of the same mint's product", () => {
    const maple = make({ id: "maple", type: "coin", mint: "RCM" });
    const family = [maple, make({ id: "half", type: "coin", mint: "RCM", weightGrams: 15.55 }), make({ id: "other", type: "coin", mint: "Perth", weightGrams: 15.55 })];
    expect(sizeSiblings(maple, family).map((p) => p.id)).toEqual(["maple", "half"]);
    expect(sizeSiblings(bar, products)).toEqual([]);
  });
  it("labels weights in ounces where they are ounces", () => {
    expect([31.1, 15.55, 7.78, 3.11, 100, 1000].map(weightLabel)).toEqual(["1 oz", "1/2 oz", "1/4 oz", "1/10 oz", "100 g", "1 kg"]);
  });
});

describe("rangeTiles and popularPicks", () => {
  const products = [make({ id: "bar" }), make({ id: "coin", type: "coin", sellPrice: 811 }), make({ id: "ag", metal: "silver", sellPrice: 61 }), make({ id: "gone", metal: "silver", sellPrice: 10, availability: "unavailable" })];
  it("counts each range and its lowest price, without unavailable products", () => {
    const tiles = Object.fromEntries(rangeTiles(products).map((t) => [t.key, [t.count, t.from]]));
    expect(tiles).toEqual({ "gold-coins": [1, 811], "gold-bars": [1, 3414], silver: [1, 61], pgm: [0, null] });
  });
  it("picks in-stock, priced products in the given order", () => {
    expect(popularPicks([...products].reverse(), 2).map((p) => p.id)).toEqual(["ag", "coin"]);
  });
});

describe("range tile caption", () => {
  it("shows only the from-price, or the product count while prices are hidden", () => {
    expect(en.store.ranges.meta(17, "€144")).toBe("from €144");
    expect(en.store.ranges.meta(17, null)).toBe("17 products");
  });
});

describe("biggerBarSwap", () => {
  const bar = (id: string, weightGrams: number, sellPrice: number | null, over: Partial<StoreProduct> = {}): StoreProduct => ({
    id, slug: id, sku: id, name: id, metal: "gold", type: "bar", weightGrams, mint: "Acme", purity: "999.9", sellPrice,
    pricePerGram: null, availability: "in-stock", branches: ["DU"], ...over,
  });
  const small = bar("10g", 10, 1000);

  it("offers the bar of the same weight that saves the most, from the served prices", () => {
    const all = [small, bar("20g", 20, 1990), bar("50g", 50, 4900)];
    expect(biggerBarSwap(small, 5, all)).toMatchObject({ count: 5, saving: 100, bar: { id: "50g" } });
    expect(biggerBarSwap(small, 4, all)).toMatchObject({ count: 2, saving: 10 });
    expect(biggerBarSwap(small, 1, all)).toBeNull();
  });

  it("says nothing when the larger bar is not like for like, not cheaper, or cannot be had", () => {
    for (const other of [
      bar("x", 50, 5000),
      bar("x", 50, null),
      bar("x", 50, 4000, { mint: "Other" }),
      bar("x", 50, 4000, { metal: "silver" }),
      bar("x", 50, 4000, { type: "coin" }),
      bar("x", 50, 4000, { purity: "999" }),
      bar("x", 50, 4000, { availability: "supplier-order" }),
      bar("x", 55, 4000),
    ])
      expect(biggerBarSwap(small, 5, [small, other])).toBeNull();
  });
});
