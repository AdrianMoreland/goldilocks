import { en } from "../i18n/en";
import { formatEuro, formatEuroCents, formatWeight } from "../lib/format";
import type { SortKey } from "../lib/filters";
import type { StoreProduct } from "../lib/store-types";
import { BuyControl } from "./buy-control";
import { ProductImage } from "./product-image";
import { StockBadge } from "./stock-badge";

export interface ProductTableProps {
  products: StoreProduct[];
  sort: SortKey;
  onDetails?: (product: StoreProduct) => void;
  onAdded?: (product: StoreProduct) => void;
}

const typeLabel = (p: StoreProduct) => (p.type === "coin" ? "Coin" : "Bar");
const th = "text-muted-foreground px-3 py-2.5 text-left text-xs font-semibold tracking-wide uppercase";

/** The price board: one row per product, for comparing many at once. On a phone the row folds to name, stock and price. */
export function ProductTable({ products, sort, onDetails, onAdded }: ProductTableProps) {
  const sorted = (key: SortKey) => (sort === key ? "ascending" : undefined);
  return (
    <div className="bg-card overflow-hidden rounded-lg border">
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">{en.store.title}</caption>
        <thead className="bg-muted/50 border-b">
          <tr>
            <th scope="col" className={`${th} pl-4`}>
              {en.store.table.product}
            </th>
            <th scope="col" className={`${th} hidden lg:table-cell`}>
              {en.store.table.fineness}
            </th>
            <th scope="col" className={`${th} hidden md:table-cell`}>
              {en.store.table.availability}
            </th>
            <th scope="col" className={`${th} hidden text-right sm:table-cell`} aria-sort={sorted("per-gram")}>
              {en.store.table.perGram}
              {sort === "per-gram" && <span aria-hidden="true"> ↑</span>}
            </th>
            <th scope="col" className={`${th} hidden text-right sm:table-cell`} aria-sort={sort === "price-asc" ? "ascending" : sort === "price-desc" ? "descending" : undefined}>
              {en.store.table.price}
            </th>
            <th scope="col" className={`${th} pr-4 text-right`}>
              <span className="sr-only">{en.store.table.add}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {products.map((p) => (
            <tr key={p.id} className="hover:bg-muted/40 border-b last:border-b-0">
              <td className="py-2.5 pr-3 pl-4 align-middle sm:py-3">
                <div className="flex items-center gap-3">
                  <ProductImage src={p.imageUrl} alt="" className="hidden size-11 shrink-0 sm:flex" />
                  <div className="min-w-0">
                    <button type="button" onClick={() => onDetails?.(p)} className="hover:text-gold-text focus-visible:ring-ring/50 rounded-sm text-left leading-snug font-semibold focus-visible:ring-[3px] focus-visible:outline-hidden">
                      {p.name}
                    </button>
                    <p className="text-muted-foreground text-xs sm:text-[0.8125rem]">{[typeLabel(p), formatWeight(p.weightGrams), p.mint].filter(Boolean).join(" · ")}</p>
                    <p className="text-price-text mt-0.5 text-sm font-bold tabular-nums sm:hidden">{p.sellPrice !== null ? formatEuro(p.sellPrice) : en.none}</p>
                    <StockBadge product={p} className="mt-1 md:hidden" />
                  </div>
                </div>
              </td>
              <td className="text-muted-foreground hidden px-3 tabular-nums lg:table-cell">{p.purity ?? en.none}</td>
              <td className="hidden px-3 md:table-cell">
                <StockBadge product={p} />
              </td>
              <td className="text-muted-foreground hidden px-3 text-right tabular-nums sm:table-cell">{p.pricePerGram !== null ? formatEuroCents(p.pricePerGram) : en.none}</td>
              <td className="hidden px-3 text-right font-bold whitespace-nowrap tabular-nums sm:table-cell">
                <span className="text-price-text text-[0.9375rem]">{p.sellPrice !== null ? formatEuro(p.sellPrice) : en.none}</span>
              </td>
              <td className="py-2 pr-3 pl-1 text-right sm:pr-4">
                <div className="flex justify-end">
                  <BuyControl product={p} layout="row" onAdded={onAdded} />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
