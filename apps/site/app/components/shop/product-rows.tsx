import { Link } from "react-router";

import { en } from "../../i18n/en";
import { shop } from "../../i18n/shop";
import { formatEuro } from "../../lib/format";
import { premiumOverSpot, productStory } from "../../lib/insights";
import { productPath } from "../../lib/product-path";
import type { StoreProduct, TickerPrice } from "../../lib/store-types";
import { BuyControl } from "../buy-control";
import { formatPremium, SpecCells } from "../product-card";
import { ProductImage } from "../product-image";
import { StockBadge } from "../stock-badge";

export interface ProductRowsProps {
  products: StoreProduct[];
  spot?: readonly TickerPrice[];
  onAdded?: (product: StoreProduct) => void;
  /** Ids ticked for comparison, and the toggle. Without them there is no tick. */
  compare?: string[];
  onCompare?: (product: StoreProduct, on: boolean) => void;
  compareLimit?: number;
}

/**
 * The product listing (ReUI product-grid-4): numbered rows, each with the photo, price, a short line about the product
 * and three specs (weight, fineness, mint). Two columns on wide screens, one on a phone.
 */
export function ProductRows({ products, spot, onAdded, compare, onCompare, compareLimit = 3 }: ProductRowsProps) {
  const full = compare !== undefined && compare.length >= compareLimit;
  return (
    <ol aria-label={shop.rows.label} className="grid gap-x-10 gap-y-9 lg:grid-cols-2">
      {products.map((p, i) => {
        const ticked = compare?.includes(p.id) ?? false;
        const premium = spot ? premiumOverSpot(p, spot) : null;
        const href = productPath(p);
        return (
          <li key={p.id} className="min-w-0">
            <div className="text-muted-foreground flex items-center gap-3 font-mono text-xs">
              <span className="tabular-nums">{shop.rows.number(i + 1)}</span>
              <span aria-hidden="true" className="bg-hairline h-px flex-1" />
              <span className="tracking-[0.18em] uppercase">
                {en.filters.metals[p.metal]} {en.product.typeTag[p.type]}
              </span>
            </div>
            <div className="mt-3 flex gap-4 sm:gap-5">
              <Link to={href} tabIndex={-1} aria-hidden="true" className="bg-gold-soft/60 relative block size-28 shrink-0 overflow-hidden rounded-xl sm:size-44">
                <ProductImage src={p.imageUrl} alt="" className="size-full p-3 sm:p-4" />
                {p.lowStock && <span className="bg-warning text-warning-text absolute top-2 left-2 rounded-full px-2 py-0.5 text-[0.625rem] font-semibold">{en.product.lastFew}</span>}
              </Link>
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-base leading-snug sm:text-lg">
                    <Link to={href} className="hover:text-gold-text focus-visible:ring-ring/50 tap rounded-sm focus-visible:ring-[3px] focus-visible:outline-hidden">
                      {p.name}
                    </Link>
                  </h3>
                  <span className="font-semibold whitespace-nowrap tabular-nums sm:text-lg">{p.sellPrice !== null ? formatEuro(p.sellPrice) : en.none}</span>
                </div>
                <p className="text-muted-foreground mt-1.5 line-clamp-2 text-sm leading-6">
                  {productStory(p)}
                  {premium !== null && <span className="tabular-nums"> {en.product.overSpot(formatPremium(premium))}.</span>}
                </p>
                <SpecCells product={p} className="border-hairline mt-auto hidden border-t pt-3 sm:grid" />
              </div>
            </div>
            <SpecCells product={p} className="border-hairline mt-3 border-t pt-3 sm:hidden" />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <div className="flex items-center gap-3">
                {onCompare && (
                  <label className="flex min-h-11 cursor-pointer items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={ticked}
                      disabled={!ticked && full}
                      title={!ticked && full ? en.store.compare.limit : undefined}
                      onChange={(e) => onCompare(p, e.target.checked)}
                      aria-label={en.store.compare.pick(p.name)}
                      className="size-5 accent-[var(--gold)] disabled:opacity-40"
                    />
                    <span className="text-muted-foreground">{en.store.compare.column}</span>
                  </label>
                )}
                <StockBadge product={p} />
              </div>
              <BuyControl product={p} layout="row" onAdded={onAdded} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}
