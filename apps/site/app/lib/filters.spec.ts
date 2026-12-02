import { describe, expect, it } from "vitest";

import { applyFilters, boundsOf, compareRecommended, emptyFilters, featuredGroup, matchesSearch, mintsOf, parseQuery, sortProducts, toSearchParams } from "./filters";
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
  branches: ["DU"],
  ...over,
});

const products = [
  make({ id: "silver-coin", metal: "silver", type: "coin", weightGrams: 31, mint: "Perth Mint", sellPrice: 50, pricePerGram: 1.6, branches: ["CO"] }),
  make({ id: "gold-bar-10", weightGrams: 10, sellPrice: 1300, pricePerGram: 130 }),
  make({ id: "gold-coin-31", type: "coin", weightGrams: 31.1, mint: "The Royal Mint", sellPrice: 3800, pricePerGram: 122, availability: "supplier-order", branches: [] }),
  make({ id: "gold-bar-100", weightGrams: 100, sellPrice: null, pricePerGram: null, availability: "unavailable", branches: [] }),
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

  it("keeps to products in stock at the Collect from branch", () => {
    expect(ids(applyFilters(products, { ...emptyFilters(), branch: "CO" }))).toEqual(["silver-coin"]);
    expect(ids(applyFilters(products, { ...emptyFilters(), branch: "DU" }))).toEqual(["gold-bar-10"]);
    expect(applyFilters(products, { ...emptyFilters(), branch: "BL" })).toEqual([]);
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

  it("recommended puts the best sellers first, then the rest by price per gram", () => {
    expect(ids(sortProducts(products, "recommended"))).toEqual(["gold-coin-31", "gold-bar-100", "silver-coin", "gold-bar-10"]);
  });

  it("does not mutate its input", () => {
    const before = ids(products);
    sortProducts(products, "price-desc");
    expect(ids(products)).toEqual(before);
  });
});

describe("compareRecommended", () => {
  const oz = 31.1;
  const catalogue = [
    make({ id: "gold-5g-bar", weightGrams: 5, pricePerGram: 118 }),
    make({ id: "silver-1kg-bar", metal: "silver", weightGrams: 1000, pricePerGram: 1.75 }),
    make({ id: "gold-1kg-bar", weightGrams: 1000, pricePerGram: 106.8 }),
    make({ id: "platinum-1oz-coin", metal: "platinum", type: "coin", weightGrams: oz, pricePerGram: 52 }),
    make({ id: "gold-100g-bar", weightGrams: 100, pricePerGram: 108.9 }),
    make({ id: "silver-1oz-coin", metal: "silver", type: "coin", weightGrams: oz, pricePerGram: 1.9 }),
    make({ id: "palladium-1oz-bar", metal: "palladium", weightGrams: oz, pricePerGram: 36 }),
    make({ id: "gold-1oz-coin-b", type: "coin", weightGrams: oz, pricePerGram: 110.4 }),
    make({ id: "gold-1oz-coin-a", type: "coin", weightGrams: oz, pricePerGram: 109.6 }),
    make({ id: "gold-50g-bar", weightGrams: 50, pricePerGram: 110 }),
    make({ id: "silver-15kg-bar", metal: "silver", weightGrams: 15000, pricePerGram: 1.29 }),
    make({ id: "gold-1oz-bar", weightGrams: 31.1035, pricePerGram: 109.8 }),
    make({ id: "gold-2oz-coin", type: "coin", weightGrams: 62.2, pricePerGram: null }),
    make({ id: "gold-31g-bar", weightGrams: 31.25, pricePerGram: 100 }),
  ];

  it("orders 1 oz bars, 1 oz coins, 50 g, 100 g and 1 kg bars first, metals in order inside each group", () => {
    expect(ids([...catalogue].sort(compareRecommended))).toEqual([
      "gold-1oz-bar",
      "palladium-1oz-bar",
      "gold-1oz-coin-a",
      "gold-1oz-coin-b",
      "silver-1oz-coin",
      "platinum-1oz-coin",
      "gold-50g-bar",
      "gold-100g-bar",
      "gold-1kg-bar",
      "silver-1kg-bar",
      // Everything else by price per gram, low to high, unpriced last.
      "silver-15kg-bar",
      "gold-31g-bar",
      "gold-5g-bar",
      "gold-2oz-coin",
    ]);
  });

  it("treats 1 oz as 31.1035 g within 0.1 g", () => {
    expect(featuredGroup({ type: "bar", weightGrams: 31.1 })).toBe(0);
    expect(featuredGroup({ type: "coin", weightGrams: 31.2 })).toBe(1);
    expect(featuredGroup({ type: "coin", weightGrams: 31.25 })).toBe(5);
    expect(featuredGroup({ type: "coin", weightGrams: 50 })).toBe(5);
  });

  it("gives the same order whatever order the catalogue arrives in", () => {
    const sorted = ids([...catalogue].sort(compareRecommended));
    expect(ids([...catalogue].reverse().sort(compareRecommended))).toEqual(sorted);
  });
});

describe("matchesSearch", () => {
  const coin = make({ id: "c", name: "1 oz Gold Krugerrand Coin", type: "coin", weightGrams: 31.1, mint: "Rand Refinery" });
  const bar = make({ id: "b", name: "100 g Silver Bar", metal: "silver", weightGrams: 100, mint: null });
  const half = make({ id: "h", name: "1/2 oz Gold Coin", type: "coin", weightGrams: 15.55 });

  it("matches name, mint, metal and type words, in any case", () => {
    expect(matchesSearch(coin, "krugerrand")).toBe(true);
    expect(matchesSearch(coin, "rand refinery")).toBe(true);
    expect(matchesSearch(coin, "GOLD coins")).toBe(true);
    expect(matchesSearch(coin, "silver")).toBe(false);
  });

  it("matches weights written as 1 oz, 100 g, 100g, 1/2 oz", () => {
    expect(matchesSearch(coin, "1 oz coin")).toBe(true);
    expect(matchesSearch(bar, "1 oz")).toBe(false);
    expect(matchesSearch(bar, "100 g")).toBe(true);
    expect(matchesSearch(bar, "100g bar")).toBe(true);
    expect(matchesSearch(bar, "0.1 kg")).toBe(true);
    expect(matchesSearch(half, "1/2 oz")).toBe(true);
    expect(matchesSearch(coin, "1/2 oz")).toBe(false);
  });

  it("matches everything for an empty query", () => {
    expect(matchesSearch(bar, "   ")).toBe(true);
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
      filters: { search: "1 oz", metals: ["gold", "silver"] as const, types: ["coin"] as const, branch: "CO" as const, mints: ["PAMP"], availability: ["in-stock"] as const, weight: [5, 100] as [number, number], price: [100, 5000] as [number, number] },
      sort: "price-desc" as const,
      view: "table" as const,
    };
    const q = { ...query, filters: { ...query.filters, metals: [...query.filters.metals], types: [...query.filters.types], availability: [...query.filters.availability] } };
    expect(parseQuery(toSearchParams(q))).toEqual(q);
  });

  it("leaves defaults out of the URL", () => {
    expect(toSearchParams({ filters: emptyFilters(), sort: "recommended", view: "grid" }).toString()).toBe("");
  });

  it("ignores unknown values and malformed ranges", () => {
    const q = parseQuery(new URLSearchParams("metal=gold,copper&type=ring&sort=banana&view=list&collect=BC&price=abc&weight=20-5"));
    expect(q.filters.metals).toEqual(["gold"]);
    expect(q.filters.types).toEqual([]);
    expect(q.sort).toBe("recommended");
    expect(q.filters.branch).toBeNull();
    expect(q.view).toBe("grid");
    expect(q.filters.price).toBeNull();
    expect(q.filters.weight).toEqual([5, 20]);
  });
});
