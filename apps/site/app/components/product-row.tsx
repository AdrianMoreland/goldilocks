import { useState } from "react";
import { Button } from "@goldilocks/ui/button";

import { en } from "../i18n/en";
import { formatEuro, formatEuroCents } from "../lib/format";
import type { StoreProduct } from "../lib/store-types";
import { ProductAvailability } from "./product-availability";
import { specLine, type ProductCardProps } from "./product-card";
import { ProductImage } from "./product-image";
import { QuantityStepper } from "./quantity-stepper";

export type ProductRowProps = ProductCardProps;

/** One product as a table-like row, for comparing many products (the list view of the store). */
export function ProductRow({ product, onAddToCart, onDetails }: ProductRowProps) {
  const [quantity, setQuantity] = useState(1);
  const { sellPrice, pricePerGram } = product;
  const canBuy = product.availability !== "unavailable" && sellPrice !== null;

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-3 last:border-b-0">
      <ProductImage src={product.imageUrl} alt="" className="size-14 shrink-0 rounded-md text-xs [&_img]:p-1" />
      <div className="min-w-48 flex-1 basis-64">
        <p className="font-medium">{product.name}</p>
        <p className="text-muted-foreground text-sm">{specLine(product)}</p>
      </div>
      <div className="w-32">
        <ProductAvailability availability={product.availability} />
      </div>
      <div className="w-28 tabular-nums">
        {sellPrice !== null ? (
          <>
            <p className="text-price-text font-semibold">{formatEuro(sellPrice)}</p>
            {pricePerGram !== null && (
              <p className="text-muted-foreground text-sm">
                {formatEuroCents(pricePerGram)} {en.product.perGram}
              </p>
            )}
          </>
        ) : (
          <p className="text-muted-foreground text-sm">{en.product.unavailable}</p>
        )}
      </div>
      <QuantityStepper value={quantity} onChange={setQuantity} disabled={!canBuy} label={en.product.quantityOf(product.name)} />
      <Button type="button" size="sm" disabled={!canBuy} onClick={() => onAddToCart?.(product, quantity)}>
        {en.product.addToCart}
      </Button>
      <Button type="button" variant="link" size="sm" className="text-gold-text underline decoration-1 underline-offset-4" onClick={() => onDetails?.(product)}>
        {en.product.details}
        <span className="sr-only">{en.product.detailsFor(product.name)}</span>
      </Button>
    </div>
  );
}
