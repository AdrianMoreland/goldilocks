import { Link } from "react-router";
import { Button } from "@goldilocks/ui/button";

import { LocationCards } from "../components/blocks/location-cards";
import { HowItWorks } from "../components/blocks/how-it-works";
import { NewsletterCta } from "../components/blocks/newsletter-cta";
import { Reviews } from "../components/blocks/reviews";
import { StatsBand, type Stat } from "../components/blocks/stats-band";
import { ArrowRight, ArrowUpRight, Bag, Swap, Vault } from "../components/icons";
import { PageBody, PageFrame } from "../components/page-parts";
import { FACTS, mapUrl } from "../config/facts";
import { HOME } from "../content/home";
import { useCatalog } from "../lib/catalog";
import { formatEuro, formatEuroCents, formatSignedPercent } from "../lib/format";
import { buildMeta } from "../lib/seo";

export const meta = () => buildMeta({ title: HOME.seo.title, description: HOME.seo.description, path: HOME.path });

const ENTRY_ICONS = { "/buy/": Bag, "/sell-gold/": Swap, "/safe-deposit-box/": Vault } as const;

/**
 * Hero (reui hero-15): one bordered card. A status pill (live prices, linking to the prices page), the headline, the
 * intro, two buttons, then under a hairline three entry cells (Buy, Sell, Store), each an icon tile with a title,
 * a line of text and an arrow, divided by hairlines and tinted on hover. The only h1 on the page.
 */
function Hero() {
  const catalog = useCatalog();
  const live = !catalog.loading && catalog.state !== "stale";
  return (
    <section className="px-4 pt-6 sm:px-6 sm:pt-10 lg:px-8 xl:px-20">
      <div className="bg-card border-hairline relative mx-auto max-w-[1312px] overflow-hidden rounded-3xl border">
        <div aria-hidden="true" className="bg-gold-soft absolute -top-32 right-0 -z-0 h-72 w-[36rem] max-w-full rounded-full opacity-60 blur-3xl" />
        <div className="relative px-5 pt-14 pb-10 sm:px-10 sm:pt-28 sm:pb-12">
          <Link to="/prices/" className="bg-background border-hairline hover:bg-accent focus-visible:ring-ring/50 tap inline-flex min-h-8 items-center gap-2 rounded-full border px-3 text-xs font-medium transition-colors focus-visible:ring-[3px] focus-visible:outline-hidden">
            <span aria-hidden="true" className={`size-1.5 rounded-full ${live ? "bg-emerald-500" : "bg-amber-500"}`} />
            {live ? "Live spot prices" : "Spot prices"}
            <ArrowUpRight size={12} className="text-muted-foreground" />
          </Link>
          <h1 className="mt-5 max-w-3xl text-4xl leading-[1.05] sm:text-6xl">{HOME.h1}</h1>
          <p className="text-muted-foreground mt-5 max-w-2xl text-base leading-7 sm:text-lg">{HOME.intro}</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg" className="h-11 rounded-lg px-6 text-sm">
              <Link to={HOME.primaryAction.to}>{HOME.primaryAction.label}</Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="h-11 rounded-lg px-6 text-sm">
              <Link to="/sell-gold/">Sell gold or silver</Link>
            </Button>
          </div>
        </div>
        <ul className="border-hairline relative grid divide-y border-t md:grid-cols-3 md:divide-x md:divide-y-0">
          {HOME.entryCards.map((card) => {
            const Glyph = ENTRY_ICONS[card.to as keyof typeof ENTRY_ICONS];
            return (
              <li key={card.to} className="hover:bg-muted/60 focus-within:bg-muted/60 group relative flex items-start gap-4 p-6 transition-colors sm:px-8">
                <span aria-hidden="true" className="bg-background border-hairline flex size-10 shrink-0 items-center justify-center rounded-lg border shadow-xs">
                  {Glyph && <Glyph size={18} />}
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="text-base font-semibold">
                    <Link to={card.to} className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-[3px] focus-visible:after:ring-inset focus-visible:after:ring-ring/50">
                      {card.title}
                    </Link>
                  </h2>
                  <p className="text-muted-foreground mt-1 text-sm leading-6">{card.text}</p>
                </div>
                <ArrowRight size={16} className="text-muted-foreground mt-1 shrink-0 transition-transform group-hover:translate-x-1" />
              </li>
            );
          })}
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
      <StatsBand label="Merrion Gold in figures" eyebrow="In figures" stats={homeStats()} />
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
      <Reviews eyebrow="Reviews" heading={HOME.reviews.heading} source={HOME.reviews.source} count={HOME.reviews.count} asOf={HOME.reviews.asOf} link={HOME.reviews.links[0]} />
      <PageBody className="flex flex-col gap-14 !pt-0">
        <NewsletterCta eyebrow="Newsletter" {...HOME.newsletter} />
      </PageBody>
      <LocationCards
        eyebrow="Branches"
        heading={HOME.contactHeading}
        description={
          <p>
            Call{" "}
            <a href={`tel:${phone.tel}`} className="text-gold-text font-medium tabular-nums underline underline-offset-4">
              {phone.display}
            </a>{" "}
            or message us on{" "}
            <a href={whatsapp.href} className="text-gold-text font-medium underline underline-offset-4 tap">
              WhatsApp
            </a>
            . Gold office: {hours.rows[0]!.days}, <span className="tabular-nums">{hours.rows[0]!.time}</span>.
          </p>
        }
        contact={{ email: FACTS.email.value, action: { label: "Call us", href: `tel:${phone.tel}` } }}
        hours={hours}
        locations={FACTS.branches.value.map((b) => ({ name: b.name, address: b.address, to: b.path, directionsUrl: mapUrl(b.address) }))}
      />
    </PageFrame>
  );
}
