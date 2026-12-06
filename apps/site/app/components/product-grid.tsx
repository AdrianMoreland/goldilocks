import type { StoreProduct, TickerPrice } from "../lib/store-types";
import { ProductCard } from "./product-card";

export interface ProductGridProps {
  products: readonly StoreProduct[];
  /** Spot prices, for each card's premium over spot. */
  spot?: readonly TickerPrice[];
  /** Read after hydration; null hides the ready dates so the prerender matches. */
  now?: Date | null;
  onAdded?: (product: StoreProduct) => void;
  onDetails?: (product: StoreProduct) => void;
}

/** The shop's card grid: one ProductCard per product. */
export function ProductGrid({ products, spot, now, onAdded, onDetails }: ProductGridProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:gap-5">
      {products.map((product) => (
        <ProductCard key={product.id} product={product} spot={spot} now={now} onAdded={onAdded} onDetails={onDetails} />
      ))}
    </div>
  );
}
