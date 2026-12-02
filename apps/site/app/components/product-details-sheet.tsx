import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@goldilocks/ui/sheet";

import { en } from "../i18n/en";
import { formatDublinDateTime, formatEuro, formatEuroCents, formatWeight } from "../lib/format";
import type { Catalog } from "../lib/catalog";
import type { StoreProduct } from "../lib/store-types";
import { BuyControl } from "./buy-control";
import { StockBadge } from "./stock-badge";
import { ProductImage } from "./product-image";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b py-2 text-sm last:border-b-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium tabular-nums">{children}</dd>
    </div>
  );
}

export interface ProductDetailsSheetProps {
  product: StoreProduct | null;
  catalog: Pick<Catalog, "spot" | "asOf">;
  onClose: () => void;
}

/** The side panel behind a card's Details button: price breakdown, specifications and availability. */
export function ProductDetailsSheet({ product, catalog, onClose }: ProductDetailsSheetProps) {
  const spot = product ? catalog.spot.find((s) => s.metal === product.metal) : undefined;
  const metalLabel = product ? en.filters.metals[product.metal] : "";

  return (
    <Sheet open={product !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        {product && (
          <>
            <SheetHeader>
              <SheetTitle className="font-heading text-xl">{product.name}</SheetTitle>
              <SheetDescription>{en.product.detailsTitle}</SheetDescription>
            </SheetHeader>
            <div className="flex flex-col gap-6 px-4 pb-6">
              <ProductImage src={product.imageUrl} alt={product.name} className="bg-muted/40 h-56 rounded-lg border p-4" />
              <BuyControl product={product} />
              <section aria-labelledby="breakdown-title">
                <h3 id="breakdown-title" className="mb-1 text-sm font-semibold">
                  {en.product.breakdown}
                </h3>
                <dl>
                  <Row label={en.product.sellPrice}>{product.sellPrice !== null ? formatEuro(product.sellPrice) : en.product.priceUnavailable}</Row>
                  <Row label={en.product.pricePerGram}>{product.pricePerGram !== null ? formatEuroCents(product.pricePerGram) : en.none}</Row>
                  {spot && product.sellPrice !== null && <Row label={en.product.spot(metalLabel)}>{formatEuroCents(spot.price)}</Row>}
                </dl>
                {product.sellPrice !== null && (
                  <p className="text-muted-foreground mt-2 text-xs">
                    {en.product.spotAsOf(formatDublinDateTime(new Date(catalog.asOf)))}. {en.product.breakdownNote}
                  </p>
                )}
              </section>
              <section aria-labelledby="specs-title">
                <h3 id="specs-title" className="mb-1 text-sm font-semibold">
                  {en.product.specs}
                </h3>
                <dl>
                  <Row label={en.product.metal}>{metalLabel}</Row>
                  <Row label={en.product.type}>{en.filters.types[product.type].replace(/s$/, "")}</Row>
                  <Row label={en.product.weight}>{formatWeight(product.weightGrams)}</Row>
                  {product.purity && <Row label={en.product.fineness}>{product.purity}</Row>}
                  {product.mint && <Row label={en.product.mint}>{product.mint}</Row>}
                  <Row label={en.product.sku}>{product.sku}</Row>
                </dl>
              </section>
              <section aria-labelledby="availability-title" className="flex flex-col gap-2">
                <h3 id="availability-title" className="text-sm font-semibold">
                  {en.filters.availability}
                </h3>
                <StockBadge product={product} />
                <p className="text-muted-foreground text-sm">{en.product.availabilityHint[product.availability]}</p>
              </section>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
