import { useEffect, useState } from "react";

import { en } from "../i18n/en";
import { nextCheckSeconds, type Catalog } from "../lib/catalog";
import { formatDublinDateTime, formatEuro, formatEuroCents } from "../lib/format";
import { priceFacts } from "../lib/price-facts";
import type { StoreProduct } from "../lib/store-types";

/** Seconds to the store's next price check, ticking once a second; null when it is not polling. */
function useNextCheck(): number | null {
  const [seconds, setSeconds] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setSeconds(nextCheckSeconds());
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);
  return seconds;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b py-2 text-sm last:border-b-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium tabular-nums">{value}</dd>
    </div>
  );
}

/** Under a product's price: the value of the metal in it, the rest, and how current the figures are. */
export function PriceFacts({ product, catalog }: { product: StoreProduct; catalog: Pick<Catalog, "spot" | "asOf" | "state"> }) {
  const next = useNextCheck();
  const facts = priceFacts(product, catalog.spot);
  if (!facts || product.sellPrice === null) return null;
  const time = formatDublinDateTime(new Date(catalog.asOf));

  return (
    <section aria-labelledby="price-facts-title" className="rounded-md border px-3 py-2">
      <h2 id="price-facts-title" className="text-sm font-semibold">
        {en.priceFacts.title}
      </h2>
      <dl className="mt-1">
        <Row label={en.priceFacts.metalValue} value={formatEuroCents(facts.metalValue)} />
        {facts.aboveMetal !== null && <Row label={en.priceFacts.aboveMetal} value={formatEuroCents(facts.aboveMetal)} />}
        <Row label={en.priceFacts.price} value={formatEuro(product.sellPrice)} />
      </dl>
      <p className="text-muted-foreground mt-2 text-xs">{en.priceFacts.note(en.filters.metals[product.metal], formatEuroCents(facts.spot))}</p>
      <p className="text-muted-foreground mt-1 text-xs">
        {catalog.state === "stale" ? en.priceFacts.delayed(time) : en.priceFacts.asOf(time)}
        {catalog.state !== "stale" && next !== null && <span className="tabular-nums"> {en.priceFacts.nextCheck(next)}</span>}
      </p>
    </section>
  );
}
