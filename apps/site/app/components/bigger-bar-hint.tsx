import { en } from "../i18n/en";
import { markAdded, useCart, type CartLine } from "../lib/cart";
import { formatEuro } from "../lib/format";
import { biggerBarSwap, weightLabel } from "../lib/insights";
import type { StoreProduct } from "../lib/store-types";

/** Under a cart line of small bars: one larger bar of the same total weight that costs less, and a button to swap. */
export function BiggerBarHint({ line, product, products }: { line: CartLine; product: StoreProduct | undefined; products: StoreProduct[] }) {
  const cart = useCart();
  const swap = product && biggerBarSwap(product, line.quantity, products);
  if (!swap) return null;
  const onSwap = () => {
    if (line.quantity > swap.count) cart.setQuantity(line.productId, line.quantity - swap.count);
    else cart.remove(line.productId);
    cart.add(swap.bar, 1);
    markAdded(swap.bar.id);
  };
  return (
    <button type="button" onClick={onSwap} className="text-gold-text focus-visible:ring-ring/50 w-fit rounded-sm text-left text-xs underline underline-offset-4 focus-visible:ring-[3px] focus-visible:outline-hidden">
      {en.cart.biggerBar(swap.count, `${weightLabel(product.weightGrams)} bar`, `${weightLabel(swap.bar.weightGrams)} bar`, formatEuro(swap.saving))}
    </button>
  );
}
