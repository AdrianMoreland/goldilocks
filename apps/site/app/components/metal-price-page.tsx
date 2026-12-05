import { FACTS } from "../config/facts";
import { METAL_PRICES, SPOT_EXPLAINER } from "../content/prices";
import { useCatalog } from "../lib/catalog";
import { formatEuro, formatEuroCents, formatSignedPercent } from "../lib/format";
import type { Metal } from "../lib/store-types";
import { InfoHero } from "./info-page";
import { PageBody, PageFrame } from "./page-parts";
import "./sell/sell.css";
import { SpotStrip } from "./sell/spot-strip";
import { SpotChart } from "./spot-chart";

export function SpotExplainer() {
  return (
    <section aria-labelledby="spot-explainer" className="max-w-3xl">
      <h2 id="spot-explainer" className="text-2xl sm:text-3xl">
        {SPOT_EXPLAINER.heading}
      </h2>
      {SPOT_EXPLAINER.paragraphs.map((text) => (
        <p key={text} className="mt-4 leading-7">
          {text}
        </p>
      ))}
    </section>
  );
}

export const PriceNotice = () => (
  <p className="bg-panel border-hairline rounded-xl border px-4 py-3 text-sm leading-6">
    <strong>Indicative prices.</strong> {FACTS.priceNotice.value} Spot prices are in euro per troy ounce.
  </p>
);

/** One metal's price page: live spot, a 24-hour chart, what spot means and the indicative-price notice. */
export function MetalPricePage({ metal }: { metal: Metal }) {
  const page = METAL_PRICES[metal];
  const catalog = useCatalog();
  const spot = catalog.loading ? null : catalog.spot.find((s) => s.metal === metal);
  const stale = !catalog.loading && catalog.state === "stale";
  return (
    <PageFrame>
      <div className="sell-tool">
        <SpotStrip prices={catalog.spot} asOf={catalog.asOf} loading={!!catalog.loading} stale={stale} />
      </div>
      <InfoHero eyebrow="Prices" h1={page.h1} intro={page.intro} action={page.primaryAction} />
      <PageBody className="flex flex-col gap-10">
        <section aria-labelledby="live-price" className="grid gap-6 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
          <div>
            <h2 id="live-price" className="text-xl">
              {page.label} spot price
            </h2>
            {catalog.loading ? (
              <p role="status" className="text-muted-foreground mt-3">
                Loading the live price.
              </p>
            ) : spot ? (
              <>
                <p className="mt-3 text-4xl font-semibold tabular-nums">{metal === "silver" ? formatEuroCents(spot.price) : formatEuro(spot.price)}</p>
                <p className="text-muted-foreground text-sm">per troy ounce</p>
                <p className="mt-2 text-sm tabular-nums">{formatSignedPercent(spot.changePercent)} today</p>
              </>
            ) : (
              <p role="alert" className="text-muted-foreground mt-3">
                The live price is not available right now. Please try again shortly.
              </p>
            )}
            {stale && (
              <p role="status" className="bg-warning text-warning-text mt-3 rounded-md px-3 py-2 text-sm">
                Prices are delayed. This is the last price we received.
              </p>
            )}
          </div>
          <SpotChart points={spot?.history ?? []} label={page.label} />
        </section>
        <PriceNotice />
        <SpotExplainer />
      </PageBody>
    </PageFrame>
  );
}
