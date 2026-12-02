import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@goldilocks/ui/select";
import { Label } from "@goldilocks/ui/label";
import { Button } from "@goldilocks/ui/button";

import { ProductCard } from "../components/product-card";
import { ProductDetailsSheet } from "../components/product-details-sheet";
import { ProductRow } from "../components/product-row";
import { ActiveFilterChips, StoreFilters, StoreFiltersSheet } from "../components/store-filters";
import { StoreLayout } from "../components/store-layout";
import { en } from "../i18n/en";
import { useCart } from "../lib/cart";
import { useCatalog } from "../lib/catalog";
import { applyFilters, boundsOf, mintsOf, parseQuery, SORTS, sortProducts, toSearchParams, type SortKey, type StoreFilterState, type ViewMode } from "../lib/filters";
import type { StoreProduct } from "../lib/store-types";

export function meta() {
  return [{ title: en.store.metaTitle }];
}

export default function Buy() {
  const catalog = useCatalog();
  const cart = useCart();
  const [params, setParams] = useSearchParams();
  // The page is prerendered without filters, so the URL's filters apply after hydration to keep both renders identical.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const query = useMemo(() => parseQuery(hydrated ? params : new URLSearchParams()), [hydrated, params]);
  const [details, setDetails] = useState<StoreProduct | null>(null);
  const [notice, setNotice] = useState("");

  const bounds = useMemo(() => boundsOf(catalog.products), [catalog.products]);
  const mints = useMemo(() => mintsOf(catalog.products), [catalog.products]);
  const shown = useMemo(() => sortProducts(applyFilters(catalog.products, query.filters), query.sort), [catalog.products, query.filters, query.sort]);

  const update = (patch: Partial<{ filters: StoreFilterState; sort: SortKey; view: ViewMode }>) => setParams(toSearchParams({ ...query, ...patch }), { replace: true, preventScrollReset: true });

  const add = (product: StoreProduct, quantity: number) => {
    cart.add(product, quantity);
    setNotice(en.product.added(product.name));
  };
  const Item = query.view === "list" ? ProductRow : ProductCard;

  return (
    <StoreLayout>
      <section className="bg-secondary border-b px-6 py-12">
        <div className="mx-auto max-w-6xl">
          <p className="text-gold-text text-xs font-semibold tracking-widest uppercase">{en.store.heroEyebrow}</p>
          <h1 className="font-heading mt-2 text-4xl leading-tight md:text-5xl">{en.store.heroTitle}</h1>
          <p className="text-muted-foreground mt-3 max-w-xl text-lg">{en.store.heroText}</p>
        </div>
      </section>

      <div className="mx-auto grid max-w-7xl gap-8 px-6 py-10 md:grid-cols-[260px_1fr]">
        <aside className="hidden md:block" aria-label={en.filters.title}>
          <StoreFilters value={query.filters} onChange={(filters) => update({ filters })} bounds={bounds} mints={mints} />
        </aside>

        <div className="flex min-w-0 flex-col gap-5">
          {catalog.state === "stale" && (
            <p role="status" className="bg-warning text-warning-text rounded-md border px-4 py-3 text-sm">
              {en.store.stalePrices}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-muted-foreground mr-auto text-sm" aria-live="polite">
              {en.store.resultCount(shown.length, catalog.products.length)}
            </p>
            <div className="md:hidden">
              <StoreFiltersSheet value={query.filters} onChange={(filters) => update({ filters })} bounds={bounds} mints={mints} />
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="sort" className="text-sm">
                {en.store.sortLabel}
              </Label>
              <Select value={query.sort} onValueChange={(sort) => update({ sort: sort as SortKey })}>
                <SelectTrigger id="sort" className="w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SORTS.map((s) => (
                    <SelectItem key={s} value={s}>
                      {en.store.sorts[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div role="group" aria-label={en.store.view.label} className="hidden gap-1 sm:flex">
              {(["grid", "list"] as const).map((mode) => (
                <Button key={mode} type="button" size="sm" variant={query.view === mode ? "default" : "outline"} aria-pressed={query.view === mode} onClick={() => update({ view: mode })}>
                  {en.store.view[mode]}
                </Button>
              ))}
            </div>
          </div>

          <ActiveFilterChips value={query.filters} onChange={(filters) => update({ filters })} />

          {shown.length === 0 ? (
            <div className="rounded-md border border-dashed px-6 py-16 text-center">
              <p className="font-heading text-xl">{en.store.noResults}</p>
              <p className="text-muted-foreground mt-2 text-sm">{en.store.noResultsHint}</p>
            </div>
          ) : query.view === "list" ? (
            <div className="bg-card overflow-hidden rounded-xl border">
              {shown.map((product) => (
                <Item key={product.id} product={product} onAddToCart={add} onDetails={setDetails} />
              ))}
            </div>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
              {shown.map((product) => (
                <Item key={product.id} product={product} onAddToCart={add} onDetails={setDetails} />
              ))}
            </div>
          )}
          <p role="status" className="sr-only">
            {notice}
          </p>
        </div>
      </div>

      <ProductDetailsSheet product={details} catalog={catalog} onClose={() => setDetails(null)} />
    </StoreLayout>
  );
}
