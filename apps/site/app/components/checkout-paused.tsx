import { en } from "../i18n/en";
import type { Catalog } from "../lib/catalog";
import { RefreshPricesButton } from "./refresh-prices-button";

/** Why the cart cannot go on to a request. Delayed prices offer the on-demand refresh. */
export function CheckoutPaused({ catalog, className }: { catalog: Pick<Catalog, "state" | "loading">; className: string }) {
  if (catalog.loading) return <p role="status" className={className}>{en.ticker.loading}</p>;
  if (catalog.state !== "stale") return <p role="status" className={className}>{en.cart.lineUnavailable}</p>;
  return (
    <div role="status" className={className}>
      <p className="mb-1">{en.cart.stale}</p>
      <RefreshPricesButton compact />
    </div>
  );
}
