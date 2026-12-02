import { describe, expect, it } from "vitest";

import { applyFilters, boundsOf, emptyFilters, mintsOf, parseQuery, sortProducts, toSearchParams } from "./filters";
import type { StoreProduct } from "./store-types";

const make = (over: Partial<StoreProduct> & { id: string }): StoreProduct => ({
  slug: over.id,
  sku: over.id,
  name: over.id,
  metal: "gold",
  type: "bar",
  weightGrams: 10,
  mint: "PAMP",
  sellPrice: 1000,
  pricePerGram: 100,
  availability: "in-stock",
  ...over,
});

const products = [
  make({ id: "silver-coin", metal: "silver", type: "coin", weightGrams: 31, mint: "Perth Mint", sellPrice: 50, pricePerGram: 1.6 }),
  make({ id: "gold-bar-10", weightGrams: 10, sellPrice: 1300, pricePerGram: 130 }),
  make({ id: "gold-coin-31", type: "coin", weightGrams: 31.1, mint: "The Royal Mint", sellPrice: 3800, pricePerGram: 122, availability: "supplier-order" }),
  make({ id: "gold-bar-100", weightGrams: 100, sellPrice: null, pricePerGram: null, availability: "unavailable" }),
];
const ids = (list: StoreProduct[]) => list.map((p) => p.id);

describe("applyFilters", () => {
  it("returns everything with no filters", () => {
    expect(applyFilters(products, emptyFilters())).toHaveLength(4);
  });

  it("combines groups with AND and values within a group with OR", () => {
    expect(ids(applyFilters(products, { ...emptyFilters(), metals: ["gold"], types: ["bar"] }))).toEqual(["gold-bar-10", "gold-bar-100"]);
    expect(ids(applyFilters(products, { ...emptyFilters(), metals: ["gold", "silver"], types: ["coin"] }))).toEqual(["silver-coin", "gold-coin-31"]);
  });

  it("filters by mint, availability, weight and price ranges (inclusive)", () => {
    expect(ids(applyFilters(products, { ...emptyFilters(), mints: ["Perth Mint"] }))).toEqual(["silver-coin"]);
    expect(ids(applyFilters(products, { ...emptyFilters(), availability: ["supplier-order", "unavailable"] }))).toEqual(["gold-coin-31", "gold-bar-100"]);
    expect(ids(applyFilters(products, { ...emptyFilters(), weight: [10, 31] }))).toEqual(["silver-coin", "gold-bar-10"]);
    expect(ids(applyFilters(products, { ...emptyFilters(), price: [50, 1300] }))).toEqual(["silver-coin", "gold-bar-10"]);
  });

  it("hides unpriced products when a price range is set", () => {
    expect(ids(applyFilters(products, { ...emptyFilters(), price: [0, 100000] }))).not.toContain("gold-bar-100");
  });
});

describe("sortProducts", () => {
  it("sorts by price both ways with unpriced products last", () => {
    expect(ids(sortProducts(products, "price-asc"))).toEqual(["silver-coin", "gold-bar-10", "gold-coin-31", "gold-bar-100"]);
    expect(ids(sortProducts(products, "price-desc"))).toEqual(["gold-coin-31", "gold-bar-10", "silver-coin", "gold-bar-100"]);
  });

  it("sorts by price per gram and by weight", () => {
    expect(ids(sortProducts(products, "per-gram"))).toEqual(["silver-coin", "gold-coin-31", "gold-bar-10", "gold-bar-100"]);
    expect(ids(sortProducts(products, "weight"))).toEqual(["gold-bar-10", "silver-coin", "gold-coin-31", "gold-bar-100"]);
  });

  it("featured groups by metal, gold first, keeping catalogue order", () => {
    expect(ids(sortProducts(products, "featured"))).toEqual(["gold-bar-10", "gold-coin-31", "gold-bar-100", "silver-coin"]);
  });

  it("does not mutate its input", () => {
    const before = ids(products);
    sortProducts(products, "price-desc");
    expect(ids(products)).toEqual(before);
  });
});

describe("catalogue extents", () => {
  it("derives slider bounds and the mint list", () => {
    expect(boundsOf(products)).toEqual({ weight: [10, 100], price: [50, 3800] });
    expect(mintsOf(products)).toEqual(["PAMP", "Perth Mint", "The Royal Mint"]);
  });
});

describe("URL search params", () => {
  it("round-trips a full query", () => {
    const query = {
      filters: { metals: ["gold", "silver"] as const, types: ["coin"] as const, mints: ["PAMP"], availability: ["in-stock"] as const, weight: [5, 100] as [number, number], price: [100, 5000] as [number, number] },
      sort: "price-desc" as const,
      view: "list" as const,
    };
    const q = { ...query, filters: { ...query.filters, metals: [...query.filters.metals], types: [...query.filters.types], availability: [...query.filters.availability] } };
    expect(parseQuery(toSearchParams(q))).toEqual(q);
  });

  it("leaves defaults out of the URL", () => {
    expect(toSearchParams({ filters: emptyFilters(), sort: "featured", view: "grid" }).toString()).toBe("");
  });

  it("ignores unknown values and malformed ranges", () => {
    const q = parseQuery(new URLSearchParams("metal=gold,copper&type=ring&sort=banana&view=table&price=abc&weight=20-5"));
    expect(q.filters.metals).toEqual(["gold"]);
    expect(q.filters.types).toEqual([]);
    expect(q.sort).toBe("featured");
    expect(q.view).toBe("grid");
    expect(q.filters.price).toBeNull();
    expect(q.filters.weight).toEqual([5, 20]);
  });
});
