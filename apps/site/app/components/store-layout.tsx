import { useCart } from "../lib/cart";
import { useCatalog } from "../lib/catalog";
import { PriceTicker } from "./price-ticker";
import { PublicFooter } from "./public-footer";
import { PublicHeader } from "./public-header";

/** Ticker, header and footer around a store page. Children receive nothing: pages read the catalogue and cart themselves. */
export function StoreLayout({ children }: { children: React.ReactNode }) {
  const catalog = useCatalog();
  const { count } = useCart();
  return (
    <div className="flex min-h-screen flex-col">
      <PriceTicker prices={catalog.spot} state={catalog.state} />
      <PublicHeader cartCount={count} />
      <main className="flex-1">{children}</main>
      <PublicFooter />
    </div>
  );
}
