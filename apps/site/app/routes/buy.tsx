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
import { PRICE_NOTICE } from "../config/order-notices";
import { en } from "../i18n/en";
import { useCart } from "../lib/cart";
import { useCatalog } from "../lib/catalog";
import { formatDublinTime } from "../lib/format";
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

  // A link such as /buy?product=<slug> (from a cart line) opens that product's Details panel.
  const linkedSlug = hydrated ? params.get("product") : null;
  useEffect(() => {
    if (!linkedSlug) return;
    const linked = catalog.products.find((p) => p.slug === linkedSlug);
    if (linked) setDetails(linked);
  }, [linkedSlug, catalog.products]);
  const closeDetails = () => {
    setDetails(null);
    if (linkedSlug) setParams(toSearchParams(query), { replace: true, preventScrollReset: true });
  };

  const update = (patch: Partial<{ filters: StoreFilterState; sort: SortKey; view: ViewMode }>) => setParams(toSearchParams({ ...query, ...patch }), { replace: true, preventScrollReset: true });

  const add = (product: StoreProduct, quantity: number) => {
    cart.add(product, quantity);
    setNotice(en.product.added(product.name));
  };
  const Item = query.view === "list" ? ProductRow : ProductCard;

  return (
    <StoreLayout>
      <section className="bg-inverse text-inverse-foreground px-6 py-10 lg:px-8 xl:px-20">
        <div className="mx-auto max-w-[1312px]">
          <h1 className="font-heading text-3xl leading-tight md:text-[2rem]">{en.store.heroTitle}</h1>
          <p className="text-inverse-muted mt-2 text-base">{en.store.heroText}</p>
        </div>
      </section>

      <div className="mx-auto grid max-w-[1472px] gap-8 px-6 py-8 md:grid-cols-[240px_1fr] lg:grid-cols-[260px_1fr] lg:px-8 xl:px-20">
        <aside className="hidden md:block" aria-label={en.filters.title}>
          <StoreFilters value={query.filters} onChange={(filters) => update({ filters })} bounds={bounds} mints={mints} />
        </aside>

        <div className="flex min-w-0 flex-col gap-4">
          {catalog.state === "stale" && (
            <p role="status" className="bg-warning text-warning-text rounded-md border px-4 py-3 text-sm">
              {en.store.stalePrices}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-muted-foreground mr-auto text-sm" aria-live="polite">
              {en.store.resultCount(shown.length, catalog.products.length)}
              {catalog.state === "live" && (
                <span className="tabular-nums">
                  {" · "}
                  {en.store.updatedAt(formatDublinTime(new Date(catalog.asOf)))}
                </span>
              )}
            </p>
            <div className="md:hidden">
              <StoreFiltersSheet value={query.filters} onChange={(filters) => update({ filters })} bounds={bounds} mints={mints} />
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="sort" className="text-sm">
                {en.store.sortLabel}
              </Label>
              <Select value={query.sort} onValueChange={(sort) => update({ sort: sort as SortKey })}>
                <SelectTrigger id="sort" className="bg-background dark:bg-background w-48 sm:w-60">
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
                <Button key={mode} type="button" size="sm" variant={query.view === mode ? "secondary" : "ghost"} className={query.view === mode ? "border" : "text-muted-foreground"} aria-pressed={query.view === mode} onClick={() => update({ view: mode })}>
                  {en.store.view[mode]}
                </Button>
              ))}
            </div>
          </div>

          <p className="bg-muted rounded-lg border px-4 py-2.5 text-sm">{PRICE_NOTICE}</p>

          <ActiveFilterChips value={query.filters} onChange={(filters) => update({ filters })} />

          {shown.length === 0 ? (
            <div className="rounded-md border border-dashed px-6 py-16 text-center">
              <p className="font-heading text-xl">{en.store.noResults}</p>
              <p className="text-muted-foreground mt-2 text-sm">{en.store.noResultsHint}</p>
            </div>
          ) : query.view === "list" ? (
            <div className="bg-card overflow-hidden rounded-lg border">
              {shown.map((product) => (
                <Item key={product.id} product={product} onAddToCart={add} onDetails={setDetails} />
              ))}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:gap-6">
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

      <ProductDetailsSheet product={details} catalog={catalog} onClose={closeDetails} />
    </StoreLayout>
  );
}
