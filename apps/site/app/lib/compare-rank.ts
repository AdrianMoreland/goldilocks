import { premiumPerGram } from "./insights";
import type { Metal, StoreProduct, TickerPrice } from "./store-types";

/**
 * The comparison is ranked on measures the catalogue really has, never on invented scores:
 *  - premium over spot, euro per gram (lower is better);
 *  - VAT status (gold is VAT-free; silver carries VAT when collected; other metals are not stated, so no bar);
 *  - stock (in stock beats a supplier order).
 * Weight is shown as a bar for size but is not a "better" measure, so it never wins.
 * A bar is the ratio to the best product picked (1 = the best), or the plain share of the heaviest for weight.
 */
export type DimensionKey = "premium" | "weight" | "vat" | "stock";
export type VatStatus = "free" | "applies" | "unknown";

export const vatStatus = (metal: Metal): VatStatus => (metal === "gold" ? "free" : metal === "silver" ? "applies" : "unknown");

export interface Dimension {
  key: DimensionKey;
  /** 0 to 1 bar length; null for no bar (value not stated). */
  fill: number | null;
  /** Best on this measure among the products picked (never set when every product ties). */
  best: boolean;
  /** Counts toward "best on n of m". */
  ranked: boolean;
}

export interface RankedProduct {
  product: StoreProduct;
  rank: number;
  wins: number;
  /** How many ranked measures have a clear winner. */
  of: number;
  premiumPerGram: number | null;
  dimensions: Dimension[];
}

const fillsFor = (products: StoreProduct[], spot: readonly TickerPrice[]) => {
  const premiums = products.map((p) => premiumPerGram(p, spot));
  const known = premiums.flatMap((v) => (v === null ? [] : [v]));
  const lowest = known.length ? Math.min(...known) : null;
  const heaviest = Math.max(...products.map((p) => p.weightGrams));
  return products.map((p, i) => {
    const v = premiums[i]!;
    const premium = v === null || lowest === null ? null : lowest <= 0 || v <= 0 ? (v === lowest ? 1 : 0) : Math.min(1, lowest / v);
    const vat = vatStatus(p.metal);
    return {
      premium,
      weight: heaviest > 0 ? p.weightGrams / heaviest : 0,
      vat: vat === "unknown" ? null : vat === "free" ? 1 : 0,
      stock: p.availability === "in-stock" ? 1 : 0,
    } satisfies Record<DimensionKey, number | null>;
  });
};

export function rankProducts(products: StoreProduct[], spot: readonly TickerPrice[]): RankedProduct[] {
  const fills = fillsFor(products, spot);
  const ranked: DimensionKey[] = ["premium", "vat", "stock"];
  const winner = (key: DimensionKey, i: number) => {
    const all = fills.map((f) => f[key]).filter((v): v is number => v !== null);
    const mine = fills[i]![key];
    return mine !== null && all.length > 1 && Math.max(...all) > Math.min(...all) && mine === Math.max(...all);
  };
  const decided = ranked.filter((key) => products.some((_, i) => winner(key, i))).length;
  const rows = products.map((product, i): RankedProduct => {
    const dimensions = (["premium", "weight", "vat", "stock"] as const).map((key): Dimension => ({ key, fill: fills[i]![key], best: ranked.includes(key) && winner(key, i), ranked: ranked.includes(key) }));
    return { product, rank: 0, wins: dimensions.filter((d) => d.best).length, of: decided, premiumPerGram: premiumPerGram(product, spot), dimensions };
  });
  return rows
    .sort((a, b) => b.wins - a.wins || (a.premiumPerGram ?? Infinity) - (b.premiumPerGram ?? Infinity) || (a.product.sellPrice ?? Infinity) - (b.product.sellPrice ?? Infinity) || a.product.name.localeCompare(b.product.name))
    .map((row, i) => ({ ...row, rank: i + 1 }));
}
