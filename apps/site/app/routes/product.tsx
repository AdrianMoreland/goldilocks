import { useState } from "react";
import { Link, useLocation } from "react-router";
import { Button } from "@goldilocks/ui/button";

import { BuyControl, canBuy } from "../components/buy-control";
import { ProductCard, formatPremium, shortMint } from "../components/product-card";
import { ProductImage } from "../components/product-image";
import { QuantityStepper } from "../components/quantity-stepper";
import { Tabs } from "../components/shop/tabs";
import { StockBadge } from "../components/stock-badge";
import { StoreLayout } from "../components/store-layout";
import { BRANCHES, SUPPLIER_ORDER_DAYS } from "../config/company";
import { FACTS } from "../config/facts";
import sample from "../data/catalog.sample.json";
import { en } from "../i18n/en";
import { shop } from "../i18n/shop";
import { markAdded, useCart, useCartDrawer } from "../lib/cart";
import { toCatalog, useCatalog, type PublicCatalog } from "../lib/catalog";
import { vatStatus } from "../lib/compare-rank";
import { formatShortDate } from "../lib/dates";
import { formatEuro, formatEuroCents } from "../lib/format";
import { earliestReady, premiumOverSpot, premiumPerGram, productStory, relatedProducts, sizeSiblings, weightLabel } from "../lib/insights";
import { productCategory, productListPath, productPath, productSlugFromPath } from "../lib/product-path";
import { buildMeta } from "../lib/seo";
import type { StoreProduct } from "../lib/store-types";
import { useNow } from "../lib/use-now";

// The recorded catalogue gives each prerendered page its title and description; live prices come in the browser.
const STATIC_PRODUCTS = toCatalog(sample as PublicCatalog).products;

export function meta({ location }: { location: { pathname: string } }) {
  const slug = productSlugFromPath(location.pathname);
  const product = STATIC_PRODUCTS.find((p) => p.slug === slug);
  if (!product) return [{ title: shop.product.metaFallback }, { name: "robots", content: "noindex" }];
  return buildMeta({
    title: product.name,
    description: `${productStory(product)} Collect in branch at a price based on the live ${product.metal} spot rate. ${FACTS.priceNotice.value}`,
    path: productPath(product),
    image: product.imageUrl,
  });
}

const check = (
  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-gold-text mt-0.5 shrink-0">
    <path d="m5 12 5 5 9-10" />
  </svg>
);

const chevron = (
  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-muted-foreground shrink-0">
    <path d="m9 6 6 6-6 6" />
  </svg>
);

function Breadcrumb({ product }: { product: StoreProduct }) {
  const metal = en.filters.metals[product.metal];
  const crumbs = [
    { label: shop.product.shop, to: "/buy/" },
    { label: product.metal === "platinum" || product.metal === "palladium" ? `${en.filters.metals.platinum} & ${en.filters.metals.palladium}` : metal, to: `/buy/${productCategory(product.metal)}/` },
    { label: en.filters.types[product.type], to: productListPath(product) },
  ];
  return (
    <nav aria-label={shop.product.breadcrumb} className="text-sm">
      <ol className="text-muted-foreground flex flex-wrap items-center gap-x-1.5 gap-y-1">
        {crumbs.map((c) => (
          <li key={c.to} className="flex items-center gap-1.5">
            <Link to={c.to} className="hover:text-foreground focus-visible:ring-ring/50 rounded-sm underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:outline-hidden">
              {c.label}
            </Link>
            {chevron}
          </li>
        ))}
        <li aria-current="page" className="text-foreground font-medium">
          {product.name}
        </li>
      </ol>
    </nav>
  );
}

/** Quantity, then one Add button with the price on it; a product that cannot be ordered shows Ask us instead. */
function AddToCart({ product }: { product: StoreProduct }) {
  const cart = useCart();
  const drawer = useCartDrawer();
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState<number | null>(null);
  if (!canBuy(product)) return <BuyControl product={product} />;
  const total = product.sellPrice !== null ? product.sellPrice * qty : null;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <span id="qty-label" className="text-sm font-medium">
          {shop.product.quantity}
        </span>
        <QuantityStepper value={qty} onChange={setQty} label={en.product.quantityOf(product.name)} className="h-11" />
      </div>
      <Button
        type="button"
        size="lg"
        className="h-12 w-full rounded-xl text-base tabular-nums"
        onClick={() => {
          cart.add(product, qty);
          markAdded(product.id);
          setAdded(qty);
        }}
      >
        {total !== null ? shop.product.add(formatEuro(total)) : shop.product.addNoPrice}
      </Button>
      <p role="status" className="text-muted-foreground min-h-5 text-sm">
        {added !== null && (
          <>
            {shop.product.addedLine(product.name, added)}{" "}
            <button type="button" onClick={drawer.show} className="text-gold-text focus-visible:ring-ring/50 rounded-sm underline underline-offset-4 focus-visible:ring-[3px] focus-visible:outline-hidden">
              {shop.product.openCart}
            </button>
          </>
        )}
      </p>
    </div>
  );
}

function SpecRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="border-hairline grid grid-cols-[minmax(0,10rem)_1fr] gap-4 border-b py-3 text-sm last:border-b-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums">{children}</dd>
    </div>
  );
}

function ProductBody({ product, catalog, now }: { product: StoreProduct; catalog: ReturnType<typeof useCatalog>; now: Date | null }) {
  const spot = catalog.spot.find((s) => s.metal === product.metal);
  const premium = premiumOverSpot(product, catalog.spot);
  const perGramOver = premiumPerGram(product, catalog.spot);
  const sizes = sizeSiblings(product, catalog.products);
  const related = relatedProducts(product, catalog.products);
  const vat = vatStatus(product.metal);
  const ready = now ? earliestReady(product, now) : null;
  const metalLabel = en.filters.metals[product.metal];

  const description = (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex max-w-prose flex-col gap-4 text-base leading-7">
        <p>
          {productStory(product)} {en.product.availabilityHint[product.availability]}
        </p>
        {product.sellPrice !== null && premium !== null && perGramOver !== null && (
          <p>
            {shop.product.breakdownLine(formatPremium(premium), formatEuroCents(perGramOver))} {en.product.breakdownNote}
          </p>
        )}
        <ul className="flex flex-col gap-2 text-[0.9375rem]">
          {[
            `${en.product.weight}: ${weightLabel(product.weightGrams)}`,
            product.purity ? `${en.product.fineness}: ${product.purity}` : null,
            product.mint ? `${en.product.mint}: ${product.mint}` : null,
            vat !== "unknown" ? shop.product.vat[vat === "free" ? "free" : "applies"] : null,
            FACTS.delivery.value,
          ]
            .filter((line): line is string => !!line)
            .map((line) => (
              <li key={line} className="flex gap-2.5">
                {check}
                {line}
              </li>
            ))}
        </ul>
      </div>
    </div>
  );

  const specifications = (
    <dl className="max-w-2xl">
      <SpecRow label={en.product.metal}>{metalLabel}</SpecRow>
      <SpecRow label={en.product.type}>{en.product.typeTag[product.type]}</SpecRow>
      <SpecRow label={en.product.weight}>{weightLabel(product.weightGrams)}</SpecRow>
      <SpecRow label={en.product.fineness}>{product.purity ?? en.none}</SpecRow>
      {product.mint && <SpecRow label={en.product.mint}>{product.mint}</SpecRow>}
      <SpecRow label={en.product.sku}>
        <span className="font-mono text-xs">{product.sku}</span>
      </SpecRow>
      <SpecRow label={en.product.pricePerGram}>{product.pricePerGram !== null ? formatEuroCents(product.pricePerGram) : en.none}</SpecRow>
      {spot && product.sellPrice !== null && <SpecRow label={en.product.spot(metalLabel)}>{formatEuroCents(spot.price)}</SpecRow>}
      {premium !== null && <SpecRow label={en.store.compare.overSpot}>{formatPremium(premium)}</SpecRow>}
      <SpecRow label="VAT">{shop.product.vat[vat === "free" ? "free" : vat === "applies" ? "applies" : "unknown"]}</SpecRow>
    </dl>
  );

  const delivery = (
    <div className="grid max-w-3xl gap-6">
      <div>
        <h3 className="text-base">{shop.product.deliveryTitle}</h3>
        <p className="mt-2 text-sm leading-6">{shop.product.deliveryIntro}</p>
        <p className="text-muted-foreground mt-2 text-sm leading-6">{FACTS.orderWait.value}</p>
        <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <StockBadge product={product} />
          {ready && <span className="text-muted-foreground tabular-nums">{en.product.readyOn(formatShortDate(ready))}</span>}
          {product.availability === "supplier-order" && <span className="text-muted-foreground">{en.product.days(SUPPLIER_ORDER_DAYS.max)}</span>}
        </p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-3">
        {BRANCHES.map((b) => (
          <li key={b.code} className="border-hairline rounded-xl border border-dashed p-4 text-sm">
            <p className="font-semibold">{b.name}</p>
            <p className="text-muted-foreground mt-1 text-xs leading-5">{b.address}</p>
            <p className="mt-2 text-xs">{product.branches.includes(b.code) ? en.product.availability["in-stock"] : product.availability === "in-stock" ? "Moved from another branch" : en.product.availability[product.availability]}</p>
          </li>
        ))}
      </ul>
    </div>
  );

  const relatedPanel =
    related.length === 0 ? (
      <p className="text-muted-foreground text-sm">{shop.product.relatedEmpty}</p>
    ) : (
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {related.map((p) => (
          <li key={p.id} className="flex">
            <ProductCard product={p} products={catalog.products} spot={catalog.spot} now={now} />
          </li>
        ))}
      </ul>
    );

  const trust = [
    { title: shop.product.trust.collect.title, text: FACTS.delivery.value },
    { title: shop.product.trust.quote.title, text: FACTS.priceNotice.value },
    vat === "free"
      ? { title: shop.product.trust.vat.gold.title, text: FACTS.vatFree.gold.value }
      : vat === "applies"
        ? { title: shop.product.trust.vat.silver.title, text: "Silver you collect carries VAT." }
        : { title: shop.product.trust.vat.other.title, text: shop.product.trust.vat.other.text },
  ];

  return (
    <>
      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-14">
        <div className="bg-gold-soft/60 relative flex aspect-square items-center justify-center overflow-hidden rounded-3xl border">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(55%_65%_at_50%_45%,rgb(255_255_255/0.6),transparent)] dark:bg-[radial-gradient(55%_65%_at_50%_45%,rgb(255_255_255/0.07),transparent)]" />
          <ProductImage src={product.imageUrl} alt={product.name} className="relative size-full p-8 sm:p-12" />
          {product.lowStock && <span className="bg-warning text-warning-text absolute top-4 left-4 rounded-full px-3 py-1 text-xs font-semibold">{en.product.lastFew}</span>}
        </div>

        <div className="flex min-w-0 flex-col">
          <p className="text-muted-foreground flex items-center gap-2 text-sm">
            {metalLabel}
            <span aria-hidden="true" className="bg-muted-foreground/50 size-1 rounded-full" />
            {en.product.typeTag[product.type]}
            {product.mint && (
              <>
                <span aria-hidden="true" className="bg-muted-foreground/50 size-1 rounded-full" />
                {shortMint(product.mint)}
              </>
            )}
          </p>
          <h1 className="mt-2 text-3xl leading-tight sm:text-4xl">{product.name}</h1>
          <p className="text-muted-foreground mt-3 text-base leading-7">{productStory(product)}</p>

          <div className="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            {product.sellPrice !== null ? (
              <>
                <span className="font-heading text-4xl font-semibold tabular-nums" data-figure>
                  {formatEuro(product.sellPrice)}
                </span>
                <span className="text-muted-foreground text-sm tabular-nums">
                  {product.pricePerGram !== null && `${formatEuroCents(product.pricePerGram)} ${en.product.perGram}`}
                  {premium !== null && ` · ${en.product.overSpot(formatPremium(premium))}`}
                </span>
              </>
            ) : (
              <span className="text-muted-foreground">{en.product.priceUnavailable}</span>
            )}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
            <StockBadge product={product} />
            {ready && <span className="text-muted-foreground text-xs tabular-nums">{en.product.readyOn(formatShortDate(ready))}</span>}
          </div>

          <div className="border-hairline mt-6 border-t pt-6">
            {sizes.length > 0 && (
              <fieldset className="mb-6">
                <legend className="mb-3 text-sm">
                  <span className="font-medium">{shop.product.weightOption}</span> <span className="text-muted-foreground">{weightLabel(product.weightGrams)}</span>
                </legend>
                <div className="flex flex-wrap gap-2">
                  {sizes.map((s) => {
                    const current = s.id === product.id;
                    return (
                      <Link
                        key={s.id}
                        to={productPath(s)}
                        replace
                        aria-current={current ? "page" : undefined}
                        className={`focus-visible:ring-ring/50 inline-flex h-11 min-w-14 items-center justify-center rounded-lg border px-3 text-sm font-medium tabular-nums focus-visible:ring-[3px] focus-visible:outline-hidden ${current ? "border-primary bg-primary text-primary-foreground" : "hover:border-gold"} ${s.availability === "unavailable" && !current ? "text-muted-foreground line-through" : ""}`}
                      >
                        {weightLabel(s.weightGrams)}
                      </Link>
                    );
                  })}
                </div>
              </fieldset>
            )}
            <AddToCart product={product} />
          </div>

          <ul className="mt-6 grid gap-3 sm:grid-cols-3">
            {trust.map((t) => (
              <li key={t.title} className="border-hairline rounded-xl border border-dashed p-3 text-sm">
                <p className="font-semibold">{t.title}</p>
                <p className="text-muted-foreground mt-1 text-xs leading-5">{t.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <Tabs
        className="mt-14"
        label={shop.product.tabs.label}
        items={[
          { id: "description", label: shop.product.tabs.description, content: description },
          { id: "specifications", label: shop.product.tabs.specifications, content: specifications },
          { id: "delivery", label: shop.product.tabs.delivery, content: delivery },
          { id: "related", label: shop.product.tabs.related, content: relatedPanel },
        ]}
      />
      <p className="text-muted-foreground mt-8 text-xs">{FACTS.priceNotice.value}</p>
    </>
  );
}

export default function ProductPage() {
  const { pathname } = useLocation();
  const catalog = useCatalog();
  const now = useNow();
  const slug = productSlugFromPath(pathname);
  const product = catalog.products.find((p) => p.slug === slug);

  return (
    <StoreLayout>
      <div className="mx-auto max-w-[1312px] px-4 py-8 sm:px-6 lg:px-8 lg:py-10 xl:px-20">
        {product ? (
          <>
            <Breadcrumb product={product} />
            <ProductBody key={product.id} product={product} catalog={catalog} now={now} />
          </>
        ) : (
          <div className="mx-auto max-w-xl py-16 text-center">
            <h1 className="text-3xl">{shop.product.notFoundTitle}</h1>
            <p className="text-muted-foreground mt-3">{shop.product.notFoundText}</p>
            <Button asChild className="mt-6">
              <Link to="/buy/">{shop.product.notFoundCta}</Link>
            </Button>
          </div>
        )}
      </div>
    </StoreLayout>
  );
}
