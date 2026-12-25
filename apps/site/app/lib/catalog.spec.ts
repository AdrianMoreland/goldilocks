import { describe, expect, it, vi } from "vitest";

import sample from "../data/catalog.sample.json";
import { asStale, fetchCatalog, loadingCatalog, requestFreshPrices, savedCatalog, toCatalog, type PublicCatalog } from "./catalog";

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

  it("keeps the last prices when the catalogue is stale", () => {
    const catalog = toCatalog({ ...raw, stale: true });
    expect(catalog.state).toBe("stale");
    expect(catalog.products.map((p) => p.sellPrice)).toEqual(raw.products.map((p) => p.sellPrice));
  });

  it("carries the shop text of a product that has one", () => {
    const products = [{ ...raw.products[0]!, shopDescription: "A bar." }, raw.products[1]!];
    expect(toCatalog({ ...raw, products }).products.map((p) => p.shopDescription)).toEqual(["A bar.", undefined]);
  });

  it("falls back to no image for a slug without one", () => {
    expect(toCatalog(raw).products.every((p) => p.imageUrl === undefined || p.imageUrl.endsWith(".webp"))).toBe(true);
  });
});

describe("branch stock", () => {
  it("holds only in-stock products at branches, by code, never counts", () => {
    const { products } = toCatalog(raw);
    expect(products.filter((p) => p.availability !== "in-stock").every((p) => p.branches.length === 0)).toBe(true);
    expect(products.filter((p) => p.availability === "in-stock").every((p) => p.branches.length >= 1 && p.branches.length <= 3)).toBe(true);
    expect(products.flatMap((p) => p.branches).every((c) => ["DU", "BL", "CO"].includes(c))).toBe(true);
  });

  it("prefers branches sent by the API over the sample", () => {
    const first = { ...raw.products.find((p) => p.availability === "in-stock")!, branches: ["CO" as const] };
    expect(toCatalog({ ...raw, products: [first] }).products[0]!.branches).toEqual(["CO"]);
  });
});

describe("live catalogue", () => {
  const live = {
    ...raw,
    spot: raw.spot.map((s) => ({ ...s, history24h: [s.eurPerOz - 5, s.eurPerOz] })),
    products: raw.products.map((p, i) => ({ ...p, branches: i === 0 ? ["DU"] : [], lowStock: i === 0, availability: i === 0 ? ("in-stock" as const) : p.availability })),
  };
  const respond = (body: unknown, ok = true) => (async () => ({ ok, status: ok ? 200 : 503, json: async () => body })) as unknown as typeof fetch;

  it("reads GET /public/catalog and uses its branches, low-stock flags and history", async () => {
    const catalog = await fetchCatalog(respond(live), "https://api.example.ie");
    expect(catalog.products[0]).toMatchObject({ branches: ["DU"], lowStock: true });
    expect(catalog.spot[0]!.history).toEqual(live.spot[0]!.history24h);
  });

  it("rejects a response that breaks the contract or fails", async () => {
    await expect(fetchCatalog(respond({ ...live, products: [{ id: "x" }] }), "https://api.example.ie")).rejects.toThrow();
    await expect(fetchCatalog(respond(live, false), "https://api.example.ie")).rejects.toThrow("503");
  });

  it("asks for fresh prices with a POST and says whether they came back live", async () => {
    const calls: [string, RequestInit | undefined][] = [];
    const fetcher = (async (url: string, init?: RequestInit) => {
      calls.push([url, init]);
      return { ok: true, status: 200, json: async () => live };
    }) as unknown as typeof fetch;
    expect(await requestFreshPrices(fetcher, "https://api.example.ie")).toBe(!live.stale);
    expect(calls[0]![0]).toBe("https://api.example.ie/public/catalog/refresh");
    expect(calls[0]![1]!.method).toBe("POST");
    expect(await requestFreshPrices(respond({ ...live, stale: true }), "https://api.example.ie")).toBe(false);
    expect(await requestFreshPrices(respond(live, false), "https://api.example.ie")).toBe(false);
    expect(await requestFreshPrices(respond(live), "")).toBe(false);
  });

  it("uses the recorded sample without an API URL", async () => {
    const catalog = await fetchCatalog(respond({}), "");
    expect(catalog.products).toHaveLength(raw.products.length);
  });

  it("shows no prices while loading, and the last prices once stale", () => {
    expect(loadingCatalog().products.every((p) => p.sellPrice === null)).toBe(true);
    expect(loadingCatalog().loading).toBe(true);
    const live = toCatalog(raw);
    const stale = asStale(live);
    expect(stale.state).toBe("stale");
    expect(stale.products.map((p) => p.sellPrice)).toEqual(live.products.map((p) => p.sellPrice));
  });

  it("reads back the last catalogue this browser saved, marked stale", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
    expect(savedCatalog()).toBeNull();
    store.set("merrion.catalog.v1", JSON.stringify(toCatalog(raw)));
    const saved = savedCatalog();
    expect(saved?.state).toBe("stale");
    expect(saved?.products[0]?.sellPrice).toBe(raw.products[0]!.sellPrice);
    store.set("merrion.catalog.v1", "not json");
    expect(savedCatalog()).toBeNull();
    vi.unstubAllGlobals();
  });
});
