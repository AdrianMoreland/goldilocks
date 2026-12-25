import { useEffect } from "react";
import { Link, useParams } from "react-router";

import { BuyControl } from "../components/buy-control";
import { PriceHistory } from "../components/price-history";
import { Cell } from "../components/product-details-sheet";
import { ProductImage } from "../components/product-image";
import { RefreshPricesButton } from "../components/refresh-prices-button";
import { StockBadge } from "../components/stock-badge";
import { StoreLayout } from "../components/store-layout";
import { PRICE_NOTICE } from "../config/order-notices";
import sample from "../data/catalog.sample.json";
import { en } from "../i18n/en";
import { toCatalog, useCatalog, type PublicCatalog } from "../lib/catalog";
import { formatShortDate } from "../lib/dates";
import { formatEuro, formatEuroCents, formatWeight } from "../lib/format";
import { earliestReady } from "../lib/insights";
import { productJsonLd, productMeta, productPageState, productTitle } from "../lib/product-page";
import { useNow } from "../lib/use-now";

// The recorded catalogue supplies the facts for the prerendered head; live prices and stock load in the browser.
const recorded = toCatalog(sample as PublicCatalog).products;

export function meta({ params }: { params: { slug?: string } }) {
  return productMeta(recorded.find((p) => p.slug === params.slug));
}

/** One product on its own page: picture, facts, price and availability. */
export default function ProductPage() {
  const { slug } = useParams();
  const catalog = useCatalog();
  const now = useNow();
  const loading = catalog.loading === true;
  const product = catalog.products.find((p) => p.slug === slug);
  const ready = product && now && !loading ? earliestReady(product, now) : null;
  const state = productPageState(catalog, product !== undefined);
  const title = productTitle(state, product?.name);
  useEffect(() => {
    document.title = title;
  }, [title]);

  return (
    <StoreLayout>
      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
        <Link to="/buy" className="text-gold-text text-sm font-medium underline underline-offset-4">
          {en.productPage.back}
        </Link>

        {!product ? (
          <div role="status" className="mt-6 rounded-md border border-dashed px-6 py-16 text-center">
            {/* A product added after the last build is only known once the live catalogue arrives. */}
            <h1 className="font-heading text-2xl">{state === "loading" ? en.productPage.loading : state === "unavailable" ? en.productPage.unavailable : en.productPage.notFound}</h1>
            {state !== "loading" && <p className="text-muted-foreground mt-2 text-sm">{state === "unavailable" ? en.productPage.unavailableHint : en.productPage.notFoundHint}</p>}
          </div>
        ) : (
          <article className="mt-4 grid items-start gap-8 md:grid-cols-2">
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: productJsonLd(product) }} />
            <ProductImage src={product.imageUrl} alt={product.name} className="bg-muted/40 h-64 rounded-lg border p-6 md:h-96" />

            <div className="flex min-w-0 flex-col gap-5">
              <h1 className="font-heading text-3xl leading-tight md:text-4xl">{product.name}</h1>

              {catalog.state === "stale" && !loading && (
                <div role="status" className="bg-warning text-warning-text flex flex-wrap items-center gap-3 rounded-md border px-4 py-3 text-sm">
                  <span>{en.store.stalePrices}</span>
                  <RefreshPricesButton />
                </div>
              )}

              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                {product.sellPrice !== null ? (
                  <>
                    <span className="text-price-text text-3xl font-bold tabular-nums">{formatEuro(product.sellPrice)}</span>
                    {product.pricePerGram !== null && (
                      <span className="text-muted-foreground text-sm tabular-nums">
                        {formatEuroCents(product.pricePerGram)} {en.product.perGram}
                      </span>
                    )}
                  </>
                ) : (
                  <span className="text-muted-foreground">{loading ? en.ticker.loading : en.product.priceUnavailable}</span>
                )}
              </div>

              {!loading && (
                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <StockBadge product={product} />
                    {ready && <span className="text-muted-foreground text-xs">{en.product.readyOn(formatShortDate(ready))}</span>}
                    {product.lowStock && <span className="bg-warning text-warning-text rounded-sm px-1.5 py-0.5 text-[0.6875rem] font-semibold">{en.product.lastFew}</span>}
                  </div>
                  <p className="text-muted-foreground text-sm">{en.product.availabilityHint[product.availability]}</p>
                </div>
              )}

              <BuyControl product={product} />

              {product.shopDescription && <p className="text-sm leading-relaxed break-words whitespace-pre-line">{product.shopDescription}</p>}

              <dl className="bg-border grid grid-cols-2 gap-px overflow-hidden rounded-md border">
                <Cell label={en.product.metal}>{en.filters.metals[product.metal]}</Cell>
                <Cell label={en.product.type}>{en.product.typeTag[product.type]}</Cell>
                <Cell label={en.product.weight}>{formatWeight(product.weightGrams)}</Cell>
                {product.statedPurity && <Cell label={en.product.fineness}>{product.statedPurity}</Cell>}
                <Cell label={en.product.mint}>{product.mint ?? en.none}</Cell>
                <Cell label={en.product.sku}>
                  <span className="font-mono text-xs">{product.sku}</span>
                </Cell>
                {!product.statedPurity && <div aria-hidden="true" className="bg-card" />}
              </dl>

              <p className="text-muted-foreground text-xs">{PRICE_NOTICE}</p>
            </div>
          </article>
        )}

        {product && <PriceHistory metal={product.metal} />}
      </div>
    </StoreLayout>
  );
}
