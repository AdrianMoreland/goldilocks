import { useSyncExternalStore } from "react";
import { z } from "zod";

import type { StoreProduct } from "./store-types";

export const CART_STORAGE_KEY = "mg-cart-v1";
export const MAX_LINE_QUANTITY = 99;

const lineSchema = z.object({
  productId: z.string(),
  slug: z.string(),
  name: z.string(),
  quantity: z.number().int().min(1).max(MAX_LINE_QUANTITY),
});
const cartSchema = z.array(lineSchema);

/** A cart line holds identity only. Prices are always read from the current catalogue, never stored. */
export type CartLine = z.infer<typeof lineSchema>;

const clampQuantity = (n: number) => Math.min(MAX_LINE_QUANTITY, Math.max(1, Math.round(n)));

// Pure operations, each returning a new cart.
export function addLine(lines: CartLine[], product: Pick<StoreProduct, "id" | "slug" | "name">, quantity: number): CartLine[] {
  const existing = lines.find((l) => l.productId === product.id);
  if (existing) return lines.map((l) => (l === existing ? { ...l, quantity: clampQuantity(l.quantity + quantity) } : l));
  return [...lines, { productId: product.id, slug: product.slug, name: product.name, quantity: clampQuantity(quantity) }];
}

export const setLineQuantity = (lines: CartLine[], productId: string, quantity: number): CartLine[] =>
  lines.map((l) => (l.productId === productId ? { ...l, quantity: clampQuantity(quantity) } : l));

export const removeLine = (lines: CartLine[], productId: string): CartLine[] => lines.filter((l) => l.productId !== productId);

export const cartItemCount = (lines: CartLine[]): number => lines.reduce((sum, l) => sum + l.quantity, 0);

export interface PricedLine {
  line: CartLine;
  /** Undefined when the product is no longer in the catalogue. */
  product: StoreProduct | undefined;
  unitPrice: number | null;
  lineTotal: number | null;
}

export interface PricedCart {
  lines: PricedLine[];
  /** Null when any line has no price (stale prices or a product that left the catalogue). */
  total: number | null;
}

/** Money is held to the cent, so sums of many lines never drift by a floating-point fraction. */
const toCents = (value: number) => Math.round(value * 100) / 100;

export function priceCart(lines: CartLine[], products: StoreProduct[]): PricedCart {
  const byId = new Map(products.map((p) => [p.id, p]));
  const priced = lines.map((line): PricedLine => {
    const product = byId.get(line.productId);
    const unitPrice = product?.availability === "unavailable" ? null : (product?.sellPrice ?? null);
    return { line, product, unitPrice, lineTotal: unitPrice === null ? null : toCents(unitPrice * line.quantity) };
  });
  const total = priced.length > 0 && priced.every((p) => p.lineTotal !== null) ? toCents(priced.reduce((sum, p) => sum + (p.lineTotal ?? 0), 0)) : null;
  return { lines: priced, total };
}

export function parseStoredCart(raw: string | null): CartLine[] {
  if (!raw) return [];
  try {
    const parsed = cartSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

// The store: one array in localStorage, shared by every component through useSyncExternalStore.
const EMPTY: CartLine[] = [];
let snapshot: CartLine[] = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    snapshot = parseStoredCart(window.localStorage.getItem(CART_STORAGE_KEY));
  } catch {
    snapshot = EMPTY;
  }
  // Another tab changed the cart.
  window.addEventListener("storage", (event) => {
    if (event.key !== CART_STORAGE_KEY) return;
    snapshot = parseStoredCart(event.newValue);
    listeners.forEach((l) => l());
  });
}

function commit(next: CartLine[]) {
  snapshot = next.length ? next : EMPTY;
  try {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Storage blocked or full: the cart still works for this page view.
  }
  listeners.forEach((l) => l());
}

export const cartStore = {
  getSnapshot(): CartLine[] {
    load();
    return snapshot;
  },
  subscribe(listener: () => void) {
    load();
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  add: (product: Pick<StoreProduct, "id" | "slug" | "name">, quantity = 1) => commit(addLine(cartStore.getSnapshot(), product, quantity)),
  setQuantity: (productId: string, quantity: number) => commit(setLineQuantity(cartStore.getSnapshot(), productId, quantity)),
  remove: (productId: string) => commit(removeLine(cartStore.getSnapshot(), productId)),
  clear: () => commit(EMPTY),
  /** Test helper: forget the in-memory copy so the next read reloads from storage. */
  reset() {
    loaded = false;
    snapshot = EMPTY;
  },
};

export function useCart() {
  const lines = useSyncExternalStore(cartStore.subscribe, cartStore.getSnapshot, () => EMPTY);
  return { lines, count: cartItemCount(lines), ...cartStore };
}
