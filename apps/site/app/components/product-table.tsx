import { Link } from "react-router";

import { en } from "../i18n/en";
import { formatEuro, formatEuroCents, formatWeight } from "../lib/format";
import type { SortKey } from "../lib/filters";
import { premiumOverSpot } from "../lib/insights";
import { productPath } from "../lib/product-path";
import type { StoreProduct, TickerPrice } from "../lib/store-types";
import { formatPremium } from "./product-card";
import { BuyControl } from "./buy-control";
import { ProductImage } from "./product-image";
import { StockBadge } from "./stock-badge";

export interface ProductTableProps {
  products: StoreProduct[];
  sort: SortKey;
  onAdded?: (product: StoreProduct) => void;
  spot?: readonly TickerPrice[];
  /** Ids ticked for comparison, and the toggle. Without them the tick column is not shown. */
  compare?: string[];
  onCompare?: (product: StoreProduct, on: boolean) => void;
  compareLimit?: number;
}

const typeLabel = (p: StoreProduct) => (p.type === "coin" ? "Coin" : "Bar");
const th = "text-muted-foreground px-3 py-2.5 text-left text-xs font-semibold tracking-wide uppercase";

/** The price board: one row per product, for comparing many at once. On a phone the row folds to name, stock and price. */
export function ProductTable({ products, sort, onAdded, spot, compare, onCompare, compareLimit = 3 }: ProductTableProps) {
  const full = compare !== undefined && compare.length >= compareLimit;
  const sorted = (key: SortKey) => (sort === key ? "ascending" : undefined);
  return (
    <div className="bg-card overflow-x-auto rounded-2xl border">
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">{en.store.title}</caption>
        <thead className="bg-muted/50 border-b">
          <tr>
            {onCompare && (
              <th scope="col" className={`${th} w-10 pr-0 pl-4`}>
                <span className="sr-only">{en.store.compare.column}</span>
              </th>
            )}
            <th scope="col" className={`${th} ${onCompare ? "pl-2" : "pl-4"}`}>
              {en.store.table.product}
            </th>
            <th scope="col" className={`${th} hidden lg:table-cell`}>
              {en.store.table.fineness}
            </th>
            <th scope="col" className={`${th} hidden md:table-cell`}>
              {en.store.table.availability}
            </th>
            {spot && (
              <th scope="col" className={`${th} hidden text-right xl:table-cell`}>
                {en.store.compare.overSpot}
              </th>
            )}
            <th scope="col" className={`${th} hidden text-right sm:table-cell`} aria-sort={sorted("per-gram")}>
              {en.store.table.perGram}
              {sort === "per-gram" && <span aria-hidden="true"> ↑</span>}
            </th>
            <th scope="col" className={`${th} hidden text-right sm:table-cell`} aria-sort={sort === "price-asc" ? "ascending" : sort === "price-desc" ? "descending" : undefined}>
              {en.store.table.price}
            </th>
            <th scope="col" className={`${th} pr-4 text-right`}>
              <span className="sr-only">{en.store.table.add}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {products.map((p) => {
            const ticked = compare?.includes(p.id) ?? false;
            const premium = spot ? premiumOverSpot(p, spot) : null;
            return (
            <tr key={p.id} className={`border-b last:border-b-0 ${ticked ? "bg-secondary/70 shadow-[inset_3px_0_0_var(--gold)]" : "hover:bg-muted/40"}`}>
              {onCompare && (
                <td className="py-0 pr-0 pl-2 align-middle">
                  <label className="flex size-11 cursor-pointer items-center justify-center">
                    <input
                      type="checkbox"
                      checked={ticked}
                      disabled={!ticked && full}
                      title={!ticked && full ? en.store.compare.limit : undefined}
                      onChange={(e) => onCompare(p, e.target.checked)}
                      aria-label={en.store.compare.pick(p.name)}
                      className="size-4 accent-[var(--gold)] disabled:opacity-40"
                    />
                  </label>
                </td>
              )}
              <td className={`py-2.5 pr-3 align-middle sm:py-3 ${onCompare ? "pl-2" : "pl-4"}`}>
                <div className="flex items-center gap-3">
                  <ProductImage src={p.imageUrl} alt="" className="hidden size-11 shrink-0 sm:flex" />
                  <div className="min-w-0">
                    <Link to={productPath(p)} className="hover:text-gold-text focus-visible:ring-ring/50 tap rounded-sm text-left leading-snug font-semibold focus-visible:ring-[3px] focus-visible:outline-hidden">
                      {p.name}
                    </Link>
                    <p className="text-muted-foreground text-xs sm:text-[0.8125rem]">{[typeLabel(p), formatWeight(p.weightGrams), p.mint].filter(Boolean).join(" · ")}</p>
                    <p className="text-price-text mt-0.5 text-sm font-bold tabular-nums sm:hidden">{p.sellPrice !== null ? formatEuro(p.sellPrice) : en.none}</p>
                    <StockBadge product={p} className="mt-1 md:hidden" />
                  </div>
                </div>
              </td>
              <td className="text-muted-foreground hidden px-3 tabular-nums lg:table-cell">{p.purity ?? en.none}</td>
              <td className="hidden px-3 md:table-cell">
                <StockBadge product={p} />
              </td>
              {spot && <td className="text-muted-foreground hidden px-3 text-right tabular-nums xl:table-cell">{premium !== null ? formatPremium(premium) : en.none}</td>}
              <td className="text-muted-foreground hidden px-3 text-right tabular-nums sm:table-cell">{p.pricePerGram !== null ? formatEuroCents(p.pricePerGram) : en.none}</td>
              <td className="hidden px-3 text-right font-bold whitespace-nowrap tabular-nums sm:table-cell">
                <span className="text-price-text text-[0.9375rem]">{p.sellPrice !== null ? formatEuro(p.sellPrice) : en.none}</span>
              </td>
              <td className="py-2 pr-3 pl-1 text-right sm:pr-4">
                <div className="flex justify-end">
                  <BuyControl product={p} layout="row" onAdded={onAdded} />
                </div>
              </td>
            </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
