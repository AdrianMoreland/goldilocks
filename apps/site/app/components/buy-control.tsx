import { Button } from "@goldilocks/ui/button";

import { COMPANY } from "../config/company";
import { en } from "../i18n/en";
import { markAdded, useCart, useCartDrawer } from "../lib/cart";
import type { StoreProduct } from "../lib/store-types";
import { QuantityStepper } from "./quantity-stepper";

export const canBuy = (product: StoreProduct) => product.availability !== "unavailable" && product.sellPrice !== null;

export interface BuyControlProps {
  product: StoreProduct;
  /** "card" fills the width; "row" is compact for the table. */
  layout?: "card" | "row";
  /** Called after the first Add to cart (the store announces it to screen readers). */
  onAdded?: (product: StoreProduct) => void;
}

/**
 * One Add to cart button that becomes a − n + stepper with "In your cart" once the product is in the cart. The first
 * add opens the cart drawer. Unavailable products offer "Ask us about this" (WhatsApp) instead.
 */
export function BuyControl({ product, layout = "card", onAdded }: BuyControlProps) {
  const cart = useCart();
  const drawer = useCartDrawer();
  const line = cart.lines.find((l) => l.productId === product.id);
  const row = layout === "row";

  if (product.availability === "unavailable") {
    // No restock list yet: the button opens an email to the desk with the product filled in.
    const mail = `mailto:${COMPANY.email}?subject=${encodeURIComponent(en.product.notifySubject(product.name))}&body=${encodeURIComponent(en.product.notifyBody(product.name))}`;
    return (
      <div className={`flex flex-col gap-1.5 ${row ? "items-end" : ""}`}>
        <Button asChild variant="outline" size={row ? "sm" : "default"} className={row ? "" : "w-full"}>
          <a href={mail} aria-label={en.product.notifyFor(product.name)}>
            {row ? en.product.askUs : en.product.notifyMe}
          </a>
        </Button>
        {!row && (
          <a href={COMPANY.whatsapp.href} target="_blank" rel="noopener" className="text-gold-text w-fit text-xs underline underline-offset-4" aria-label={en.product.askUsFor(product.name)}>
            {en.product.orWhatsApp}
          </a>
        )}
      </div>
    );
  }

  if (line) {
    return (
      <div className={`flex items-center gap-3 ${row ? "justify-end" : ""}`}>
        <QuantityStepper
          value={line.quantity}
          min={0}
          size={row ? "sm" : "md"}
          label={en.product.quantityOf(product.name)}
          onChange={(q) => (q === 0 ? cart.remove(product.id) : cart.setQuantity(product.id, q))}
        />
        <span className={`text-sm font-medium whitespace-nowrap ${row ? "sr-only 2xl:not-sr-only" : ""}`}>{en.product.inYourCart}</span>
      </div>
    );
  }

  return (
    <Button
      type="button"
      size={row ? "sm" : "default"}
      variant={row ? "outline" : "default"}
      className={row ? "min-w-16" : "w-full"}
      disabled={!canBuy(product)}
      onClick={() => {
        cart.add(product, 1);
        markAdded(product.id);
        drawer.show();
        onAdded?.(product);
      }}
    >
      {row ? en.product.add : en.product.addToCart}
      <span className="sr-only">: {product.name}</span>
    </Button>
  );
}
