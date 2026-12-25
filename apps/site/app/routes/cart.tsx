import { Link } from "react-router";
import { Button } from "@goldilocks/ui/button";

import { BiggerBarHint } from "../components/bigger-bar-hint";
import { CheckoutPaused } from "../components/checkout-paused";
import { EmptyCart } from "../components/empty-cart";
import { ProductImage } from "../components/product-image";
import { QuantityStepper } from "../components/quantity-stepper";
import { StoreLayout } from "../components/store-layout";
import { en } from "../i18n/en";
import { stockLabel } from "../lib/availability";
import { canCheckOut, priceCart } from "../lib/cart";
import { useCart } from "../lib/cart";
import { useCatalog } from "../lib/catalog";
import { formatEuro } from "../lib/format";

export function meta() {
  return [{ title: en.cart.metaTitle }];
}

export default function Cart() {
  const catalog = useCatalog();
  const cart = useCart();
  const priced = priceCart(cart.lines, catalog.products);
  const blocked = !canCheckOut(priced, catalog.state);

  return (
    <StoreLayout>
      <div className="mx-auto max-w-5xl px-6 py-10">
        <h1 className="text-4xl">{en.cart.title}</h1>

        {cart.lines.length === 0 ? (
          <div className="mt-8 rounded-md border border-dashed px-6 py-12">
            <EmptyCart products={catalog.products}>
              <Button asChild className="mt-4">
                <Link to="/buy">{en.cart.backToStore}</Link>
              </Button>
            </EmptyCart>
          </div>
        ) : (
          <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_320px]">
            <ul className="bg-card divide-y rounded-lg border" aria-label={en.cart.title}>
              {priced.lines.map(({ line, product, unitPrice, lineTotal }) => (
                <li key={line.productId} className="flex flex-wrap items-center gap-4 p-4">
                  <ProductImage src={product?.imageUrl} alt="" className="bg-muted/50 size-20 shrink-0 rounded-md p-2 text-xs" />
                  <div className="min-w-40 flex-1">
                    <Link to={`/buy?product=${encodeURIComponent(line.slug)}`} className="hover:text-gold-text font-semibold underline-offset-4 hover:underline">
                      {line.name}
                    </Link>
                    <p className="text-muted-foreground text-sm tabular-nums">
                      {product ? `${stockLabel(product)} · ` : ""}
                      {unitPrice !== null ? en.cart.each(formatEuro(unitPrice)) : en.cart.unavailableLine}
                    </p>
                    <Button type="button" variant="link" size="sm" className="text-muted-foreground hover:text-foreground h-auto px-0 py-0.5 text-xs" aria-label={en.cart.remove(line.name)} onClick={() => cart.remove(line.productId)}>
                      {en.cart.removeButton}
                    </Button>
                    {!blocked && <BiggerBarHint line={line} product={product} products={catalog.products} />}
                  </div>
                  <QuantityStepper value={line.quantity} onChange={(q) => cart.setQuantity(line.productId, q)} label={en.product.quantityOf(line.name)} />
                  <p className="w-24 text-right font-bold tabular-nums">{lineTotal !== null ? formatEuro(lineTotal) : en.none}</p>
                </li>
              ))}
            </ul>

            <aside className="bg-card h-fit rounded-lg border p-5" aria-label={en.cart.total}>
              <div className="flex items-baseline justify-between gap-4">
                <p className="text-sm font-semibold">{en.cart.total}</p>
                <p className="text-price-text text-2xl font-semibold tabular-nums">{priced.total !== null ? formatEuro(priced.total) : en.none}</p>
              </div>
              <p className="text-muted-foreground mt-3 text-sm">{en.cart.notice}</p>
              {blocked && <CheckoutPaused catalog={catalog} className="bg-warning text-warning-text mt-3 rounded-md border px-3 py-2 text-sm" />}
              <Button asChild={!blocked} className="mt-5 w-full" disabled={blocked}>
                {blocked ? <span>{en.drawer.continue}</span> : <Link to="/checkout">{en.drawer.continue}</Link>}
              </Button>
              <Button asChild variant="link" className="text-gold-text mt-1 w-full underline decoration-1 underline-offset-4">
                <Link to="/buy">{en.cart.continueShopping}</Link>
              </Button>
            </aside>
          </div>
        )}
      </div>
    </StoreLayout>
  );
}
