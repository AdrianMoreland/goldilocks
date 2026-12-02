import { Button } from "@goldilocks/ui/button";

import { en } from "../i18n/en";
import { formatEuro, formatEuroCents, formatWeight } from "../lib/format";
import type { StoreProduct } from "../lib/store-types";
import { BuyControl } from "./buy-control";
import { ProductImage } from "./product-image";
import { StockBadge } from "./stock-badge";

export interface ProductCardProps {
  product: StoreProduct;
  onDetails?: (product: StoreProduct) => void;
  onAdded?: (product: StoreProduct) => void;
}

export const specLine = (product: StoreProduct) => [formatWeight(product.weightGrams), product.purity, product.mint].filter(Boolean).join(" · ");

/** One product in the store grid: image, branch stock, name, price and one Add to cart. */
export function ProductCard({ product, onDetails, onAdded }: ProductCardProps) {
  const { sellPrice, pricePerGram } = product;

  return (
    <article className="bg-card text-card-foreground hover:border-gold/60 flex w-full flex-col overflow-hidden rounded-lg border transition-colors">
      <div className="bg-muted/40 dark:bg-muted/30 border-b">
        <ProductImage src={product.imageUrl} alt={product.name} className="h-44 p-4" />
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <StockBadge product={product} />
        <h3 className="text-lg leading-snug">{product.name}</h3>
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
        <div className="pt-1">
          <BuyControl product={product} onAdded={onAdded} />
        </div>
        <Button type="button" variant="link" size="sm" className="text-gold-text h-7 w-fit px-0 underline decoration-1 underline-offset-4" onClick={() => onDetails?.(product)}>
          {en.product.details}
          <span className="sr-only">{en.product.detailsFor(product.name)}</span>
        </Button>
      </div>
    </article>
  );
}
