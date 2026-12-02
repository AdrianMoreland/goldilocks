// product-images.json maps slug -> /products/<slug>.webp. It may arrive after this code, so it is read through a
// glob: a missing file is an empty map, and a missing key means the placeholder.
const files = import.meta.glob<{ default: Record<string, string> }>("../data/product-images.json", { eager: true });
const images: Record<string, string> = Object.values(files)[0]?.default ?? {};

/** The image for a product, or undefined for the muted placeholder. */
export function getProductImageUrl(slug: string): string | undefined {
  return images[slug];
}
