import { Link } from "react-router";

import { InfoHero } from "../../components/info-page";
import { PageFrame } from "../../components/page-parts";
import { MiniLine, SpotStrip } from "../../components/sell/spot-strip";
import "../../components/sell/sell.css";
import { PriceNotice } from "../../components/metal-price-page";
import { PRICES_HUB } from "../../content/prices";
import { useCatalog } from "../../lib/catalog";
import { formatEuro, formatEuroCents, formatSignedPercent } from "../../lib/format";
import { buildMeta } from "../../lib/seo";

export const meta = () => buildMeta({ title: PRICES_HUB.seo.title, description: PRICES_HUB.seo.description, path: PRICES_HUB.path });

export default function PricesHub() {
  const catalog = useCatalog();
  const loading = !!catalog.loading;
  return (
    <PageFrame>
      <div className="sell-tool">
        <SpotStrip prices={catalog.spot} asOf={catalog.asOf} loading={loading} stale={!loading && catalog.state === "stale"} />
        <InfoHero eyebrow="Prices" h1={PRICES_HUB.h1} intro={PRICES_HUB.intro} action={PRICES_HUB.primaryAction} />
        <div className="mx-auto max-w-[1312px] px-4 py-10 sm:px-6 sm:py-14 lg:px-8 xl:px-20">
          <h2 className="sr-only">Live prices</h2>
          <div className="border-hairline overflow-x-auto rounded-2xl border">
            <table className="w-full min-w-[32rem] text-sm">
              <caption className="sr-only">Spot prices in euro per troy ounce</caption>
              <thead className="bg-panel text-muted-foreground text-xs tracking-widest uppercase">
                <tr>
                  <th scope="col" className="px-5 py-3 text-left font-semibold">Metal</th>
                  <th scope="col" className="px-5 py-3 text-right font-semibold">Per ounce</th>
                  <th scope="col" className="px-5 py-3 text-right font-semibold">Today</th>
                  <th scope="col" className="px-5 py-3 text-right font-semibold">24 hours</th>
                </tr>
              </thead>
              <tbody>
                {PRICES_HUB.cards.map((card) => {
                  const spot = catalog.spot.find((s) => card.to === `/prices/${s.metal}/`);
                  return (
                    <tr key={card.to} className="border-hairline relative border-t">
                      <th scope="row" className="px-5 py-4 text-left text-base font-semibold">
                        <Link to={card.to} className="focus-visible:ring-ring/50 rounded after:absolute after:inset-0 focus-visible:ring-[3px] focus-visible:outline-hidden">
                          {card.title}
                        </Link>
                        <span className="text-muted-foreground block text-xs font-normal">{card.text}</span>
                      </th>
                      <td className="px-5 py-4 text-right text-base font-semibold tabular-nums">{loading || !spot ? "…" : spot.metal === "silver" ? formatEuroCents(spot.price) : formatEuro(spot.price)}</td>
                      <td className={`px-5 py-4 text-right tabular-nums ${spot && spot.changePercent < 0 ? "text-[var(--loss)]" : spot && spot.changePercent > 0 ? "text-[var(--gain)]" : ""}`}>{spot && !loading ? formatSignedPercent(spot.changePercent) : ""}</td>
                      <td className="px-5 py-4">
                        <span className="flex justify-end">{spot && !loading && <MiniLine points={spot.history ?? []} />}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="mt-6">
            <PriceNotice />
          </div>
        </div>
      </div>
    </PageFrame>
  );
}
