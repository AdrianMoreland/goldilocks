import sample from "../data/catalog.sample.json";
import type { Metal, ProductType } from "./store-types";

/**
 * One page per catalogue product: /buy/<category>/<product-slug>/. The category segment is the shop category the product
 * sits in (platinum and palladium share one, as on the category pages); the slug is the catalogue slug.
 */
export const productCategory = (metal: Metal): string => (metal === "platinum" || metal === "palladium" ? "platinum-palladium" : metal);

export const productPath = (product: { slug: string; metal: Metal }): string => `/buy/${productCategory(product.metal)}/${product.slug}/`;

/** The category page a product belongs to, for breadcrumbs: /buy/gold/bars/. */
export const productListPath = (product: { metal: Metal; type: ProductType }): string => `/buy/${productCategory(product.metal)}/${product.type === "bar" ? "bars" : "coins"}/`;

export interface ProductPageEntry {
  slug: string;
  metal: Metal;
  name: string;
}

/** The products with a prerendered page: the recorded catalogue. A product added later is served by the same route module once routes are rebuilt. */
export const PRODUCT_PAGES: readonly ProductPageEntry[] = (sample as { products: { slug: string; metal: string; name: string }[] }).products.map((p) => ({ slug: p.slug, metal: p.metal.toLowerCase() as Metal, name: p.name }));

/** The route file path segment for the route config: "/buy/gold/gold-1oz-pamp-bar/" becomes "buy/gold/gold-1oz-pamp-bar". */
export const productRoutePath = (product: { slug: string; metal: Metal }) => productPath(product).replace(/^\/|\/$/g, "");

/** The slug of a product page path, or undefined when the path is not one. */
export function productSlugFromPath(pathname: string): string | undefined {
  const m = /^\/buy\/(gold|silver|platinum-palladium|copper)\/([^/]+)\/?$/.exec(pathname);
  const slug = m?.[2];
  return slug && slug !== "bars" && slug !== "coins" ? slug : undefined;
}
