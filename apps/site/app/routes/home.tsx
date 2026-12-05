import { Link } from "react-router";
import { Button } from "@goldilocks/ui/button";

import { HowItWorks } from "../components/blocks/how-it-works";
import { NewsletterCta } from "../components/blocks/newsletter-cta";
import { Reviews } from "../components/blocks/reviews";
import { StatsBand, type Stat } from "../components/blocks/stats-band";
import { PageBody, PageFrame } from "../components/page-parts";
import { FACTS } from "../config/facts";
import { HOME } from "../content/home";
import { useCatalog } from "../lib/catalog";
import { formatEuro, formatEuroCents, formatSignedPercent } from "../lib/format";
import { buildMeta } from "../lib/seo";

export const meta = () => buildMeta({ title: HOME.seo.title, description: HOME.seo.description, path: HOME.path });

const arrow = (
  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

/**
 * Hero (reui hero-15 pattern): headline, two buttons and three entry cards (Buy, Sell, Store). The only h1 on the page.
 * A soft gold glow sits behind the headline; everything else is the plain ground.
 */
function Hero() {
  return (
    <section className="relative overflow-hidden px-4 pt-12 pb-10 sm:px-6 sm:pt-20 sm:pb-14 lg:px-8 xl:px-20">
      <div aria-hidden="true" className="bg-gold-soft absolute -top-40 left-1/2 -z-10 h-80 w-[44rem] max-w-[140vw] -translate-x-1/2 rounded-full opacity-70 blur-3xl" />
      <div className="mx-auto max-w-[1312px]">
        <h1 className="max-w-4xl text-4xl leading-[1.05] sm:text-6xl lg:text-7xl">{HOME.h1}</h1>
        <p className="text-muted-foreground mt-5 max-w-2xl text-base leading-7 sm:text-lg">{HOME.intro}</p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Button asChild size="lg" className="h-12 rounded-full px-7 text-base">
            <Link to={HOME.primaryAction.to}>{HOME.primaryAction.label}</Link>
          </Button>
          <Button asChild variant="outline" size="lg" className="h-12 rounded-full px-7 text-base">
            <Link to="/sell-gold/">Sell gold or silver</Link>
          </Button>
        </div>
        <ul className="mt-12 grid gap-4 md:grid-cols-3">
          {HOME.entryCards.map((card) => (
            <li key={card.to} className="bg-card border-hairline hover:border-gold focus-within:border-gold group relative rounded-2xl border p-6 transition-colors">
              <h2 className="flex items-center justify-between text-xl font-semibold">
                <Link to={card.to} className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50">
                  {card.title}
                </Link>
                <span className="text-gold-text transition-transform group-hover:translate-x-1">{arrow}</span>
              </h2>
              <p className="text-muted-foreground mt-3 text-sm leading-6">{card.text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** The live spot price of each metal, from the same feed as the ticker. Hidden numbers while loading, never a guess. */
function LivePrices() {
  const catalog = useCatalog();
  const prices = catalog.loading ? null : catalog.spot;
  return (
    <section aria-labelledby="live-prices" className="bg-panel border-hairline border-y px-4 py-8 sm:px-6 lg:px-8 xl:px-20">
      <div className="mx-auto max-w-[1312px]">
        <h2 id="live-prices" className="text-xl sm:text-2xl">
          {HOME.pricesHeading}
        </h2>
        <ul className="border-hairline bg-card mt-4 grid grid-cols-2 overflow-hidden rounded-2xl border lg:grid-cols-4">
          {(prices ?? [null, null, null, null]).map((p, i) => (
            <li key={p?.metal ?? i} className="border-hairline min-h-24 border-b px-4 py-4 even:border-l lg:border-b-0 lg:border-l lg:first:border-l-0 max-lg:nth-last-[-n+2]:border-b-0">
              {p ? (
                <>
                  <p className="text-muted-foreground text-xs font-semibold tracking-widest uppercase">{p.label}</p>
                  <p className="mt-1 text-xl font-semibold tabular-nums sm:text-2xl">
                    {p.metal === "silver" ? formatEuroCents(p.price) : formatEuro(p.price)}
                    <span className="text-muted-foreground text-xs font-normal"> per oz</span>
                  </p>
                  <p className="text-muted-foreground text-xs tabular-nums">{formatSignedPercent(p.changePercent)} today</p>
                </>
              ) : (
                <p className="text-muted-foreground text-sm">Loading live prices</p>
              )}
            </li>
          ))}
        </ul>
        <p className="text-muted-foreground mt-3 text-xs">Spot prices in euro per troy ounce. {FACTS.priceNotice.value}</p>
      </div>
    </section>
  );
}

function CardGrid({ cards, cols = "lg:grid-cols-3" }: { cards: typeof HOME.routes; cols?: string }) {
  return (
    <ul className={`grid gap-4 sm:grid-cols-2 ${cols}`}>
      {cards.map((card) => (
        <li key={card.to} className="bg-card border-hairline hover:border-gold focus-within:border-gold relative rounded-2xl border p-5 transition-colors">
          <h3 className="text-lg">
            <Link to={card.to} className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:rounded-2xl focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50">
              {card.title}
            </Link>
          </h3>
          <p className="text-muted-foreground mt-2 text-sm leading-6">{card.text}</p>
        </li>
      ))}
    </ul>
  );
}

/** Figures drawn from the facts and content, never typed twice: years trading, branches, metals, reviews. */
function homeStats(): Stat[] {
  return [
    { value: new Date().getFullYear() - FACTS.company.value.founded, label: `years trading since ${FACTS.company.value.founded}` },
    { value: FACTS.branches.value.length, label: "branches in Dublin and Cork" },
    { value: 4, label: "metals: gold, silver, platinum and palladium" },
    { value: HOME.reviews.count, label: `${HOME.reviews.source} ratings` },
  ];
}

export default function Home() {
  const phone = FACTS.phone.value;
  const whatsapp = FACTS.whatsapp.value;
  const hours = FACTS.hours.goldOffice.value;
  return (
    <PageFrame>
      <Hero />
      <LivePrices />
      <StatsBand label="Merrion Gold in figures" stats={homeStats()} />
      <PageBody className="flex flex-col gap-14 !pt-4">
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
      </PageBody>
      <HowItWorks {...HOME.howItWorks} />
      <PageBody className="flex flex-col gap-14">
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
        </section>
      </PageBody>
      {/* Only the count is published (no score, star split or review text), so only the count and the link show. */}
      <Reviews heading={HOME.reviews.heading} source={HOME.reviews.source} count={HOME.reviews.count} asOf={HOME.reviews.asOf} link={HOME.reviews.links[0]} />
      <PageBody className="flex flex-col gap-14 !pt-0">
        <NewsletterCta {...HOME.newsletter} />
        <section aria-labelledby="contact" className="bg-panel border-hairline rounded-2xl border p-6">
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
