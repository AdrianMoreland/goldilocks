import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { Button } from "@goldilocks/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@goldilocks/ui/sheet";

import { BRANCHES, getBranch, type BranchCode } from "../config/company";
import { PRICE_NOTICE } from "../config/order-notices";
import { en } from "../i18n/en";
import { shop } from "../i18n/shop";
import { productPath } from "../lib/product-path";
import { stockLabel } from "../lib/availability";
import { cartItemCount, markAdded, priceCart, useCart, useCartBranch, useCartDrawer, useLastAdded } from "../lib/cart";
import { useCatalog } from "../lib/catalog";
import { readinessAt, type ReadyLine } from "../lib/collection";
import { formatShortDate } from "../lib/dates";
import { formatEuro } from "../lib/format";
import { similarProducts } from "../lib/insights";
import type { StoreProduct } from "../lib/store-types";
import { useNow } from "../lib/use-now";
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
  const blocked = priced.total === null;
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
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {(() => {
                const fresh = priced.lines.find((l) => l.line.productId === lastAdded);
                const rest = priced.lines.filter((l) => l !== fresh);
                const renderLine = ({ line, product, unitPrice, lineTotal }: (typeof priced.lines)[number], highlighted: boolean) => {
                  const chip = chosen ? readyChip(lineReady(line.productId), chosen.shortName) : null;
                  const alt = swapFor(product, branch, catalog.products);
                  return (
                    <li key={line.productId} className={highlighted ? "border-gold bg-gold-soft/70 rounded-2xl border p-3 just-added" : "border-hairline border-b py-4 first:pt-0 last:border-b-0"}>
                      <div className="flex gap-3">
                        <ProductImage src={product?.imageUrl} alt="" className="bg-gold-soft/60 size-16 shrink-0 rounded-xl p-1.5" />
                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              {product && <p className="text-muted-foreground text-[0.6875rem] font-semibold tracking-widest uppercase">{shop.cart.category(en.filters.metals[product.metal], en.product.typeTag[product.type])}</p>}
                              <p className="text-sm leading-snug font-semibold">
                                {product ? (
                                  <Link to={productPath(product)} onClick={() => drawer.setOpen(false)} className="hover:text-gold-text rounded-sm">
                                    {line.name}
                                  </Link>
                                ) : (
                                  line.name
                                )}
                              </p>
                            </div>
                            <p className="text-sm font-semibold tabular-nums">{lineTotal !== null ? formatEuro(lineTotal) : en.none}</p>
                          </div>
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
                          <div className="mt-1 flex items-center justify-between gap-3">
                            <QuantityStepper size="sm" value={line.quantity} min={0} onChange={(q) => (q === 0 ? cart.remove(line.productId) : cart.setQuantity(line.productId, q))} label={en.product.quantityOf(line.name)} />
                            <button type="button" className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 min-h-11 rounded-sm px-1 text-xs underline underline-offset-4 focus-visible:ring-[3px] focus-visible:outline-hidden" aria-label={en.cart.remove(line.name)} onClick={() => cart.remove(line.productId)}>
                              {en.cart.removeButton}
                            </button>
                          </div>
                        </div>
                      </div>
                      {alt && chosen && (
                        <button type="button" onClick={() => swap(line.productId, alt.product, line.quantity)} aria-label={en.drawer.swapLabel(line.name, alt.product.name)} className="text-gold-text focus-visible:ring-ring/50 mt-2 w-fit rounded-sm text-left text-xs underline underline-offset-4 focus-visible:ring-[3px] focus-visible:outline-hidden">
                          {en.drawer.swap(alt.product.name, chosen.shortName, alt.delta < 0 ? en.drawer.less(formatEuro(-alt.delta * line.quantity)) : alt.delta > 0 ? en.drawer.more(formatEuro(alt.delta * line.quantity)) : en.drawer.same)}
                        </button>
                      )}
                    </li>
                  );
                };
                return (
                  <>
                    {fresh && (
                      <section aria-label={shop.cart.justAdded}>
                        <p className="mb-2 flex items-center gap-2 text-xs">
                          <span className="bg-gold-soft text-gold-text rounded-full px-2 py-0.5 font-semibold">✓ {shop.cart.justAdded}</span>
                        </p>
                        <ul>{renderLine(fresh, true)}</ul>
                      </section>
                    )}
                    {rest.length > 0 && (
                      <section aria-label={en.drawer.title} className={fresh ? "mt-5" : ""}>
                        {fresh && <p className="text-muted-foreground mb-2 text-[0.6875rem] font-semibold tracking-widest uppercase">{shop.cart.alsoIn(rest.length)}</p>}
                        <ul>{rest.map((l) => renderLine(l, false))}</ul>
                      </section>
                    )}
                  </>
                );
              })()}
            </div>

            <div className="bg-secondary/60 flex flex-col gap-3 border-t px-5 pt-4 pb-5">
              <div className="flex items-baseline justify-between gap-4">
                <p className="text-muted-foreground text-sm">{en.cart.total}</p>
                <p className="text-price-text text-2xl font-bold tabular-nums">{priced.total !== null ? formatEuro(priced.total) : en.none}</p>
              </div>
              {readiness?.readyBy && chosen && <p className="-mt-2 text-sm">{en.drawer.everythingAt(chosen.shortName, formatShortDate(readiness.readyBy))}</p>}
              <p className="text-muted-foreground text-xs leading-relaxed">
                {PRICE_NOTICE} {en.drawer.notice}
              </p>
              {blocked && (
                <p role="status" className="text-destructive text-sm">
                  {catalog.state === "stale" ? en.cart.stale : en.cart.lineUnavailable}
                </p>
              )}
              <div className="grid grid-cols-[auto_1fr] gap-3">
                <Button asChild variant="outline" size="lg" className="rounded-lg">
                  <Link to="/cart" onClick={() => drawer.setOpen(false)}>
                    {shop.cart.viewCart}
                  </Link>
                </Button>
                <Button asChild={!blocked} size="lg" className="rounded-lg" disabled={blocked}>
                  {blocked ? (
                    <span>{en.drawer.continue}</span>
                  ) : (
                    <Link to="/checkout" onClick={() => drawer.setOpen(false)}>
                      {en.drawer.continue} <span aria-hidden="true">→</span>
                    </Link>
                  )}
                </Button>
              </div>
              <button type="button" className="focus-visible:ring-ring/50 mx-auto min-h-11 rounded-sm text-sm underline underline-offset-4 focus-visible:ring-[3px] focus-visible:outline-hidden" onClick={() => drawer.setOpen(false)}>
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
