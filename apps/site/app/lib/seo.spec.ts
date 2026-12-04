import { describe, expect, it } from "vitest";

import { buildMeta, canonicalUrl, normalisePath, pageTitle } from "./seo";

const find = (meta: ReturnType<typeof buildMeta>, key: "name" | "property", value: string) => meta.find((m) => key in m && (m as Record<string, string>)[key] === value) as { content: string } | undefined;

describe("normalisePath", () => {
  it("adds the leading and trailing slash and drops the query", () => {
    expect(normalisePath("buy/gold")).toBe("/buy/gold/");
    expect(normalisePath("/buy/gold/?metal=gold")).toBe("/buy/gold/");
    expect(normalisePath("/")).toBe("/");
  });
});

describe("pageTitle", () => {
  it("adds the brand once", () => {
    expect(pageTitle("Sell gold")).toBe("Sell gold | Merrion Gold");
    expect(pageTitle("Merrion Gold: buy bullion")).toBe("Merrion Gold: buy bullion");
  });
});

describe("buildMeta", () => {
  const meta = buildMeta({ title: "Sell gold", description: "  Sell   gold in Dublin. ", path: "sell-gold" });
  it("has a title, a description and a canonical link", () => {
    expect(meta[0]).toEqual({ title: "Sell gold | Merrion Gold" });
    expect(find(meta, "name", "description")?.content).toBe("Sell gold in Dublin.");
    expect(meta).toContainEqual({ tagName: "link", rel: "canonical", href: "https://merrion.gold/sell-gold/" });
  });
  it("has Open Graph tags that match the page", () => {
    expect(find(meta, "property", "og:title")?.content).toBe("Sell gold | Merrion Gold");
    expect(find(meta, "property", "og:url")?.content).toBe(canonicalUrl("/sell-gold/"));
    expect(find(meta, "property", "og:description")?.content).toBe("Sell gold in Dublin.");
  });
  it("adds an image and noindex only when asked", () => {
    expect(find(meta, "property", "og:image")).toBeUndefined();
    expect(find(meta, "name", "robots")).toBeUndefined();
    const withImage = buildMeta({ title: "A", description: "B", path: "/", image: "/og.png", noindex: true });
    expect(find(withImage, "property", "og:image")?.content).toBe("https://merrion.gold/og.png");
    expect(find(withImage, "name", "robots")?.content).toBe("noindex");
  });
  it("refuses a page without a title or description", () => {
    expect(() => buildMeta({ title: " ", description: "x", path: "/" })).toThrow();
    expect(() => buildMeta({ title: "x", description: " ", path: "/" })).toThrow();
  });
});
