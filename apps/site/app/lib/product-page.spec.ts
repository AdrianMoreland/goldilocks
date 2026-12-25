import { describe, expect, it } from "vitest";

import { toCatalog, type PublicCatalog } from "./catalog";
import { productJsonLd, productMeta, productPageState, productTitle } from "./product-page";

const product = { name: "1 oz Gold Bar", sku: "GOLD-1OZ-BAR", metal: "gold", type: "bar", weightGrams: 31.1, mint: null, imageUrl: "/products/gold-1oz-bar.webp" } as const;

describe("productMeta", () => {
  it("builds the title and a description from catalogue facts", () => {
    const meta = productMeta(product);
    expect(meta).toContainEqual({ title: "1 oz Gold Bar | Merrion Gold" });
    expect(meta).toContainEqual({ name: "description", content: "1 oz Gold Bar: 31.1 g of gold. See the price, price per gram and availability at Merrion Gold." });
    expect(meta).toContainEqual({ property: "og:image", content: "/products/gold-1oz-bar.webp" });
  });

  it("does not call a product the build did not know about missing", () => {
    expect(productMeta(undefined)).toEqual([{ title: "Product | Merrion Gold" }]);
  });
});

describe("productPageState", () => {
  it("says missing only once the API's catalogue has arrived without the product", () => {
    expect(productPageState({ loading: true }, false)).toBe("loading");
    expect(productPageState({ unconfirmed: true }, false)).toBe("unavailable");
    expect(productPageState({}, false)).toBe("missing");
    expect(productPageState({ unconfirmed: true }, true)).toBe("found");
    expect(productTitle("unavailable")).toBe("Product | Merrion Gold");
    expect(productTitle("missing")).toBe("Product not found | Merrion Gold");
    expect(productTitle("found", "1 oz Gold Bar")).toBe("1 oz Gold Bar | Merrion Gold");
  });
});

describe("productJsonLd", () => {
  it("carries no price, leaves out what is unknown and cannot close its script tag", () => {
    const json = productJsonLd({ ...product, name: "</script><b>" });
    expect(json).not.toContain("</script>");
    const data = JSON.parse(json);
    expect(data).toMatchObject({ "@type": "Product", sku: "GOLD-1OZ-BAR", name: "</script><b>" });
    expect(data).not.toHaveProperty("offers");
    expect(data).not.toHaveProperty("brand");
    expect(data).not.toHaveProperty("additionalProperty");
  });

  it("states fineness only when the catalogue does, never the worked-out one", () => {
    const raw = { id: 1, slug: "gold-1oz-bar", sku: "GOLD-1OZ-BAR", name: "1oz Gold Bar", metal: "GOLD", category: "BAR", weightGrams: 31.1, mint: null, availability: "in-stock", sellPrice: 1, pricePerGram: 1 } as const;
    const catalogue = (extra: { purity?: string }): PublicCatalog => ({ asOf: "2026-12-01T00:00:00.000Z", stale: false, spot: [], products: [{ ...raw, ...extra }] });
    const [guessed] = toCatalog(catalogue({})).products;
    expect(guessed!.purity).toBe("999.9");
    expect(guessed!.statedPurity).toBeUndefined();
    const [stated] = toCatalog(catalogue({ purity: "999.9" })).products;
    expect(JSON.parse(productJsonLd(stated!)).additionalProperty.value).toBe("999.9");
  });
});
