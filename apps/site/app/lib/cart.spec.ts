import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { addLine, canCheckOut, cartItemCount, cartStore, CART_STORAGE_KEY, parseStoredCart, priceCart, removeLine, setLineQuantity } from "./cart";
import type { StoreProduct } from "./store-types";

const product = (id: string, sellPrice: number | null, availability: StoreProduct["availability"] = "in-stock"): StoreProduct => ({
  id,
  slug: `p-${id}`,
  sku: `SKU-${id}`,
  name: `Product ${id}`,
  metal: "gold",
  type: "bar",
  weightGrams: 10,
  mint: null,
  sellPrice,
  pricePerGram: sellPrice === null ? null : sellPrice / 10,
  availability,
  branches: availability === "in-stock" ? ["DU"] : [],
});

describe("cart operations", () => {
  it("adds a new line and merges a repeated product", () => {
    let lines = addLine([], product("1", 100), 1);
    lines = addLine(lines, product("1", 100), 2);
    lines = addLine(lines, product("2", 50), 1);
    expect(lines.map((l) => [l.productId, l.quantity])).toEqual([["1", 3], ["2", 1]]);
    expect(cartItemCount(lines)).toBe(4);
  });

  it("caps a quantity at 99 and never goes below 1", () => {
    const lines = addLine([], product("1", 100), 98);
    expect(addLine(lines, product("1", 100), 5)[0]?.quantity).toBe(99);
    expect(setLineQuantity(lines, "1", 0)[0]?.quantity).toBe(1);
  });

  it("sets and removes a line without mutating the input", () => {
    const lines = addLine([], product("1", 100), 1);
    const changed = setLineQuantity(lines, "1", 4);
    expect(lines[0]?.quantity).toBe(1);
    expect(changed[0]?.quantity).toBe(4);
    expect(removeLine(changed, "1")).toEqual([]);
  });
});

describe("priceCart", () => {
  it("prices lines from the current catalogue and totals them", () => {
    const lines = addLine(addLine([], product("1", 100), 2), product("2", 50), 1);
    const priced = priceCart(lines, [product("1", 120), product("2", 50)]);
    expect(priced.lines.map((l) => l.lineTotal)).toEqual([240, 50]);
    expect(priced.total).toBe(290);
  });

  it("has no total while any price is missing (stale, unavailable or removed from the catalogue)", () => {
    const lines = addLine(addLine([], product("1", 100), 1), product("2", 50), 1);
    expect(priceCart(lines, [product("1", null), product("2", 50)]).total).toBeNull();
    expect(priceCart(lines, [product("1", 100), product("2", 50, "unavailable")]).total).toBeNull();
    expect(priceCart(lines, [product("1", 100)]).total).toBeNull();
  });

  it("has no total for an empty cart", () => {
    expect(priceCart([], []).total).toBeNull();
  });
});

describe("parseStoredCart", () => {
  it("returns an empty cart for missing, corrupt or invalid data", () => {
    expect(parseStoredCart(null)).toEqual([]);
    expect(parseStoredCart("not json")).toEqual([]);
    expect(parseStoredCart(JSON.stringify([{ productId: "1", quantity: 0 }]))).toEqual([]);
  });
});

describe("cart store", () => {
  let data: Record<string, string>;
  beforeEach(() => {
    data = {};
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (k: string) => data[k] ?? null,
        setItem: (k: string, v: string) => void (data[k] = v),
      },
      addEventListener: () => undefined,
    });
    cartStore.reset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("persists every change to localStorage", () => {
    cartStore.add(product("1", 100), 2);
    expect(JSON.parse(data[CART_STORAGE_KEY] ?? "[]")).toEqual([{ productId: "1", slug: "p-1", name: "Product 1", quantity: 2 }]);
    cartStore.setQuantity("1", 5);
    expect(cartStore.getSnapshot()[0]?.quantity).toBe(5);
    cartStore.remove("1");
    expect(JSON.parse(data[CART_STORAGE_KEY] ?? "")).toEqual([]);
  });

  it("restores the cart from localStorage", () => {
    data[CART_STORAGE_KEY] = JSON.stringify([{ productId: "7", slug: "p-7", name: "Product 7", quantity: 3 }]);
    expect(cartStore.getSnapshot()).toHaveLength(1);
    expect(cartStore.getSnapshot()[0]?.quantity).toBe(3);
  });

  it("notifies subscribers", () => {
    const listener = vi.fn();
    const off = cartStore.subscribe(listener);
    cartStore.add(product("1", 100));
    cartStore.clear();
    off();
    cartStore.add(product("1", 100));
    expect(listener).toHaveBeenCalledTimes(2);
  });
});

describe("priceCart rounding", () => {
  it("rounds line totals and the total to the cent", () => {
    const lines = addLine(addLine([], product("1", 0.1), 3), product("2", 0.2), 1);
    const priced = priceCart(lines, [product("1", 0.1), product("2", 0.2)]);
    expect(priced.lines.map((l) => l.lineTotal)).toEqual([0.3, 0.2]);
    expect(priced.total).toBe(0.5);
  });
});

describe("canCheckOut", () => {
  it("needs a price on every line and prices that are not delayed", () => {
    expect(canCheckOut({ total: 100 }, "live")).toBe(true);
    expect(canCheckOut({ total: 100 }, "stale")).toBe(false);
    expect(canCheckOut({ total: null }, "live")).toBe(false);
  });
});
