import { en } from "../i18n/en";
import { formatShortDate } from "../lib/dates";
import { formatEuro, formatEuroCents, formatWeight } from "../lib/format";
import { earliestReady, premiumOverSpot } from "../lib/insights";
import type { StoreProduct, TickerPrice } from "../lib/store-types";
import { BuyControl } from "./buy-control";
import { ProductImage } from "./product-image";
import { StockBadge } from "./stock-badge";

export interface ProductCardProps {
  product: StoreProduct;
  /** Spot prices, for the premium over spot. Left out, the premium is not shown. */
  spot?: readonly TickerPrice[];
  /** Read after hydration; null hides the ready date so the prerender matches. */
  now?: Date | null;
  onDetails?: (product: StoreProduct) => void;
  onAdded?: (product: StoreProduct) => void;
}

export const specLine = (product: StoreProduct) => [formatWeight(product.weightGrams), product.purity, product.mint].filter(Boolean).join(" · ");

/** "+5.9%" for the premium over spot. */
export const formatPremium = (pct: number) => `${pct > 0 ? "+" : pct < 0 ? "−" : ""}${Math.abs(pct).toFixed(1)}%`;

/** Short mint names for the spec cell. */
const shortMint = (mint: string) => mint.replace(/^The /, "").replace(/ (Mint|Refinery)$/, "");

/** Three cells that line up from card to card: weight, fineness, mint (or type when there is no mint). */
export function SpecCells({ product }: { product: StoreProduct }) {
  const cells: [string, string][] = [
    [en.product.weight, formatWeight(product.weightGrams)],
    [en.product.fineness, product.purity ?? en.none],
    product.mint ? [en.product.mint, shortMint(product.mint)] : [en.product.type, en.product.typeTag[product.type]],
  ];
  return (
    <dl className="grid grid-cols-3 divide-x rounded-md border text-xs">
      {cells.map(([label, value]) => (
        <div key={label} className="min-w-0 px-2 py-1.5">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="truncate font-semibold tabular-nums" title={value}>
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** One product in the store grid: image, branch stock and ready date, specs, price with premium, and Add to cart. */
export function ProductCard({ product, spot, now = null, onDetails, onAdded }: ProductCardProps) {
  const { sellPrice, pricePerGram } = product;
  const premium = spot ? premiumOverSpot(product, spot) : null;
  const ready = now ? earliestReady(product, now) : null;

  return (
    <article className="bg-card text-card-foreground hover:border-gold/60 flex w-full flex-col overflow-hidden rounded-lg border transition-colors">
      <button type="button" onClick={() => onDetails?.(product)} className="bg-muted/40 dark:bg-muted/30 focus-visible:ring-ring/50 relative border-b focus-visible:ring-[3px] focus-visible:outline-hidden focus-visible:ring-inset" tabIndex={-1} aria-hidden="true">
        <ProductImage src={product.imageUrl} alt="" className="h-44 p-4" />
        <span className="bg-background/85 absolute top-2.5 left-2.5 rounded-sm px-1.5 py-0.5 text-[0.6875rem] font-semibold">{en.product.typeTag[product.type]}</span>
        {product.lowStock && <span className="bg-warning text-warning-text absolute top-2.5 right-2.5 rounded-sm px-1.5 py-0.5 text-[0.6875rem] font-semibold">{en.product.lastFew}</span>}
      </button>
      <div className="flex flex-1 flex-col gap-2.5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <StockBadge product={product} />
          {ready && <span className="text-muted-foreground text-xs tabular-nums">{en.product.readyOn(formatShortDate(ready))}</span>}
        </div>
        <h3 className="text-lg leading-snug">
          <button type="button" onClick={() => onDetails?.(product)} className="hover:text-gold-text focus-visible:ring-ring/50 rounded-sm text-left focus-visible:ring-[3px] focus-visible:outline-hidden">
            {product.name}
            <span className="sr-only">: {en.product.details}</span>
          </button>
        </h3>
        <SpecCells product={product} />
        <div className="mt-auto flex flex-wrap items-baseline gap-x-2 gap-y-0.5 pt-1">
          {sellPrice !== null ? (
            <>
              <span className="text-price-text text-2xl font-bold tabular-nums">{formatEuro(sellPrice)}</span>
              {pricePerGram !== null && (
                <span className="text-muted-foreground text-[0.8125rem] tabular-nums">
                  {formatEuroCents(pricePerGram)} {en.product.perGram}
                </span>
              )}
              {premium !== null && (
                <span className="text-muted-foreground ml-auto text-xs tabular-nums" title={en.product.overSpotHint}>
                  {en.product.overSpot(formatPremium(premium))}
                </span>
              )}
            </>
          ) : (
            <span className="text-muted-foreground text-sm">{en.product.priceUnavailable}</span>
          )}
        </div>
        <div className="pt-1">
          <BuyControl product={product} onAdded={onAdded} />
        </div>
      </div>
    </article>
  );
}
