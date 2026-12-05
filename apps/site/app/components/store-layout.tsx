import { useCart } from "../lib/cart";
import { useCatalog } from "../lib/catalog";
import { FACTS } from "../config/facts";
import { NoticeStrip, type Notice } from "./notice-strip";
import { CartBar, CartDrawer } from "./cart-drawer";
import { PriceTicker } from "./price-ticker";
import { PublicFooter } from "./public-footer";
import { PublicHeader } from "./public-header";

/** Site-wide notices for the strip; each is a fact already on the site. The delayed-prices line shows only while prices are delayed. */
function siteNotices(stale: boolean): Notice[] {
  return [
    ...(stale ? [{ text: "Prices are delayed.", link: { label: "Prices", to: "/prices/" } }] : []),
    { text: FACTS.priceNotice.value },
    { text: "Silver held in bonded storage is VAT-free.", link: { label: "VAT-free silver", to: "/vat-free-silver/" } },
  ];
}

/** Notice strip, header, cart drawer and footer around a store page. Pages read the catalogue and cart themselves. */
export function StoreLayout({ children, cartBar = true }: { children: React.ReactNode; cartBar?: boolean }) {
  const catalog = useCatalog();
  const { count } = useCart();
  return (
    <div className={`flex min-h-screen flex-col ${cartBar && count > 0 ? "pb-[4.5rem] md:pb-0" : ""}`}>
      <NoticeStrip notices={siteNotices(!catalog.loading && catalog.state === "stale")} />
      <PriceTicker prices={catalog.loading ? null : catalog.spot} state={catalog.loading ? "live" : catalog.state} />
      <PublicHeader cartCount={count} />
      <main className="flex-1">{children}</main>
      <PublicFooter />
      <CartDrawer />
      {cartBar && <CartBar />}
    </div>
  );
}
