import { Button } from "@goldilocks/ui/button";

import { COMPANY } from "../config/company";
import { en } from "../i18n/en";
import { shop } from "../i18n/shop";
import { formatEuro } from "../lib/format";
import { markAdded, useCart } from "../lib/cart";
import type { StoreProduct } from "../lib/store-types";
import { QuantityStepper } from "./quantity-stepper";

export const canBuy = (product: StoreProduct) => product.availability !== "unavailable" && product.sellPrice !== null;

export interface BuyControlProps {
  product: StoreProduct;
  /** "card" fills the width; "row" is compact for the table; "pill" is the rounded Add button with the price on it. */
  layout?: "card" | "row" | "pill";
  /** Called after the first Add to cart (the store announces it to screen readers). */
  onAdded?: (product: StoreProduct) => void;
}

/**
 * One Add to cart button that becomes a − n + stepper with "In your cart" once the product is in the cart. Adding does
 * not open the cart: the header's count bubble pops instead. Unavailable products offer "Ask us about this" (WhatsApp) instead.
 */
export function BuyControl({ product, layout = "card", onAdded }: BuyControlProps) {
  const cart = useCart();
  const line = cart.lines.find((l) => l.productId === product.id);
  const row = layout === "row";
  const pill = layout === "pill";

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

  if (pill) {
    const label = product.sellPrice !== null ? shop.card.add(formatEuro(product.sellPrice)) : shop.card.addNoPrice;
    const minus = "text-foreground hover:bg-background focus-visible:ring-ring/50 flex size-11 items-center justify-center rounded-lg transition-colors focus-visible:ring-[3px] focus-visible:outline-hidden";
    return line ? (
      <div className="bg-muted border-border flex h-11 items-center justify-between rounded-xl border px-0.5">
        <button type="button" className={minus} aria-label={line.quantity === 1 ? shop.card.remove : shop.card.lessOne} onClick={() => (line.quantity <= 1 ? cart.remove(product.id) : cart.setQuantity(product.id, line.quantity - 1))}>
          <span aria-hidden="true">−</span>
        </button>
        <span aria-live="polite" className="flex items-center gap-1.5 text-sm font-medium">
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className="text-gold-text">
            <path d="m5 12 5 5 9-10" />
          </svg>
          {shop.card.inCart(line.quantity)}
        </span>
        <button type="button" className={minus} aria-label={shop.card.moreOne} onClick={() => cart.setQuantity(product.id, line.quantity + 1)}>
          <span aria-hidden="true">+</span>
        </button>
      </div>
    ) : (
      <Button
        type="button"
        className="h-11 w-full rounded-xl text-sm font-medium tabular-nums motion-safe:transition-transform motion-safe:active:scale-[0.98]"
        disabled={!canBuy(product)}
        onClick={() => {
          cart.add(product, 1);
          markAdded(product.id);
          onAdded?.(product);
        }}
      >
        {label}
        <span className="sr-only">: {product.name}</span>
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
        markAdded(product.id);
        onAdded?.(product);
      }}
    >
      {row ? en.product.add : en.product.addToCart}
      <span className="sr-only">: {product.name}</span>
    </Button>
  );
}
