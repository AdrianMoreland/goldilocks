import { Button } from "@goldilocks/ui/button";

import { COMPANY } from "../config/company";
import { en } from "../i18n/en";
import { useCart, useCartDrawer } from "../lib/cart";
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
    return (
      <Button asChild variant="outline" size={row ? "sm" : "default"} className={row ? "" : "w-full"}>
        <a href={COMPANY.whatsapp.href} target="_blank" rel="noopener" aria-label={en.product.askUsFor(product.name)}>
          {en.product.askUs}
        </a>
      </Button>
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
        drawer.show();
        onAdded?.(product);
      }}
    >
      {row ? en.product.add : en.product.addToCart}
      <span className="sr-only">: {product.name}</span>
    </Button>
  );
}
