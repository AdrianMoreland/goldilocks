import { stockLabel } from "../lib/availability";
import type { StoreProduct } from "../lib/store-types";

const STYLE: Record<StoreProduct["availability"], string> = {
  "in-stock": "bg-secondary text-secondary-foreground border-transparent",
  "supplier-order": "border-border text-foreground bg-transparent",
  unavailable: "border-border text-muted-foreground bg-transparent",
};

/** Where a product can be collected from, by branch name only: "In stock · Dublin, Cork". */
export function StockBadge({ product, className = "" }: { product: Pick<StoreProduct, "availability" | "branches">; className?: string }) {
  return <span className={`inline-flex w-fit items-center rounded-sm border px-1.5 py-0.5 text-[0.6875rem] leading-4 font-semibold ${STYLE[product.availability]} ${className}`}>{stockLabel(product)}</span>;
}
