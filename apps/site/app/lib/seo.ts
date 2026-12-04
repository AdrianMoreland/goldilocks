import { SITE_URL } from "../config/facts";

const BRAND = "Merrion Gold";

export interface SeoInput {
  /** The page title without the brand; "| Merrion Gold" is added. */
  title: string;
  /** One or two sentences, ideally 70 to 160 characters. */
  description: string;
  /** The page's own path, such as "/sell-gold/". Used for the canonical link and og:url. */
  path: string;
  /** Absolute or site-relative image for social cards. */
  image?: string;
  /** Keep the page out of search results (cart, checkout). */
  noindex?: boolean;
}

export type MetaDescriptor = { title: string } | { name: string; content: string } | { property: string; content: string } | { tagName: "link"; rel: string; href: string };

/** "/buy/gold" and "buy/gold/" both become "/buy/gold/"; the home page stays "/". */
export function normalisePath(path: string): string {
  const clean = path.split(/[?#]/)[0]!.trim();
  const withLead = clean.startsWith("/") ? clean : `/${clean}`;
  return withLead.endsWith("/") ? withLead : `${withLead}/`;
}

export const canonicalUrl = (path: string) => `${SITE_URL}${normalisePath(path)}`;

export function pageTitle(title: string): string {
  const t = title.trim();
  return t.toLowerCase().includes(BRAND.toLowerCase()) ? t : `${t} | ${BRAND}`;
}

/** Builds the `meta` export of a route. Every route uses it, so each page has a title, description and canonical link. */
export function buildMeta(input: SeoInput): MetaDescriptor[] {
  const title = pageTitle(input.title);
  const description = input.description.trim().replace(/\s+/g, " ");
  if (!input.title.trim()) throw new Error("buildMeta: a page needs a title");
  if (!description) throw new Error("buildMeta: a page needs a description");
  const url = canonicalUrl(input.path);
  const image = input.image ? (input.image.startsWith("http") ? input.image : `${SITE_URL}${input.image}`) : null;
  return [
    { title },
    { name: "description", content: description },
    { tagName: "link", rel: "canonical", href: url },
    ...(input.noindex ? [{ name: "robots", content: "noindex" }] : []),
    { property: "og:type", content: "website" },
    { property: "og:site_name", content: BRAND },
    { property: "og:locale", content: "en_IE" },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:url", content: url },
    ...(image ? [{ property: "og:image", content: image }] : []),
    { name: "twitter:card", content: image ? "summary_large_image" : "summary" },
  ];
}
