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
