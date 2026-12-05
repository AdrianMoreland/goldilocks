import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import sample from "./data/catalog.sample.json";
import routes from "./routes";

type Entry = { path?: string; index?: boolean; children?: Entry[] };

const sitePaths = (entries: readonly Entry[]): string[] =>
  entries.flatMap((e) => [...(e.index ? ["/"] : e.path ? [`/${e.path.replace(/^\/|\/$/g, "")}/`] : []), ...sitePaths(e.children ?? [])]);

const paths = sitePaths(routes as unknown as Entry[]);

const redirects = readFileSync(fileURLToPath(new URL("../public/_redirects", import.meta.url)), "utf8")
  .split("\n")
  .filter((l) => l.trim() && !l.startsWith("#"))
  .map((l) => l.trim().split(/\s+/));

describe("route table", () => {
  it("has no two routes on the same path", () => {
    expect(new Set(paths).size).toBe(paths.length);
  });
});

describe("_redirects", () => {
  it("uses only 301 or 302", () => {
    for (const r of redirects) expect(["301", "302"]).toContain(r[2]);
  });

  it("never redirects a path the site still serves", () => {
    const live = new Set(paths);
    expect(redirects.filter(([from]) => live.has(from))).toEqual([]);
  });

  it("sends every redirect to a page the site serves", () => {
    const live = new Set(paths);
    expect(redirects.filter(([, to]) => !live.has(to!.split("?")[0]!))).toEqual([]);
  });

  it("sends an old product page only to a product page the shop has", () => {
    const slugs = new Set((sample as { products: { slug: string }[] }).products.map((p) => p.slug));
    const linked = redirects.flatMap(([, to]) => {
      const slug = /^\/buy\/(?:gold|silver|platinum-palladium)\/([^/]+)\/$/.exec(to!)?.[1];
      return slug && slug !== "bars" && slug !== "coins" ? [slug] : [];
    });
    expect(linked.length).toBeGreaterThan(0);
    expect(linked.filter((s) => !slugs.has(s))).toEqual([]);
  });

  it("serves a page for every product in the catalogue", () => {
    const live = new Set(paths);
    const missing = (sample as { products: { slug: string; metal: string }[] }).products.filter((p) => !live.has(`/buy/${/platinum|palladium/i.test(p.metal) ? "platinum-palladium" : p.metal.toLowerCase()}/${p.slug}/`));
    expect(missing).toEqual([]);
  });

  it("lists each old path once", () => {
    const from = redirects.map(([f]) => f);
    expect(new Set(from).size).toBe(from.length);
  });
});
