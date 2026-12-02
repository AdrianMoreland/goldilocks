import { Button } from "@goldilocks/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@goldilocks/ui/sheet";

import { en } from "../i18n/en";
import { stockLabel } from "../lib/availability";
import { formatShortDate } from "../lib/dates";
import { formatEuro, formatWeight } from "../lib/format";
import { earliestReady, premiumOverSpot } from "../lib/insights";
import type { StoreProduct, TickerPrice } from "../lib/store-types";
import { BuyControl } from "./buy-control";
import { formatPremium } from "./product-card";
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
    <div role="region" aria-label={en.store.compare.title} className="bg-card border-gold sticky bottom-3 z-30 flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 shadow-lg md:bottom-4">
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

/** Up to three products side by side: price (lowest marked), premium, weight, fineness, mint, where to collect. */
export function CompareSheet({ products, spot, now, open, onOpenChange, onRemove }: CompareSheetProps) {
  const prices = products.flatMap((p) => (p.sellPrice === null ? [] : [p.sellPrice]));
  const lowest = prices.length > 1 ? Math.min(...prices) : null;
  const rows: { label: string; value: (p: StoreProduct) => React.ReactNode }[] = [
    {
      label: en.store.compare.price,
      value: (p) =>
        p.sellPrice === null ? (
          en.none
        ) : (
          <span className="flex flex-wrap items-baseline gap-1.5">
            <span className={`font-bold ${p.sellPrice === lowest ? "text-price-text" : ""}`}>{formatEuro(p.sellPrice)}</span>
            {p.sellPrice === lowest && <span className="bg-secondary rounded-sm px-1.5 text-[0.6875rem] font-semibold">{en.store.compare.lowest}</span>}
          </span>
        ),
    },
    { label: en.store.compare.overSpot, value: (p) => { const v = premiumOverSpot(p, spot); return v === null ? en.none : formatPremium(v); } },
    { label: en.store.compare.fine, value: (p) => formatWeight(p.weightGrams) },
    { label: en.store.compare.fineness, value: (p) => p.purity ?? en.none },
    { label: en.store.compare.mint, value: (p) => p.mint ?? en.none },
    {
      label: en.store.compare.collect,
      value: (p) => {
        const ready = now ? earliestReady(p, now) : null;
        return (
          <span className="flex flex-col">
            <span>{stockLabel(p)}</span>
            {ready && <span className="text-muted-foreground text-xs">{en.product.readyOn(formatShortDate(ready))}</span>}
          </span>
        );
      },
    },
  ];
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[90vh] overflow-y-auto rounded-t-xl">
        <SheetHeader className="mx-auto w-full max-w-5xl">
          <SheetTitle className="font-heading text-2xl">{en.store.compare.title}</SheetTitle>
          <SheetDescription>{en.store.compare.description}</SheetDescription>
        </SheetHeader>
        <div className="mx-auto w-full max-w-5xl overflow-x-auto px-4 pb-6">
          <table className="w-full min-w-[520px] border-collapse text-sm">
            <thead>
              <tr>
                <th scope="col" className="w-28">
                  <span className="sr-only">{en.store.compare.title}</span>
                </th>
                {products.map((p) => (
                  <th key={p.id} scope="col" className="px-3 pb-3 text-left align-bottom">
                    <ProductImage src={p.imageUrl} alt="" className="bg-muted/40 mb-2 h-20 w-full rounded-md p-2" />
                    <span className="block leading-snug font-semibold">{p.name}</span>
                    <button type="button" className="text-muted-foreground mt-1 text-xs underline underline-offset-4" onClick={() => onRemove(p)} aria-label={en.store.compare.remove(p.name)}>
                      {en.cart.removeButton}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label} className="border-t">
                  <th scope="row" className="text-muted-foreground py-2.5 pr-3 text-left font-normal">
                    {row.label}
                  </th>
                  {products.map((p) => (
                    <td key={p.id} className="px-3 py-2.5 align-top tabular-nums">
                      {row.value(p)}
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="border-t">
                <td />
                {products.map((p) => (
                  <td key={p.id} className="px-3 pt-3">
                    <BuyControl product={p} layout="row" />
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </SheetContent>
    </Sheet>
  );
}
