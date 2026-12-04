import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@goldilocks/ui/select";
import { Label } from "@goldilocks/ui/label";

import { BudgetStrip } from "../components/budget-strip";
import { CompareSheet, CompareTray } from "../components/compare";
import { ProductCard } from "../components/product-card";
import { ProductDetailsSheet } from "../components/product-details-sheet";
import { ProductTable } from "../components/product-table";
import { RangeTiles } from "../components/range-tiles";
import { ActiveFilterChips, StoreFilters, StoreFiltersSheet } from "../components/store-filters";
import { StoreLayout } from "../components/store-layout";
import { PRICE_NOTICE } from "../config/order-notices";
import { en } from "../i18n/en";
import { RefreshPricesButton } from "../components/refresh-prices-button";
import { useCatalog } from "../lib/catalog";
import { presetFilters, useBuyPreset } from "../lib/presets";
import { useNow } from "../lib/use-now";
import { formatDublinTime } from "../lib/format";
import { applyFilters, boundsOf, mintsOf, parseQuery, SORTS, sortProducts, toSearchParams, VIEWS, type SortKey, type StoreFilterState, type ViewMode } from "../lib/filters";
import { facetCounts, rangeTiles, type RangeTile } from "../lib/insights";
import type { StoreProduct } from "../lib/store-types";

export function meta() {
  return [{ title: en.store.metaTitle }];
}

export default function Buy() {
  const catalog = useCatalog();
  const [params, setParams] = useSearchParams();
  // The page is prerendered without filters, so the URL's filters apply after hydration to keep both renders identical.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  // A category page (/buy/gold/) starts with its filters. They are written into the URL once, so they can be cleared.
  const preset = useBuyPreset();
  const [presetSeeded, setPresetSeeded] = useState(false);
  const query = useMemo(() => {
    const parsed = parseQuery(hydrated ? params : new URLSearchParams());
    const starting = preset && !presetSeeded && !params.has("metal") && !params.has("type") && !params.has("q");
    return starting || (preset && !hydrated) ? { ...parsed, filters: { ...parsed.filters, ...presetFilters(preset) } } : parsed;
  }, [hydrated, params, preset, presetSeeded]);
  useEffect(() => {
    if (!preset) return;
    if (!params.has("metal") && !params.has("type") && !params.has("q")) setParams(toSearchParams({ ...query, filters: presetFilters(preset) }), { replace: true, preventScrollReset: true });
    setPresetSeeded(true);
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [details, setDetails] = useState<StoreProduct | null>(null);
  const now = useNow();
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const toggleCompare = (product: StoreProduct, on: boolean) => setCompareIds((ids) => (on ? (ids.includes(product.id) || ids.length >= 3 ? ids : [...ids, product.id]) : ids.filter((id) => id !== product.id)));
  const [notice, setNotice] = useState("");

  const bounds = useMemo(() => boundsOf(catalog.products), [catalog.products]);
  const mints = useMemo(() => mintsOf(catalog.products), [catalog.products]);
  const tiles = useMemo(() => rangeTiles(catalog.products), [catalog.products]);
  const counts = useMemo(() => facetCounts(catalog.products, query.filters, mints), [catalog.products, query.filters, mints]);
  const sameSet = <T,>(a: readonly T[], b: readonly T[]) => a.length === b.length && a.every((x) => b.includes(x));
  const activeTile = tiles.find((tile) => sameSet(tile.metals, query.filters.metals) && sameSet(tile.types, query.filters.types))?.key ?? null;
  const pickTile = (tile: RangeTile) => {
    const off = activeTile === tile.key;
    update({ filters: { ...query.filters, metals: off ? [] : tile.metals, types: off ? [] : tile.types } });
    if (!off) document.getElementById("results")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const compared = useMemo(() => compareIds.flatMap((id) => catalog.products.filter((p) => p.id === id)), [compareIds, catalog.products]);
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

  const added = (product: StoreProduct) => setNotice(en.product.added(product.name));
  const setFilters = (filters: StoreFilterState) => update({ filters });

  return (
    <StoreLayout>
      <section className="bg-inverse text-inverse-foreground px-4 py-7 sm:px-6 sm:py-9 lg:px-8 xl:px-20">
        <div className="mx-auto max-w-[1312px]">
          <p className="text-inverse-muted text-xs font-semibold tracking-[0.2em] uppercase">{en.store.eyebrow}</p>
          <h1 className="mt-2 text-3xl leading-tight md:text-[2.5rem]">{preset?.title ?? en.store.heroTitle}</h1>
          <p className="text-inverse-muted mt-2 max-w-2xl text-base">{en.store.heroText}</p>
          <RangeTiles tiles={tiles} active={activeTile} onPick={pickTile} />
        </div>
      </section>

      <div className="mx-auto grid max-w-[1472px] gap-8 px-4 py-8 sm:px-6 md:grid-cols-[240px_1fr] lg:grid-cols-[260px_1fr] lg:px-8 xl:px-20">
        <aside className="hidden md:block" aria-label={en.filters.title}>
          <div className="sticky top-4">
            <StoreFilters value={query.filters} onChange={setFilters} bounds={bounds} mints={mints} counts={counts} />
          </div>
        </aside>

        <div id="results" className="flex min-w-0 scroll-mt-4 flex-col gap-4">
          {catalog.state === "stale" && !catalog.loading && (
            <div role="status" className="bg-warning text-warning-text flex flex-wrap items-center gap-3 rounded-md border px-4 py-3 text-sm">
              <span>{en.store.stalePrices}</span>
              <RefreshPricesButton />
            </div>
          )}

          <BudgetStrip products={catalog.products} spot={catalog.spot} onAdded={setNotice} />

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-0 flex-1 basis-64">
              <Label htmlFor="store-search" className="sr-only">
                {en.store.searchLabel}
              </Label>
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 -translate-y-1/2">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                id="store-search"
                type="search"
                value={query.filters.search}
                placeholder={en.store.searchPlaceholder}
                onChange={(e) => setFilters({ ...query.filters, search: e.target.value })}
                className="border-input bg-card focus-visible:border-ring focus-visible:ring-ring/50 placeholder:text-muted-foreground h-10 w-full rounded-md border pr-3 pl-9 text-sm focus-visible:ring-[3px] focus-visible:outline-hidden"
              />
            </div>
            <div className="md:hidden">
              <StoreFiltersSheet value={query.filters} onChange={setFilters} bounds={bounds} mints={mints} counts={counts} />
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="sort" className="text-muted-foreground text-sm">
                {en.store.sortLabel}
              </Label>
              <Select value={query.sort} onValueChange={(sort) => update({ sort: sort as SortKey })}>
                <SelectTrigger id="sort" className="bg-card dark:bg-card h-10 w-44 sm:w-56">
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
            <div role="group" aria-label={en.store.view.label} className="bg-card flex h-10 overflow-hidden rounded-md border">
              {VIEWS.map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={query.view === mode}
                  onClick={() => update({ view: mode })}
                  className={`focus-visible:ring-ring/50 px-3.5 text-sm font-medium focus-visible:ring-[3px] focus-visible:outline-hidden focus-visible:ring-inset ${query.view === mode ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                  {en.store.view[mode]}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <p className="text-muted-foreground text-sm" aria-live="polite">
              {en.store.resultCount(shown.length, catalog.products.length)}
              {catalog.state === "live" && (
                <span className="tabular-nums">
                  {" · "}
                  {en.store.updatedAt(formatDublinTime(new Date(catalog.asOf)))}
                </span>
              )}
            </p>
            <p className="text-muted-foreground text-xs">{PRICE_NOTICE}</p>
          </div>

          {/* On wider screens the chips sit at the top of the filter column. */}
          <div className="md:hidden">
            <ActiveFilterChips value={query.filters} onChange={setFilters} />
          </div>

          {shown.length === 0 ? (
            <div className="rounded-md border border-dashed px-6 py-16 text-center">
              <p className="font-heading text-xl">{en.store.noResults}</p>
              <p className="text-muted-foreground mt-2 text-sm">{en.store.noResultsHint}</p>
            </div>
          ) : query.view === "table" ? (
            <>
              <ProductTable products={shown} sort={query.sort} onDetails={setDetails} onAdded={added} spot={catalog.spot} compare={compareIds} onCompare={toggleCompare} />
              <CompareTray products={compared} onClear={() => setCompareIds([])} onOpen={() => setCompareOpen(true)} />
            </>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:gap-5">
              {shown.map((product) => (
                <ProductCard key={product.id} product={product} spot={catalog.spot} now={now} onAdded={added} onDetails={setDetails} />
              ))}
            </div>
          )}
          <p role="status" className="sr-only">
            {notice}
          </p>
        </div>
      </div>

      <ProductDetailsSheet product={details} catalog={catalog} now={now} onClose={closeDetails} onSelect={setDetails} />
      <CompareSheet products={compared} spot={catalog.spot} now={now} open={compareOpen && compared.length > 1} onOpenChange={setCompareOpen} onRemove={(p) => toggleCompare(p, false)} />
    </StoreLayout>
  );
}
