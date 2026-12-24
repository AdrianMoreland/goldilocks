import { formatWeight } from "./format";
import { en } from "../i18n/en";
import type { StoreProduct } from "./store-types";

type SeoProduct = Pick<StoreProduct, "name" | "sku" | "metal" | "type" | "weightGrams" | "mint" | "description" | "imageUrl">;

/** Title, description and social tags of a product page, from catalogue facts only. No price: prices are live. */
export function productMeta(product: SeoProduct | undefined) {
  if (!product) return [{ title: en.productPage.metaTitle(en.productPage.notFound) }];
  const title = en.productPage.metaTitle(product.name);
  const description = product.description || en.productPage.metaDescription(product.name, formatWeight(product.weightGrams), en.filters.metals[product.metal].toLowerCase());
  return [
    { title },
    { name: "description", content: description },
    { property: "og:type", content: "product" },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    ...(product.imageUrl ? [{ property: "og:image", content: product.imageUrl }] : []),
  ];
}

/**
 * schema.org Product data as a JSON string that is safe inside a script tag. No offer (prices are live and indicative)
 * and no fineness (the catalogue does not carry it yet).
 */
export function productJsonLd(product: SeoProduct): string {
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    sku: product.sku,
    category: en.product.typeTag[product.type],
    material: en.filters.metals[product.metal],
    weight: { "@type": "QuantitativeValue", value: product.weightGrams, unitCode: "GRM" },
    ...(product.mint ? { brand: { "@type": "Brand", name: product.mint } } : {}),
    ...(product.description ? { description: product.description } : {}),
    ...(product.imageUrl ? { image: product.imageUrl } : {}),
  }).replace(/</g, "\\u003c");
}
