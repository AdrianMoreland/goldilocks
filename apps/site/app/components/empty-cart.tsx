import { Button } from "@goldilocks/ui/button";

import { en } from "../i18n/en";
import { markAdded, useCart } from "../lib/cart";
import { sortProducts } from "../lib/filters";
import { popularPicks } from "../lib/insights";
import type { StoreProduct } from "../lib/store-types";

/** The empty cart: a small gold line drawing and shortcuts to the first in-stock products of the Recommended sort. */
export function EmptyCart({ products, children }: { products: StoreProduct[]; children?: React.ReactNode }) {
  const cart = useCart();
  const picks = popularPicks(sortProducts(products, "recommended"));
  return (
    <div className="flex flex-col items-center gap-3 px-6 text-center">
      <svg aria-hidden="true" width="80" height="80" viewBox="0 0 88 88" className="text-gold">
        <path d="M20 30h48l-4 44H24z" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M32 30v-6a12 12 0 0 1 24 0v6" fill="none" stroke="currentColor" strokeWidth="2.5" />
        <circle cx="44" cy="54" r="9" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="3 3" />
      </svg>
      <p className="font-heading text-xl">{en.cart.empty}</p>
      {picks.length > 0 && (
        <>
          <p className="text-muted-foreground text-sm">{en.drawer.popular}</p>
          <ul className="flex flex-wrap justify-center gap-2">
            {picks.map((p) => (
              <li key={p.id}>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label={en.drawer.addPopular(p.name)}
                  onClick={() => {
                    cart.add(p, 1);
                    markAdded(p.id);
                  }}
                >
                  {p.name}
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
      {children}
    </div>
  );
}
