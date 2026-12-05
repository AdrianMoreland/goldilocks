import { Link } from "react-router";
import { Button } from "@goldilocks/ui/button";

import { en } from "../../i18n/en";
import { shop } from "../../i18n/shop";
import { formatEuro } from "../../lib/format";
import { ProductImage } from "../product-image";

const arrow = (
  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

export interface ShopHeroProps {
  title: string;
  /** Products in the shop (or in this category) and the lowest price among them. */
  count: number;
  from: number | null;
  /** The product shown on the right: its name and photo. */
  feature?: { name: string; imageUrl?: string; price: number | null };
  primary: { label: string; to: string };
}

/**
 * The top of the shop (ReUI shop-hero-6): text, figures and buttons on the left, one large picture on the right.
 * Holds the page's only H1. The picture panel stays dark in both themes, like a photographed display.
 */
export function ShopHero({ title, count, from, feature, primary }: ShopHeroProps) {
  return (
    <section className="px-4 pt-6 sm:px-6 sm:pt-10 lg:px-8 xl:px-20">
      <div className="border-hairline bg-card mx-auto grid max-w-[1312px] overflow-hidden rounded-3xl border md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="flex flex-col p-6 sm:p-10">
          <div className="text-muted-foreground flex items-center justify-between text-xs">
            <span className="text-foreground font-semibold tracking-[0.2em] uppercase">{en.store.eyebrow}</span>
            <span className="tabular-nums">{shop.hero.products(count)}</span>
          </div>
          <h1 className="mt-8 text-4xl leading-[1.05] sm:text-5xl lg:text-6xl">{title}</h1>
          <p className="text-muted-foreground mt-5 max-w-md text-base leading-7">{en.store.heroText}</p>

          <ul className="border-hairline text-muted-foreground mt-8 flex flex-wrap items-center gap-x-3 gap-y-1 border-y border-dashed py-3 text-xs">
            <li className="text-foreground flex items-center gap-2 font-semibold">
              <span aria-hidden="true" className="bg-gold size-1.5 rounded-full" />
              {shop.hero.updated}
            </li>
            {from !== null && (
              <>
                <li aria-hidden="true" className="bg-border size-1 rounded-full" />
                <li className="tabular-nums">{shop.hero.from(formatEuro(from))}</li>
              </>
            )}
          </ul>

          <div className="mt-8 flex flex-col gap-2.5">
            <Button asChild size="lg" className="h-12 w-full rounded-xl text-base">
              <Link to={primary.to}>
                {primary.label}
                {arrow}
              </Link>
            </Button>
            <a href="#budget" className="border-input hover:bg-accent focus-visible:ring-ring/50 flex min-h-12 items-center justify-between rounded-xl border px-4 text-sm font-medium focus-visible:ring-[3px] focus-visible:outline-hidden">
              {shop.hero.budget}
              <span className="bg-gold-soft text-gold-text rounded-full px-2.5 py-0.5 text-xs font-semibold">{shop.hero.budgetBadge}</span>
            </a>
            <Link to="/how-to-buy/" className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 mx-auto flex min-h-11 items-center gap-1.5 rounded-sm text-sm focus-visible:ring-[3px] focus-visible:outline-hidden">
              {shop.hero.howTo}
              <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </div>

        <div className="relative min-h-72 overflow-hidden bg-gradient-to-br from-[#2e2515] via-[#1a150d] to-[#0f0d09] md:min-h-[34rem]">
          <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(60%_55%_at_50%_45%,rgb(217_184_102/0.28),transparent)]" />
          {feature && <ProductImage src={feature.imageUrl} alt={feature.name} className="absolute inset-0 p-10 sm:p-16" />}
          <span className="absolute top-5 right-5 rounded-full bg-[#f7f5f1] px-3 py-1 text-xs font-semibold text-[#17140f]">{shop.hero.photoBadge}</span>
          {feature && (
            <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-3 bg-gradient-to-t from-black/60 to-transparent px-6 pt-12 pb-5 text-xs text-[#f7f5f1]">
              <span className="font-semibold">{shop.hero.photoCaption(feature.name)}</span>
              {feature.price !== null && <span className="tabular-nums opacity-80">{shop.hero.from(formatEuro(feature.price))}</span>}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
