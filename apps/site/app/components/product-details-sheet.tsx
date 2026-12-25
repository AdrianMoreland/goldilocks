import { Link } from "react-router";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@goldilocks/ui/sheet";

import { en } from "../i18n/en";
import type { Catalog } from "../lib/catalog";
import { formatShortDate } from "../lib/dates";
import { formatDublinDateTime, formatEuro, formatEuroCents } from "../lib/format";
import { earliestReady, premiumOverSpot, similarProducts, sizeSiblings, weightLabel } from "../lib/insights";
import type { StoreProduct } from "../lib/store-types";
import { BuyControl } from "./buy-control";
import { formatPremium } from "./product-card";
import { ProductImage } from "./product-image";
import { StockBadge } from "./stock-badge";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b py-2 text-sm last:border-b-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium tabular-nums">{children}</dd>
    </div>
  );
}

export function Cell({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="bg-card min-w-0 px-3 py-2">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="truncate text-sm font-semibold tabular-nums">{children}</dd>
    </div>
  );
}

export interface ProductDetailsSheetProps {
  product: StoreProduct | null;
  catalog: Pick<Catalog, "spot" | "asOf" | "products">;
  now?: Date | null;
  onClose: () => void;
  /** Switches the panel to another product (a weight button or a similar item). */
  onSelect?: (product: StoreProduct) => void;
}

const signedEuro = (delta: number) => (delta === 0 ? "±€0" : `${delta > 0 ? "+" : "−"}${formatEuro(Math.abs(delta))}`);

/**
 * The side panel behind a product: weight buttons for the other sizes of the same coin or bar, price with premium,
 * a grid of specifications, where and when to collect, similar products with the price difference, and the price
 * breakdown folded away.
 */
export function ProductDetailsSheet({ product, catalog, now = null, onClose, onSelect }: ProductDetailsSheetProps) {
  const spot = product ? catalog.spot.find((s) => s.metal === product.metal) : undefined;
  const metalLabel = product ? en.filters.metals[product.metal] : "";
  const sizes = product ? sizeSiblings(product, catalog.products) : [];
  const similar = product ? similarProducts(product, catalog.products) : [];
  const premium = product ? premiumOverSpot(product, catalog.spot) : null;
  const ready = product && now ? earliestReady(product, now) : null;

  return (
    <Sheet open={product !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        {product && (
          <>
            <SheetHeader>
              <SheetTitle className="font-heading text-2xl">{product.name}</SheetTitle>
              <SheetDescription>{en.product.detailsTitle}</SheetDescription>
            </SheetHeader>
            <div className="flex flex-col gap-5 px-4 pb-6">
              <ProductImage src={product.imageUrl} alt={product.name} className="bg-muted/40 h-52 rounded-lg border p-4" />

              {sizes.length > 0 && (
                <fieldset>
                  <legend className="text-muted-foreground mb-2 text-xs font-semibold tracking-widest uppercase">{en.product.weightPicker}</legend>
                  <div className="flex flex-wrap gap-2">
                    {sizes.map((s) => {
                      const current = s.id === product.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          aria-pressed={current}
                          onClick={() => !current && onSelect?.(s)}
                          className={`focus-visible:ring-ring/50 h-9 rounded-md border px-3 text-sm font-semibold tabular-nums focus-visible:ring-[3px] focus-visible:outline-hidden ${current ? "bg-primary text-primary-foreground border-primary" : "hover:border-gold"} ${s.availability === "unavailable" && !current ? "text-muted-foreground" : ""}`}
                        >
                          {weightLabel(s.weightGrams)}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              )}

              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                {product.sellPrice !== null ? (
                  <>
                    <span className="text-price-text text-3xl font-bold tabular-nums">{formatEuro(product.sellPrice)}</span>
                    <span className="text-muted-foreground text-sm tabular-nums">
                      {product.pricePerGram !== null && `${formatEuroCents(product.pricePerGram)} ${en.product.perGram}`}
                      {premium !== null && ` · ${en.product.overSpot(formatPremium(premium))}`}
                    </span>
                  </>
                ) : (
                  <span className="text-muted-foreground">{en.product.priceUnavailable}</span>
                )}
              </div>

              <dl className="bg-border grid grid-cols-2 gap-px overflow-hidden rounded-md border">
                <Cell label={en.product.metal}>{metalLabel}</Cell>
                <Cell label={en.product.type}>{en.product.typeTag[product.type]}</Cell>
                <Cell label={en.product.weight}>{weightLabel(product.weightGrams)}</Cell>
                <Cell label={en.product.fineness}>{product.purity ?? en.none}</Cell>
                {product.mint && <Cell label={en.product.mint}>{product.mint}</Cell>}
                <Cell label={en.product.sku}>
                  <span className="font-mono text-xs">{product.sku}</span>
                </Cell>
              </dl>

              <div className="flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <StockBadge product={product} />
                  {ready && <span className="text-muted-foreground text-xs">{en.product.readyOn(formatShortDate(ready))}</span>}
                  {product.lowStock && <span className="bg-warning text-warning-text rounded-sm px-1.5 py-0.5 text-[0.6875rem] font-semibold">{en.product.lastFew}</span>}
                </div>
                <p className="text-muted-foreground text-sm">{en.product.availabilityHint[product.availability]}</p>
              </div>

              <BuyControl product={product} />

              <Link to={`/product/${product.slug}`} className="text-gold-text w-fit text-sm font-medium underline underline-offset-4">
                {en.productPage.open}
              </Link>

              {similar.length > 0 && (
                <section aria-labelledby="similar-title">
                  <h3 id="similar-title" className="text-muted-foreground mb-2 font-sans text-xs font-semibold tracking-widest uppercase">
                    {en.product.similar(weightLabel(product.weightGrams), metalLabel.toLowerCase())}
                  </h3>
                  <ul className="flex flex-col gap-1.5">
                    {similar.map(({ product: p, delta }) => (
                      <li key={p.id}>
                        <button type="button" onClick={() => onSelect?.(p)} className="bg-muted/50 hover:bg-muted focus-visible:ring-ring/50 flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm focus-visible:ring-[3px] focus-visible:outline-hidden">
                          <ProductImage src={p.imageUrl} alt="" className="size-8 shrink-0" />
                          <span className="min-w-0 flex-1 truncate">{p.name}</span>
                          <span className="text-muted-foreground tabular-nums">{formatEuro(p.sellPrice!)}</span>
                          <span className={`w-14 text-right text-xs font-semibold tabular-nums ${delta < 0 ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"}`}>{signedEuro(delta)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <details className="group rounded-md border px-3 py-2">
                <summary className="text-muted-foreground cursor-pointer text-sm font-medium">{en.product.breakdownMore}</summary>
                <dl className="mt-2">
                  <Row label={en.product.sellPrice}>{product.sellPrice !== null ? formatEuro(product.sellPrice) : en.product.priceUnavailable}</Row>
                  <Row label={en.product.pricePerGram}>{product.pricePerGram !== null ? formatEuroCents(product.pricePerGram) : en.none}</Row>
                  {spot && product.sellPrice !== null && <Row label={en.product.spot(metalLabel)}>{formatEuroCents(spot.price)}</Row>}
                </dl>
                {product.sellPrice !== null && (
                  <p className="text-muted-foreground mt-2 text-xs">
                    {en.product.spotAsOf(formatDublinDateTime(new Date(catalog.asOf)))}. {en.product.breakdownNote}
                  </p>
                )}
              </details>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
