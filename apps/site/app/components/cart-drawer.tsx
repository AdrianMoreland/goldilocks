import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { Button } from "@goldilocks/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@goldilocks/ui/sheet";

import { BRANCHES, getBranch, type BranchCode } from "../config/company";
import { PRICE_NOTICE } from "../config/order-notices";
import { en } from "../i18n/en";
import { stockLabel } from "../lib/availability";
import { canCheckOut, cartItemCount, markAdded, priceCart, useCart, useCartBranch, useCartDrawer, useLastAdded } from "../lib/cart";
import { useCatalog } from "../lib/catalog";
import { readinessAt, type ReadyLine } from "../lib/collection";
import { formatShortDate } from "../lib/dates";
import { formatEuro } from "../lib/format";
import { similarProducts } from "../lib/insights";
import type { StoreProduct } from "../lib/store-types";
import { useNow } from "../lib/use-now";
import { BiggerBarHint } from "./bigger-bar-hint";
import { CheckoutPaused } from "./checkout-paused";
import { EmptyCart } from "./empty-cart";
import { ProductImage } from "./product-image";
import { QuantityStepper } from "./quantity-stepper";

function readyChip(line: ReadyLine | undefined, branchName: string): { text: string; ok: boolean } | null {
  if (!line?.ready) return null;
  const date = formatShortDate(line.ready);
  if (line.kind === "here") return { text: en.drawer.readyAt(branchName, date), ok: true };
  if (line.kind === "moved") return { text: en.drawer.movedReady(branchName, date), ok: true };
  return { text: en.drawer.supplierReady(date), ok: false };
}

/** An in-stock alternative at the chosen branch for a supplier-order line: same metal and weight, cheapest first. */
function swapFor(product: StoreProduct | undefined, branch: BranchCode | null, products: StoreProduct[]) {
  if (!product || !branch || product.availability !== "supplier-order") return null;
  const held = similarProducts(product, products, 20).filter((s) => s.product.branches.includes(branch));
  return held.find((s) => s.product.type === product.type) ?? held[0] ?? null;
}

/** The cart as a slide-over: lines, Collect from, indicative total and the way on to the request page. */
export function CartDrawer() {
  const catalog = useCatalog();
  const cart = useCart();
  const drawer = useCartDrawer();
  const [branch, setBranch] = useCartBranch();
  const [lastAdded, setLastAdded] = useLastAdded();
  const now = useNow();
  const priced = priceCart(cart.lines, catalog.products);
  const blocked = !canCheckOut(priced, catalog.state);
  const title = useRef<HTMLHeadingElement>(null);
  const chosen = branch ? getBranch(branch) : undefined;
  const lineProducts = priced.lines.flatMap((l) => (l.product ? [l.product] : []));
  const readiness = chosen && now ? readinessAt(chosen, lineProducts, now) : null;
  const lineReady = (id: string) => readiness?.lines.find((l) => l.product.id === id);
  // "Just added" is for this opening of the drawer only.
  useEffect(() => {
    if (!drawer.open) setLastAdded(null);
  }, [drawer.open, setLastAdded]);
  const swap = (fromId: string, to: StoreProduct, quantity: number) => {
    cart.remove(fromId);
    cart.add(to, quantity);
    markAdded(to.id);
  };

  return (
    <Sheet open={drawer.open} onOpenChange={drawer.setOpen}>
      <SheetContent
        side="right"
        className="bg-background w-full gap-0 p-0 sm:max-w-[440px]"
        // Focus lands on the title, so a screen reader hears "Your cart, n items" and the first Tab reaches the lines.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          title.current?.focus();
        }}
      >
        <SheetHeader className="border-b px-5 py-4 pr-12">
          <SheetTitle ref={title} tabIndex={-1} className="font-heading flex items-baseline gap-2 text-2xl outline-hidden">
            {en.drawer.title}
            <span className="text-muted-foreground font-sans text-sm font-normal tracking-normal">{en.drawer.items(cartItemCount(cart.lines))}</span>
          </SheetTitle>
          <SheetDescription className="sr-only">{PRICE_NOTICE}</SheetDescription>
        </SheetHeader>

        {cart.lines.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center">
            <EmptyCart products={catalog.products}>
              <button type="button" className="focus-visible:ring-ring/50 mt-2 rounded-sm text-sm underline underline-offset-4 focus-visible:ring-[3px] focus-visible:outline-hidden" onClick={() => drawer.setOpen(false)}>
                {en.drawer.keepBrowsing}
              </button>
            </EmptyCart>
          </div>
        ) : (
          <>
            <div className="border-b px-5 py-3">
              <p id="drawer-collect" className="text-muted-foreground mb-2 text-xs font-semibold tracking-widest uppercase">
                {en.drawer.collectFrom}
              </p>
              <div role="group" aria-labelledby="drawer-collect" className="flex flex-wrap gap-2">
                {BRANCHES.map((b) => (
                  <button
                    key={b.code}
                    type="button"
                    aria-pressed={branch === b.code}
                    onClick={() => setBranch(branch === b.code ? null : b.code)}
                    className={`focus-visible:ring-ring/50 h-8 rounded-md border px-3 text-sm font-medium focus-visible:ring-[3px] focus-visible:outline-hidden ${branch === b.code ? "bg-primary text-primary-foreground border-primary" : "hover:border-gold"}`}
                  >
                    {b.shortName}
                  </button>
                ))}
              </div>
              {!branch && <p className="text-muted-foreground mt-2 text-xs">{en.drawer.decideLater}</p>}
            </div>
            <ul className="flex-1 divide-y overflow-y-auto" aria-label={en.drawer.title}>
              {priced.lines.map(({ line, product, unitPrice, lineTotal }) => {
                const chip = chosen ? readyChip(lineReady(line.productId), chosen.shortName) : null;
                const alt = swapFor(product, branch, catalog.products);
                const fresh = lastAdded === line.productId;
                return (
                <li key={line.productId} className={`flex gap-3 px-5 py-4 ${fresh ? "just-added" : ""}`}>
                  <ProductImage src={product?.imageUrl} alt="" className="bg-muted/50 size-[4.5rem] shrink-0 rounded-md p-1.5" />
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="text-sm leading-snug font-semibold">{line.name}</p>
                      <p className="text-sm font-bold tabular-nums">{lineTotal !== null ? formatEuro(lineTotal) : en.none}</p>
                    </div>
                    {fresh && <p className="text-gold-text -mt-1 text-xs font-semibold">{en.drawer.justAdded}</p>}
                    {chip ? (
                      <p className="flex flex-wrap items-center gap-x-2 text-xs tabular-nums">
                        <span className={`inline-flex items-center gap-1.5 rounded-sm px-1.5 py-0.5 font-semibold ${chip.ok ? "bg-secondary" : "bg-warning text-warning-text"}`}>
                          <span aria-hidden="true" className={`size-1.5 rounded-full ${chip.ok ? "bg-emerald-500" : "bg-current"}`} />
                          {chip.text}
                        </span>
                        {unitPrice !== null && line.quantity > 1 && <span className="text-muted-foreground">{en.drawer.each(formatEuro(unitPrice))}</span>}
                      </p>
                    ) : (
                      <p className="text-muted-foreground text-xs tabular-nums">
                        {product ? stockLabel(product) : en.cart.unavailableLine}
                        {unitPrice !== null && ` · ${en.drawer.each(formatEuro(unitPrice))}`}
                      </p>
                    )}
                    <div className="flex items-center justify-between gap-3">
                      <QuantityStepper size="sm" value={line.quantity} onChange={(q) => cart.setQuantity(line.productId, q)} label={en.product.quantityOf(line.name)} />
                      <button type="button" className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 rounded-sm text-xs underline underline-offset-4 focus-visible:ring-[3px] focus-visible:outline-hidden" aria-label={en.cart.remove(line.name)} onClick={() => cart.remove(line.productId)}>
                        {en.cart.removeButton}
                      </button>
                    </div>
                    {alt && chosen && (
                      <button type="button" onClick={() => swap(line.productId, alt.product, line.quantity)} aria-label={en.drawer.swapLabel(line.name, alt.product.name)} className="text-gold-text focus-visible:ring-ring/50 w-fit rounded-sm text-left text-xs underline underline-offset-4 focus-visible:ring-[3px] focus-visible:outline-hidden">
                        {en.drawer.swap(alt.product.name, chosen.shortName, alt.delta < 0 ? en.drawer.less(formatEuro(-alt.delta * line.quantity)) : alt.delta > 0 ? en.drawer.more(formatEuro(alt.delta * line.quantity)) : en.drawer.same)}
                      </button>
                    )}
                    {!blocked && <BiggerBarHint line={line} product={product} products={catalog.products} />}
                  </div>
                </li>
                );
              })}
            </ul>

            <div className="bg-card flex flex-col gap-4 border-t px-5 pt-4 pb-5">
              <div className="flex items-baseline justify-between gap-4">
                <p className="text-sm font-medium">{en.cart.total}</p>
                <p className="text-price-text text-2xl font-bold tabular-nums">{priced.total !== null ? formatEuro(priced.total) : en.none}</p>
              </div>
              {readiness?.readyBy && chosen && <p className="-mt-2 text-sm">{en.drawer.everythingAt(chosen.shortName, formatShortDate(readiness.readyBy))}</p>}
              <p className="bg-warning text-warning-text rounded-md border border-current/20 px-3 py-2 text-xs leading-relaxed">
                {PRICE_NOTICE} {en.drawer.notice}
              </p>
              {blocked && <CheckoutPaused catalog={catalog} className="text-destructive text-sm" />}
              <Button asChild={!blocked} size="lg" className="w-full" disabled={blocked}>
                {blocked ? (
                  <span>{en.drawer.continue}</span>
                ) : (
                  <Link to="/checkout" onClick={() => drawer.setOpen(false)}>
                    {en.drawer.continue}
                  </Link>
                )}
              </Button>
              <button type="button" className="focus-visible:ring-ring/50 mx-auto rounded-sm text-sm underline underline-offset-4 focus-visible:ring-[3px] focus-visible:outline-hidden" onClick={() => drawer.setOpen(false)}>
                {en.drawer.keepBrowsing}
              </button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

/** On a phone, once the cart has items: a bar fixed to the bottom that opens the drawer. */
export function CartBar() {
  const catalog = useCatalog();
  const cart = useCart();
  const drawer = useCartDrawer();
  if (cart.count === 0) return null;
  const { total } = priceCart(cart.lines, catalog.products);
  const shown = total !== null ? formatEuro(total) : en.none;
  return (
    <div className="bg-background/95 fixed inset-x-0 bottom-0 z-40 border-t p-3 backdrop-blur md:hidden print:hidden">
      <Button type="button" size="lg" className="w-full justify-between text-base" aria-label={en.drawer.barLabel(cart.count, shown)} onClick={drawer.show}>
        <span className="tabular-nums">{en.drawer.bar(cart.count, shown)}</span>
        <span aria-hidden="true">→</span>
      </Button>
    </div>
  );
}
