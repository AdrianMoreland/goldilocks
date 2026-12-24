import { describe, expect, it } from "vitest";

import { productJsonLd, productMeta } from "./product-page";

const product = { name: "1 oz Gold Bar", sku: "GOLD-1OZ-BAR", metal: "gold", type: "bar", weightGrams: 31.1, mint: null, description: null, imageUrl: "/products/gold-1oz-bar.webp" } as const;

describe("productMeta", () => {
  it("builds the title and a description from catalogue facts", () => {
    const meta = productMeta(product);
    expect(meta).toContainEqual({ title: "1 oz Gold Bar | Merrion Gold" });
    expect(meta).toContainEqual({ name: "description", content: "1 oz Gold Bar: 31.1 g of gold. See the price, price per gram and availability at Merrion Gold." });
    expect(meta).toContainEqual({ property: "og:image", content: "/products/gold-1oz-bar.webp" });
  });

  it("prefers the catalogue description and handles an unknown product", () => {
    expect(productMeta({ ...product, description: "Cast bar" })).toContainEqual({ name: "description", content: "Cast bar" });
    expect(productMeta(undefined)).toEqual([{ title: "Product not found | Merrion Gold" }]);
  });
});

describe("productJsonLd", () => {
  it("carries no price, leaves out what is unknown and cannot close its script tag", () => {
    const json = productJsonLd({ ...product, description: "</script><b>" });
    expect(json).not.toContain("</script>");
    const data = JSON.parse(json);
    expect(data).toMatchObject({ "@type": "Product", sku: "GOLD-1OZ-BAR", description: "</script><b>" });
    expect(data).not.toHaveProperty("offers");
    expect(data).not.toHaveProperty("brand");
  });
});
