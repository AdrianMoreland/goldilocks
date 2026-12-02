import { useRef } from "react";
import { Link } from "react-router";
import { Button } from "@goldilocks/ui/button";
import { Label } from "@goldilocks/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@goldilocks/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@goldilocks/ui/sheet";

import { BRANCHES, isBranchCode } from "../config/company";
import { PRICE_NOTICE } from "../config/order-notices";
import { en } from "../i18n/en";
import { stockLabel } from "../lib/availability";
import { cartItemCount, priceCart, useCart, useCartBranch, useCartDrawer } from "../lib/cart";
import { useCatalog } from "../lib/catalog";
import { formatEuro } from "../lib/format";
import { ProductImage } from "./product-image";
import { QuantityStepper } from "./quantity-stepper";

const LATER = "later";

/** The cart as a slide-over: lines, Collect from, indicative total and the way on to the request page. */
export function CartDrawer() {
  const catalog = useCatalog();
  const cart = useCart();
  const drawer = useCartDrawer();
  const [branch, setBranch] = useCartBranch();
  const priced = priceCart(cart.lines, catalog.products);
  const blocked = priced.total === null;
  const title = useRef<HTMLHeadingElement>(null);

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
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
            <p className="font-heading text-xl">{en.cart.empty}</p>
            <p className="text-muted-foreground text-sm">{en.cart.emptyHint}</p>
            <Button type="button" variant="outline" className="mt-2" onClick={() => drawer.setOpen(false)}>
              {en.drawer.keepBrowsing}
            </Button>
          </div>
        ) : (
          <>
            <ul className="flex-1 divide-y overflow-y-auto px-5" aria-label={en.drawer.title}>
              {priced.lines.map(({ line, product, unitPrice, lineTotal }) => (
                <li key={line.productId} className="flex gap-3 py-4">
                  <ProductImage src={product?.imageUrl} alt="" className="bg-muted/50 size-[4.5rem] shrink-0 rounded-md p-1.5" />
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="text-sm leading-snug font-semibold">{line.name}</p>
                      <p className="text-sm font-bold tabular-nums">{lineTotal !== null ? formatEuro(lineTotal) : en.none}</p>
                    </div>
                    <p className="text-muted-foreground text-xs tabular-nums">
                      {product ? stockLabel(product) : en.cart.unavailableLine}
                      {unitPrice !== null && ` · ${en.drawer.each(formatEuro(unitPrice))}`}
                    </p>
                    <div className="flex items-center justify-between gap-3">
                      <QuantityStepper size="sm" value={line.quantity} onChange={(q) => cart.setQuantity(line.productId, q)} label={en.product.quantityOf(line.name)} />
                      <button type="button" className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 rounded-sm text-xs underline underline-offset-4 focus-visible:ring-[3px] focus-visible:outline-hidden" aria-label={en.cart.remove(line.name)} onClick={() => cart.remove(line.productId)}>
                        {en.cart.removeButton}
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            <div className="bg-card flex flex-col gap-4 border-t px-5 pt-4 pb-5">
              <div className="flex flex-col gap-2">
                <Label htmlFor="drawer-collect">{en.drawer.collectFrom}</Label>
                <Select value={branch ?? LATER} onValueChange={(v) => setBranch(isBranchCode(v) ? v : null)}>
                  <SelectTrigger id="drawer-collect" className="bg-background dark:bg-background w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={LATER}>{en.drawer.decideLater}</SelectItem>
                    {BRANCHES.map((b) => (
                      <SelectItem key={b.code} value={b.code}>
                        {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <p className="text-sm font-medium">{en.cart.total}</p>
                <p className="text-price-text text-2xl font-bold tabular-nums">{priced.total !== null ? formatEuro(priced.total) : en.none}</p>
              </div>
              <p className="bg-warning text-warning-text rounded-md border border-current/20 px-3 py-2 text-xs leading-relaxed">
                {PRICE_NOTICE} {en.drawer.notice}
              </p>
              {blocked && (
                <p role="status" className="text-destructive text-sm">
                  {catalog.state === "stale" ? en.cart.stale : en.cart.lineUnavailable}
                </p>
              )}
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
