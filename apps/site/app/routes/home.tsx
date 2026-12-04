import { Link } from "react-router";

import { NewsletterSignup } from "../components/newsletter-signup";
import { PageBody, PageFrame, PageHero } from "../components/page-parts";
import { FACTS } from "../config/facts";
import { HOME } from "../content/home";
import { useCatalog } from "../lib/catalog";
import { formatEuro, formatEuroCents, formatSignedPercent } from "../lib/format";
import { buildMeta } from "../lib/seo";

export const meta = () => buildMeta({ title: HOME.seo.title, description: HOME.seo.description, path: HOME.path });

/** The live spot price of each metal, from the same feed as the ticker. Hidden numbers while loading, never a guess. */
function LivePrices() {
  const catalog = useCatalog();
  const prices = catalog.loading ? null : catalog.spot;
  return (
    <section aria-labelledby="live-prices" className="mt-8">
      <h2 id="live-prices" className="text-xl">
        {HOME.pricesHeading}
      </h2>
      <ul className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {(prices ?? [null, null, null, null]).map((p, i) => (
          <li key={p?.metal ?? i} className="bg-background/10 min-h-20 rounded-lg border border-white/15 px-4 py-3 dark:border-black/20">
            {p ? (
              <>
                <p className="text-inverse-muted text-xs font-semibold tracking-widest uppercase">{p.label}</p>
                <p className="mt-1 text-xl font-semibold tabular-nums">
                  {p.metal === "silver" ? formatEuroCents(p.price) : formatEuro(p.price)}
                  <span className="text-inverse-muted text-xs font-normal"> per oz</span>
                </p>
                <p className="text-inverse-muted text-xs tabular-nums">{formatSignedPercent(p.changePercent)} today</p>
              </>
            ) : (
              <p className="text-inverse-muted text-sm">Loading live prices</p>
            )}
          </li>
        ))}
      </ul>
      <p className="text-inverse-muted mt-2 text-xs">Spot prices in euro per troy ounce. {FACTS.priceNotice.value}</p>
    </section>
  );
}

function CardGrid({ cards, cols = "lg:grid-cols-3" }: { cards: typeof HOME.routes; cols?: string }) {
  return (
    <ul className={`grid gap-4 sm:grid-cols-2 ${cols}`}>
      {cards.map((card) => (
        <li key={card.to} className="bg-card hover:border-gold-text focus-within:border-gold-text relative rounded-lg border p-5 transition-colors">
          <h3 className="text-xl">
            <Link to={card.to} className="after:absolute after:inset-0 focus-visible:outline-none">
              {card.title}
            </Link>
          </h3>
          <p className="text-muted-foreground mt-2 text-sm leading-6">{card.text}</p>
        </li>
      ))}
    </ul>
  );
}

export default function Home() {
  const phone = FACTS.phone.value;
  const whatsapp = FACTS.whatsapp.value;
  const hours = FACTS.hours.goldOffice.value;
  return (
    <PageFrame>
      <PageHero h1={HOME.h1} intro={HOME.intro} action={HOME.primaryAction}>
        <LivePrices />
      </PageHero>
      <PageBody className="flex flex-col gap-14">
        <section aria-labelledby="by-metal">
          <h2 id="by-metal" className="text-2xl sm:text-3xl">
            Shop by metal
          </h2>
          <div className="mt-5">
            <CardGrid cards={HOME.metalRoutes} cols="lg:grid-cols-4" />
          </div>
        </section>
        <section aria-labelledby="more-ways">
          <h2 id="more-ways" className="text-2xl sm:text-3xl">
            Sell, store and learn how it works
          </h2>
          <div className="mt-5">
            <CardGrid cards={HOME.routes} />
          </div>
        </section>
        <section aria-labelledby="trust">
          <h2 id="trust" className="text-2xl sm:text-3xl">
            {HOME.trustHeading}
          </h2>
          <ul className="mt-5 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
            {HOME.trust.map((item) => (
              <li key={item.title}>
                <h3 className="text-lg">{item.title}</h3>
                <p className="text-muted-foreground mt-1 text-sm leading-6">{item.text}</p>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-sm">
            {HOME.reviews.text}{" "}
            {HOME.reviews.links.map((l) => (
              <a key={l.href} href={l.href} rel="noopener" className="text-gold-text font-medium underline underline-offset-4">
                {l.label}
              </a>
            ))}
          </p>
        </section>
        <NewsletterSignup />
        <section aria-labelledby="contact" className="bg-card rounded-lg border p-6">
          <h2 id="contact" className="text-2xl">
            {HOME.contactHeading}
          </h2>
          <p className="mt-3 leading-7">
            Call{" "}
            <a href={`tel:${phone.tel}`} className="text-gold-text font-medium tabular-nums underline underline-offset-4">
              {phone.display}
            </a>{" "}
            or message us on{" "}
            <a href={whatsapp.href} className="text-gold-text font-medium underline underline-offset-4">
              WhatsApp
            </a>
            . Gold office: {hours.rows[0]!.days}, <span className="tabular-nums">{hours.rows[0]!.time}</span>.
          </p>
        </section>
      </PageBody>
    </PageFrame>
  );
}
