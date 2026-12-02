import { describe, expect, it } from "vitest";

import sample from "../data/catalog.sample.json";
import { toCatalog, type PublicCatalog } from "./catalog";

const raw = sample as PublicCatalog;

describe("toCatalog", () => {
  it("maps the contract to store shapes", () => {
    const catalog = toCatalog(raw);
    expect(catalog.state).toBe("live");
    expect(catalog.products).toHaveLength(raw.products.length);
    const first = catalog.products[0]!;
    expect(first.id).toBe(String(raw.products[0]!.id));
    expect(first.metal).toBe("gold");
    expect(first.type).toBe("bar");
    expect(catalog.spot.map((s) => s.metal)).toEqual(["gold", "silver", "platinum", "palladium"]);
  });

  it("hides every price when the catalogue is stale", () => {
    const catalog = toCatalog({ ...raw, stale: true });
    expect(catalog.state).toBe("stale");
    expect(catalog.products.every((p) => p.sellPrice === null && p.pricePerGram === null)).toBe(true);
  });

  it("falls back to no image for a slug without one", () => {
    expect(toCatalog(raw).products.every((p) => p.imageUrl === undefined || p.imageUrl.endsWith(".webp"))).toBe(true);
  });
});

describe("branch stock", () => {
  it("holds only in-stock products at branches, by code, never counts", () => {
    const { products } = toCatalog(raw);
    expect(products.filter((p) => p.availability !== "in-stock").every((p) => p.branches.length === 0)).toBe(true);
    expect(products.filter((p) => p.availability === "in-stock").every((p) => p.branches.length >= 1 && p.branches.length <= 3)).toBe(true);
    expect(products.flatMap((p) => p.branches).every((c) => ["DU", "BL", "CO"].includes(c))).toBe(true);
  });

  it("prefers branches sent by the API over the sample", () => {
    const first = { ...raw.products.find((p) => p.availability === "in-stock")!, branches: ["CO" as const] };
    expect(toCatalog({ ...raw, products: [first] }).products[0]!.branches).toEqual(["CO"]);
  });
});
