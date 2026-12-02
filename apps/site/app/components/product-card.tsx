import { useState } from "react";
import { Button } from "@goldilocks/ui/button";
import { Card } from "@goldilocks/ui/card";

import { en } from "../i18n/en";
import { formatEuro, formatEuroCents, formatWeight } from "../lib/format";
import type { StoreProduct } from "../lib/store-types";
import { ProductAvailability } from "./product-availability";
import { ProductImage } from "./product-image";
import { QuantityStepper } from "./quantity-stepper";

export interface ProductCardProps {
  product: StoreProduct;
  onAddToCart?: (product: StoreProduct, quantity: number) => void;
  onDetails?: (product: StoreProduct) => void;
}

export const specLine = (product: StoreProduct) => [formatWeight(product.weightGrams), product.purity, product.mint].filter(Boolean).join(" · ");

/** One product in the store grid: image, availability, name, price, quantity and Add to cart. */
export function ProductCard({ product, onAddToCart, onDetails }: ProductCardProps) {
  const [quantity, setQuantity] = useState(1);
  const { sellPrice, pricePerGram } = product;
  const canBuy = product.availability !== "unavailable" && sellPrice !== null;

  return (
    <Card className="w-full gap-0 overflow-hidden rounded-lg py-0 shadow-none">
      <ProductImage src={product.imageUrl} alt={product.name} className="h-44 px-4 pt-4" />
      <div className="flex flex-1 flex-col gap-2 px-4 pt-3 pb-3">
        <ProductAvailability availability={product.availability} />
        <h3 className="text-base leading-snug font-bold">{product.name}</h3>
        <p className="text-muted-foreground text-[0.8125rem]">{specLine(product)}</p>
        <div className="mt-auto flex items-baseline gap-2 pt-1">
          {sellPrice !== null ? (
            <>
              <span className="text-price-text text-2xl font-bold tabular-nums">{formatEuro(sellPrice)}</span>
              {pricePerGram !== null && (
                <span className="text-muted-foreground text-[0.8125rem] tabular-nums">
                  {formatEuroCents(pricePerGram)} {en.product.perGram}
                </span>
              )}
            </>
          ) : (
            <span className="text-muted-foreground text-sm">{en.product.priceUnavailable}</span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <QuantityStepper value={quantity} onChange={setQuantity} disabled={!canBuy} label={en.product.quantityOf(product.name)} />
          <Button type="button" className="min-w-28 flex-1" disabled={!canBuy} onClick={() => onAddToCart?.(product, quantity)}>
            {en.product.addToCart}
          </Button>
        </div>
        <Button type="button" variant="link" size="sm" className="text-gold-text h-7 w-fit px-1 underline decoration-1 underline-offset-4" onClick={() => onDetails?.(product)}>
          {en.product.details}
          <span className="sr-only">{en.product.detailsFor(product.name)}</span>
        </Button>
      </div>
    </Card>
  );
}
