import { formatWeight } from "./format";
import { en } from "../i18n/en";
import type { StoreProduct } from "./store-types";

type SeoProduct = Pick<StoreProduct, "name" | "sku" | "metal" | "type" | "weightGrams" | "mint" | "statedPurity" | "imageUrl">;

export type ProductPageState = "found" | "loading" | "unavailable" | "missing";

/** "missing" only when the API's catalogue has arrived without the product. */
export function productPageState(catalog: { loading?: boolean; unconfirmed?: boolean }, found: boolean): ProductPageState {
  if (found) return "found";
  if (catalog.loading) return "loading";
  return catalog.unconfirmed ? "unavailable" : "missing";
}

/** The browser tab's title once the page runs; a product added after the last build has no name until data arrives. */
export function productTitle(state: ProductPageState, name?: string): string {
  if (name) return en.productPage.metaTitle(name);
  return en.productPage.metaTitle(state === "missing" ? en.productPage.notFound : en.productPage.fallbackTitle);
}

/** Title, description and social tags of a product page, from catalogue facts only. No price: prices are live. */
export function productMeta(product: SeoProduct | undefined) {
  if (!product) return [{ title: productTitle("loading") }];
  const title = en.productPage.metaTitle(product.name);
  const description = en.productPage.metaDescription(product.name, formatWeight(product.weightGrams), en.filters.metals[product.metal].toLowerCase());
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
 * schema.org Product data as a JSON string that is safe inside a script tag. No offer (prices are live and indicative),
 * and fineness only when the catalogue states it.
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
    ...(product.statedPurity ? { additionalProperty: { "@type": "PropertyValue", name: en.product.fineness, value: product.statedPurity } } : {}),
    ...(product.imageUrl ? { image: product.imageUrl } : {}),
  }).replace(/</g, "\\u003c");
}
