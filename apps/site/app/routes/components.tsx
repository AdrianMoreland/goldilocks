import { useState } from "react";

import { SearchableFaq } from "../components/blocks/searchable-faq";
import { PriceTicker } from "../components/price-ticker";
import { ProductCard } from "../components/product-card";
import { ProductTable } from "../components/product-table";
import { PublicFooter } from "../components/public-footer";
import { PublicHeader } from "../components/public-header";
import { StoreFilters, StoreFiltersSheet } from "../components/store-filters";
import { FAQ } from "../content/faq";
import { emptyFilters, type StoreFilterState } from "../lib/filters";
import type { StoreProduct, TickerPrice } from "../lib/store-types";

export function meta() {
  return [{ title: "Components" }];
}

const PRICES: TickerPrice[] = [
  { metal: "gold", label: "Gold", price: 3707, changePercent: 0.5 },
  { metal: "silver", label: "Silver", price: 54.53, changePercent: 0.2 },
  { metal: "platinum", label: "Platinum", price: 1512, changePercent: -1 },
  { metal: "palladium", label: "Palladium", price: 1034, changePercent: -1.2 },
];

const PRODUCTS: StoreProduct[] = [
  { id: "1", slug: "britannia-1oz", name: "Britannia 1 oz Gold Coin", metal: "gold", type: "coin", weightGrams: 31.1035, purity: "999.9", sku: "SKU", mint: "The Royal Mint", sellPrice: 3849, pricePerGram: 123.7557, availability: "in-stock", branches: ["DU"] },
  { id: "2", slug: "maple-leaf-1oz", name: "Maple Leaf 1 oz Gold Coin", metal: "gold", type: "coin", weightGrams: 31.1035, purity: "999.9", sku: "SKU", mint: "Royal Canadian Mint", sellPrice: 3861, pricePerGram: 124.1415, availability: "supplier-order", branches: [] },
  { id: "3", slug: "pamp-10g", name: "PAMP Suisse 10 g Gold Bar", metal: "gold", type: "bar", weightGrams: 10, purity: "999.9", sku: "SKU", mint: "PAMP Suisse", sellPrice: 1296, pricePerGram: 129.6, availability: "in-stock", branches: ["DU"] },
  { id: "4", slug: "valcambi-100g", name: "Valcambi 100 g Gold Bar", metal: "gold", type: "bar", weightGrams: 100, purity: "999.9", sku: "SKU", mint: "Valcambi", sellPrice: null, pricePerGram: null, availability: "unavailable", branches: [] },
];

const BOUNDS = { weight: [1, 1000] as [number, number], price: [100, 15000] as [number, number] };
const MINTS = ["PAMP Suisse", "The Royal Mint", "Valcambi"];

// A living preview of the site components, only registered while developing (see routes.ts).
export default function Components() {
  const [filters, setFilters] = useState<StoreFilterState>(emptyFilters);

  return (
    <div>
      <PriceTicker prices={PRICES} />
      <PublicHeader cartCount={3} />
      <main className="mx-auto flex max-w-6xl flex-col gap-12 px-6 py-12">
        <section className="flex flex-col gap-4">
          <h2 className="font-heading text-2xl">Price ticker states</h2>
          <PriceTicker prices={null} />
          <PriceTicker prices={PRICES} state="stale" />
        </section>

        <section className="flex flex-col gap-4">
          <h2 className="font-heading text-2xl">Product card and filters</h2>
          <div className="grid gap-6 md:grid-cols-[260px_1fr]">
            <div className="flex flex-col gap-3">
              <StoreFilters value={filters} onChange={setFilters} bounds={BOUNDS} mints={MINTS} />
              <div className="md:hidden">
                <StoreFiltersSheet value={filters} onChange={setFilters} bounds={BOUNDS} mints={MINTS} />
              </div>
            </div>
            <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
              {PRODUCTS.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </div>
        </section>

        <section className="flex flex-col gap-4">
          <h2 className="text-2xl">Price board</h2>
          <ProductTable products={PRODUCTS} sort="per-gram" />
        </section>

        <section className="flex flex-col gap-4">
          <h2 className="text-2xl">Searchable FAQ (block, built for the FAQ page)</h2>
          <SearchableFaq groups={FAQ.groups} description="Search the questions or pick a topic." contact={{ title: "Still stuck?", text: "Call or email the team.", label: "Contact us", href: "/contact/" }} />
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
