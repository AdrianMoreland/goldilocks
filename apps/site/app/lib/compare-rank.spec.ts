import { describe, expect, it } from "vitest";

import { rankProducts, vatStatus } from "./compare-rank";
import { premiumPerGram, relatedProducts } from "./insights";
import { productListPath, productPath, productSlugFromPath } from "./product-path";
import type { StoreProduct, TickerPrice } from "./store-types";

const spot: TickerPrice[] = [
  { metal: "gold", label: "Gold", price: 3110.35, changePercent: 0 },
  { metal: "silver", label: "Silver", price: 31.1035, changePercent: 0 },
];

const make = (over: Partial<StoreProduct>): StoreProduct => ({
  id: "1",
  slug: "gold-1oz-a-bar",
  sku: "A",
  name: "1 oz A",
  metal: "gold",
  type: "bar",
  weightGrams: 31.1035,
  mint: "A",
  sellPrice: 3300,
  pricePerGram: 106.1,
  availability: "in-stock",
  branches: ["DU"],
  ...over,
});

describe("premiumPerGram", () => {
  it("is the price per gram above spot per gram", () => {
    // spot is 100 euro a gram; 1 oz at 3300 costs 106.1 a gram
    expect(premiumPerGram(make({}), spot)).toBe(6.1);
  });
  it("is null without a price", () => {
    expect(premiumPerGram(make({ sellPrice: null }), spot)).toBeNull();
  });
});

describe("rankProducts", () => {
  const cheap = make({ id: "1", name: "Cheap", sellPrice: 3200 });
  const dear = make({ id: "2", name: "Dear", sellPrice: 3400, availability: "supplier-order", branches: [] });
  it("ranks the lower premium that is also in stock first", () => {
    const [first, second] = rankProducts([dear, cheap], spot);
    expect(first!.product.name).toBe("Cheap");
    expect(first!.rank).toBe(1);
    expect(second!.rank).toBe(2);
    expect(first!.wins).toBe(2);
    expect(second!.wins).toBe(0);
  });
  it("scales the premium bar to the best product", () => {
    const rows = rankProducts([cheap, dear], spot);
    const bar = (name: string) => rows.find((r) => r.product.name === name)!.dimensions.find((d) => d.key === "premium")!.fill!;
    expect(bar("Cheap")).toBe(1);
    expect(bar("Dear")).toBeLessThan(1);
  });
  it("gives no win and no VAT bar where nothing is stated", () => {
    const pt = make({ id: "3", metal: "platinum" });
    const rows = rankProducts([pt, make({ id: "4", metal: "platinum", sellPrice: 3500 })], spot);
    const vat = rows[0]!.dimensions.find((d) => d.key === "vat")!;
    expect(vat.fill).toBeNull();
    expect(vat.best).toBe(false);
  });
  it("never lets weight win", () => {
    const rows = rankProducts([cheap, make({ id: "5", weightGrams: 100 })], spot);
    expect(rows.flatMap((r) => r.dimensions).find((d) => d.key === "weight")!.best).toBe(false);
  });
});

describe("vatStatus", () => {
  it("states only what the shop states", () => {
    expect([vatStatus("gold"), vatStatus("silver"), vatStatus("platinum"), vatStatus("palladium")]).toEqual(["free", "applies", "unknown", "unknown"]);
  });
});

describe("relatedProducts", () => {
  it("excludes the product and anything unavailable, nearest weight first", () => {
    const me = make({ id: "1" });
    const near = make({ id: "2", name: "Near", weightGrams: 50 });
    const far = make({ id: "3", name: "Far", weightGrams: 1000 });
    const gone = make({ id: "4", name: "Gone", availability: "unavailable" });
    expect(relatedProducts(me, [me, far, gone, near]).map((p) => p.name)).toEqual(["Near", "Far"]);
  });
});

describe("product paths", () => {
  it("puts platinum and palladium in one category", () => {
    expect(productPath({ slug: "x", metal: "palladium" })).toBe("/buy/platinum-palladium/x/");
    expect(productPath({ slug: "gold-1oz-pamp-bar", metal: "gold" })).toBe("/buy/gold/gold-1oz-pamp-bar/");
  });
  it("links back to the category page", () => {
    expect(productListPath({ metal: "silver", type: "coin" })).toBe("/buy/silver/coins/");
  });
  it("reads a slug from a product path but not from a category page", () => {
    expect(productSlugFromPath("/buy/gold/gold-1oz-pamp-bar/")).toBe("gold-1oz-pamp-bar");
    expect(productSlugFromPath("/buy/gold/bars/")).toBeUndefined();
    expect(productSlugFromPath("/buy/gold/")).toBeUndefined();
  });
});
