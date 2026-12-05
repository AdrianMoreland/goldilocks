import { useState } from "react";
import { Link } from "react-router";

import { en } from "../i18n/en";
import { shop } from "../i18n/shop";
import { formatShortDate } from "../lib/dates";
import { formatEuro, formatEuroCents, formatWeight } from "../lib/format";
import { earliestReady, premiumOverSpot, sizeSiblings, weightLabel } from "../lib/insights";
import { productPath } from "../lib/product-path";
import type { StoreProduct, TickerPrice } from "../lib/store-types";
import { BuyControl } from "./buy-control";
import { ProductImage } from "./product-image";
import { StockBadge } from "./stock-badge";

export interface ProductCardProps {
  product: StoreProduct;
  /** The catalogue, to find the other weights of the same line. Left out, the card has no weight chips. */
  products?: readonly StoreProduct[];
  /** Spot prices, for the premium over spot. Left out, the premium is not shown. */
  spot?: readonly TickerPrice[];
  /** Read after hydration; null hides the ready date so the prerender matches. */
  now?: Date | null;
  onAdded?: (product: StoreProduct) => void;
}

export const specLine = (product: StoreProduct) => [formatWeight(product.weightGrams), product.purity, product.mint].filter(Boolean).join(" · ");

/** "+5.9%" for the premium over spot. */
export const formatPremium = (pct: number) => `${pct > 0 ? "+" : pct < 0 ? "−" : ""}${Math.abs(pct).toFixed(1)}%`;

/** Short mint names for the spec cell. */
export const shortMint = (mint: string) => mint.replace(/^The /, "").replace(/ (Mint|Refinery)$/, "");

/** Three cells that line up from row to row: weight, fineness, mint (or type when there is no mint). */
export function SpecCells({ product, className = "" }: { product: StoreProduct; className?: string }) {
  const cells: [string, string][] = [
    [en.product.weight, formatWeight(product.weightGrams)],
    [en.product.fineness, product.purity ?? en.none],
    product.mint ? [en.product.mint, shortMint(product.mint)] : [en.product.type, en.product.typeTag[product.type]],
  ];
  return (
    <dl className={`grid grid-cols-3 gap-x-3 ${className}`}>
      {cells.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-muted-foreground text-[0.6875rem] tracking-wider uppercase">{label}</dt>
          <dd className="truncate text-sm font-medium tabular-nums" title={value}>
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * One product as a swatch card: a tinted photo stage, name and price, weight chips for the other sizes of the same
 * coin or bar, and one Add button with the price on it that becomes a stepper once the product is in the cart.
 */
export function ProductCard({ product, products, spot, now = null, onAdded }: ProductCardProps) {
  const family = products ? sizeSiblings(product, [...products]) : [];
  const [chosenId, setChosenId] = useState(product.id);
  const current = family.find((p) => p.id === chosenId) ?? product;
  const premium = spot ? premiumOverSpot(current, spot) : null;
  const ready = now ? earliestReady(current, now) : null;
  const href = productPath(current);

  return (
    <article className="bg-card text-card-foreground flex w-full flex-col overflow-hidden rounded-2xl border shadow-xs">
      <Link to={href} tabIndex={-1} aria-hidden="true" className="bg-gold-soft/60 relative block h-48 overflow-hidden motion-safe:transition-colors">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(55%_65%_at_50%_45%,rgb(255_255_255/0.55),transparent)] dark:bg-[radial-gradient(55%_65%_at_50%_45%,rgb(255_255_255/0.07),transparent)]" />
        <ProductImage src={current.imageUrl} alt="" className="relative h-full p-5" />
        <span className="bg-background/85 absolute top-3 left-3 rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold">{en.product.typeTag[current.type]}</span>
        {current.lowStock && <span className="bg-warning text-warning-text absolute top-3 right-3 rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold">{en.product.lastFew}</span>}
      </Link>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base leading-tight">
              <Link to={href} className="hover:text-gold-text focus-visible:ring-ring/50 rounded-sm focus-visible:ring-[3px] focus-visible:outline-hidden">
                {current.name}
              </Link>
            </h3>
            <p className="text-muted-foreground mt-0.5 text-xs">{[current.purity, current.mint && shortMint(current.mint)].filter(Boolean).join(" · ")}</p>
          </div>
          {current.sellPrice !== null ? <span className="text-base font-semibold whitespace-nowrap tabular-nums">{formatEuro(current.sellPrice)}</span> : <span className="text-muted-foreground text-xs">{en.product.priceUnavailable}</span>}
        </div>
        <p className="text-muted-foreground mt-1.5 flex flex-wrap items-center gap-x-2 text-xs tabular-nums">
          {current.pricePerGram !== null && (
            <span>
              {formatEuroCents(current.pricePerGram)} {en.product.perGram}
            </span>
          )}
          {premium !== null && <span title={en.product.overSpotHint}>{en.product.overSpot(formatPremium(premium))}</span>}
        </p>

        {family.length > 1 && (
          <fieldset className="mt-4">
            <legend className="text-muted-foreground mb-2 text-xs">
              {shop.card.weight} <span className="text-foreground font-medium">{weightLabel(current.weightGrams)}</span>
            </legend>
            <div className="flex flex-wrap gap-1.5">
              {family.map((p) => {
                const on = p.id === current.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setChosenId(p.id)}
                    className={`focus-visible:ring-ring/50 h-9 min-w-11 rounded-lg border px-2.5 text-xs font-medium tabular-nums motion-safe:transition-colors focus-visible:ring-[3px] focus-visible:outline-hidden ${on ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-accent"} ${p.availability === "unavailable" && !on ? "text-muted-foreground line-through" : ""}`}
                  >
                    {weightLabel(p.weightGrams)}
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <StockBadge product={current} />
          {ready && <span className="text-muted-foreground text-xs tabular-nums">{en.product.readyOn(formatShortDate(ready))}</span>}
        </div>
        <div className="mt-auto pt-4">
          <BuyControl product={current} layout="pill" onAdded={onAdded} />
        </div>
      </div>
    </article>
  );
}
