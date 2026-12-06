import { Button } from "@goldilocks/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@goldilocks/ui/sheet";

import { en } from "../i18n/en";
import { shop } from "../i18n/shop";
import { rankProducts, vatStatus, type Dimension, type RankedProduct } from "../lib/compare-rank";
import { stockLabel } from "../lib/availability";
import { formatShortDate } from "../lib/dates";
import { productPath } from "../lib/product-path";
import { Link } from "react-router";
import { formatEuro, formatEuroCents } from "../lib/format";
import { earliestReady, weightLabel } from "../lib/insights";
import type { StoreProduct, TickerPrice } from "../lib/store-types";
import { BuyControl } from "./buy-control";
import { ProductImage } from "./product-image";

export interface CompareTrayProps {
  products: StoreProduct[];
  onClear: () => void;
  onOpen: () => void;
}

/** Shown under the table once something is ticked: what is picked, Clear, and Compare. */
export function CompareTray({ products, onClear, onOpen }: CompareTrayProps) {
  if (products.length === 0) return null;
  return (
    <div role="region" aria-label={en.store.compare.title} className="bg-card border-gold sticky bottom-3 z-30 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 shadow-lg md:bottom-4">
      <p className="min-w-0 text-sm">
        <span className="font-semibold">{en.store.compare.selected(products.length)}</span>
        <span className="text-muted-foreground"> · {products.map((p) => p.name).join(", ")}</span>
      </p>
      <div className="flex gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onClear}>
          {en.store.compare.clear}
        </Button>
        <Button type="button" size="sm" onClick={onOpen} disabled={products.length < 2}>
          {en.store.compare.open(products.length)}
        </Button>
      </div>
    </div>
  );
}

export interface CompareSheetProps {
  products: StoreProduct[];
  spot: readonly TickerPrice[];
  now: Date | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRemove: (product: StoreProduct) => void;
}

function dimensionText(d: Dimension, p: StoreProduct, perGram: number | null, now: Date | null): string {
  switch (d.key) {
    case "premium":
      return perGram === null ? shop.compare.notStated : shop.compare.perGram(formatEuroCents(perGram));
    case "weight":
      return weightLabel(p.weightGrams);
    case "vat": {
      const v = vatStatus(p.metal);
      return v === "unknown" ? shop.compare.notStated : shop.product.vat[v];
    }
    default: {
      const ready = now ? earliestReady(p, now) : null;
      return p.availability === "in-stock" ? en.product.availability["in-stock"] + (ready ? ` · ${formatShortDate(ready)}` : "") : stockLabel(p);
    }
  }
}

function ScoreCard({ row, now, onRemove }: { row: RankedProduct; now: Date | null; onRemove: (p: StoreProduct) => void }) {
  const { product: p } = row;
  const top = row.rank === 1 && row.of > 0;
  return (
    <li className={`bg-card relative flex flex-col overflow-hidden rounded-2xl border p-5 ${top ? "border-gold shadow-sm" : ""}`}>
      {top && <span className="bg-gold-soft text-gold-text absolute top-4 right-4 rounded-full px-2.5 py-0.5 text-[0.6875rem] font-semibold">{shop.compare.topPick}</span>}
      <div className="flex items-start gap-4 pr-20">
        <ProductImage src={p.imageUrl} alt="" className="bg-gold-soft/60 size-20 shrink-0 rounded-xl p-2" />
        <div className="min-w-0">
          <h3 className="text-base leading-snug">
            <Link to={productPath(p)} className="hover:text-gold-text tap rounded-sm">
              {p.name}
            </Link>
          </h3>
          <p className="text-muted-foreground mt-1 text-xs">{[en.filters.metals[p.metal], en.product.typeTag[p.type], p.mint].filter(Boolean).join(" · ")}</p>
        </div>
      </div>
      <div className="mt-5 flex items-baseline justify-between gap-3 text-sm">
        <span className="font-semibold">{shop.compare.placeLabel(row.rank)}</span>
        <span className="text-muted-foreground tabular-nums">{shop.compare.wins(row.wins, row.of)}</span>
      </div>
      <dl className="mt-4 flex flex-col gap-3">
        {row.dimensions.map((d) => (
          <div key={d.key} className="grid grid-cols-[6.5rem_1fr] items-center gap-x-3 gap-y-1 text-xs">
            <dt className={d.best ? "text-foreground font-semibold" : "text-muted-foreground"}>
              {shop.compare.dims[d.key]}
              {d.key === "premium" && <span className="sr-only"> ({shop.compare.lowerBetter})</span>}
            </dt>
            <dd className="min-w-0">
              {d.fill !== null && (
                <div role="img" aria-label={`${Math.round(d.fill * 100)}%`} className="bg-muted h-1.5 overflow-hidden rounded-full">
                  <div className={`h-full rounded-full ${d.best ? "bg-gold" : "bg-muted-foreground/50"}`} style={{ width: `${Math.max(d.fill, 0.02) * 100}%` }} />
                </div>
              )}
              <p className={`mt-1 tabular-nums ${d.best ? "text-foreground font-semibold" : "text-muted-foreground"}`}>{dimensionText(d, p, row.premiumPerGram, now)}</p>
            </dd>
          </div>
        ))}
      </dl>
      <div className="border-hairline mt-5 flex items-center justify-between gap-3 border-t pt-4">
        <span className="text-lg font-semibold tabular-nums">{p.sellPrice !== null ? formatEuro(p.sellPrice) : en.none}</span>
        <BuyControl product={p} layout="row" />
      </div>
      <button type="button" className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 mt-3 min-h-11 self-start rounded-sm text-xs underline underline-offset-4 focus-visible:ring-[3px] focus-visible:outline-hidden" onClick={() => onRemove(p)} aria-label={en.store.compare.remove(p.name)}>
        {shop.compare.removeShort}
      </button>
    </li>
  );
}

/** Up to three products as ranked cards (ReUI comparison-4): a bar per real measure, the best on each marked. */
export function CompareSheet({ products, spot, now, open, onOpenChange, onRemove }: CompareSheetProps) {
  const ranked = rankProducts(products, spot);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[92vh] overflow-y-auto rounded-t-2xl">
        <SheetHeader className="mx-auto w-full max-w-6xl">
          <SheetTitle className="font-heading text-2xl">{shop.compare.heading}</SheetTitle>
          <SheetDescription>{shop.compare.subheading}</SheetDescription>
        </SheetHeader>
        <div className="mx-auto w-full max-w-6xl px-4 pb-6">
          <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {ranked.map((row) => (
              <ScoreCard key={row.product.id} row={row} now={now} onRemove={onRemove} />
            ))}
          </ul>
          <details className="mt-5 text-sm">
            <summary className="text-muted-foreground min-h-11 cursor-pointer py-2">{shop.compare.explain}</summary>
            <p className="text-muted-foreground max-w-2xl">{shop.compare.explainText}</p>
          </details>
        </div>
      </SheetContent>
    </Sheet>
  );
}
