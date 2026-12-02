import { useCart } from "../lib/cart";
import { useCatalog } from "../lib/catalog";
import { CartBar, CartDrawer } from "./cart-drawer";
import { PriceTicker } from "./price-ticker";
import { PublicFooter } from "./public-footer";
import { PublicHeader } from "./public-header";

/** Ticker, header, cart drawer and footer around a store page. Pages read the catalogue and cart themselves. */
export function StoreLayout({ children, cartBar = true }: { children: React.ReactNode; cartBar?: boolean }) {
  const catalog = useCatalog();
  const { count } = useCart();
  return (
    <div className={`flex min-h-screen flex-col ${cartBar && count > 0 ? "pb-[4.5rem] md:pb-0" : ""}`}>
      <PriceTicker prices={catalog.loading ? null : catalog.spot} state={catalog.loading ? "live" : catalog.state} />
      <PublicHeader cartCount={count} />
      <main className="flex-1">{children}</main>
      <PublicFooter />
      <CartDrawer />
      {cartBar && <CartBar />}
    </div>
  );
}
